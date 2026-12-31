import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';

const REQUIRED_PHRASE = 'DELETE TEST DATA';

/**
 * Child-first order to respect foreign-key constraints.
 * NEVER add auth tables, profiles, or role/permission config tables here.
 */
const OPERATIONAL_TABLES: readonly string[] = [
  'notifications',
  'push_subscriptions',
  'site_report_photos',
  'site_reports',
  'daily_site_logs',
  'inspection_items',
  'inspections',
  'material_requests',
  'purchase_orders',
  'inventory_transactions',
  'invoice_items',
  'payments',
  'invoices',
  'quotation_items',
  'quotations',
  'quotation_requests',
  'contact_inquiries',
  'project_tasks',
  'project_milestones',
  'project_documents',
  'projects',
  'inventory_items',
  'clients',
  'audit_logs',
];

/**
 * Internal portal storage buckets ONLY.
 * Public website media (hero banner, icons, branding) is NEVER listed here.
 */
const PORTAL_MEDIA_BUCKETS: readonly string[] = [
  'site-photos',
  'site-reports',
  'project-documents',
  'company-documents',
  'receipts',
];

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      confirmation?: string;
      deleteStaff?: boolean;
      deletePortalMedia?: boolean;
    };

    if (body.confirmation?.trim() !== REQUIRED_PHRASE) {
      return NextResponse.json(
        { error: `Please type "${REQUIRED_PHRASE}" exactly to confirm.` },
        { status: 400 }
      );
    }

    // 1. Verify caller is authenticated and strictly CEO
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profileError || profile?.role !== 'CEO') {
      return NextResponse.json(
        { error: 'Only the CEO account can clear test data.' },
        { status: 403 }
      );
    }

    // 2. Service-role client (supports SUPABASE_SECRET_KEY or legacy key)
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey =
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceKey) {
      return NextResponse.json(
        { error: 'Server is missing SUPABASE_SECRET_KEY configuration.' },
        { status: 500 }
      );
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const cleared: string[] = [];
    const skipped: string[] = [];
    const errors: { target: string; message: string }[] = [];
    let staffRemoved = 0;
    let filesRemoved = 0;

    // 3. Wipe operational portal tables
    for (const table of OPERATIONAL_TABLES) {
      const { error } = await admin
        .from(table)
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');

      if (!error) {
        cleared.push(table);
        continue;
      }

      const missingTable =
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        /does not exist|schema cache/i.test(error.message);

      if (missingTable) {
        skipped.push(table);
      } else {
        errors.push({ target: table, message: error.message });
      }
    }

    // 4. Optional: Delete non-CEO staff accounts (keeps caller & all CEOs safe)
    if (body.deleteStaff) {
      const { data: staffRows, error: staffListErr } = await admin
        .from('profiles')
        .select('id, role')
        .neq('id', user.id)
        .neq('role', 'CEO');

      if (staffListErr) {
        errors.push({ target: 'profiles (staff)', message: staffListErr.message });
      } else if (staffRows && staffRows.length > 0) {
        for (const row of staffRows) {
          const { error: delAuthErr } = await admin.auth.admin.deleteUser(row.id);
          if (delAuthErr) {
            errors.push({ target: `auth:${row.id}`, message: delAuthErr.message });
            continue;
          }
          await admin.from('profiles').delete().eq('id', row.id);
          staffRemoved += 1;
        }
      }
    }

    // 5. Optional: Empty internal portal storage buckets
    if (body.deletePortalMedia) {
      for (const bucket of PORTAL_MEDIA_BUCKETS) {
        const { data: objects, error: listErr } = await admin.storage
          .from(bucket)
          .list('', { limit: 1000 });

        if (listErr) {
          if (/not found|does not exist/i.test(listErr.message)) {
            skipped.push(`bucket:${bucket}`);
          } else {
            errors.push({ target: `bucket:${bucket}`, message: listErr.message });
          }
          continue;
        }

        const filePaths = (objects ?? [])
          .filter((item) => item.name && item.id)
          .map((item) => item.name);

        if (filePaths.length > 0) {
          const { error: removeErr } = await admin.storage
            .from(bucket)
            .remove(filePaths);
          if (removeErr) {
            errors.push({ target: `bucket:${bucket}`, message: removeErr.message });
          } else {
            filesRemoved += filePaths.length;
            cleared.push(`bucket:${bucket} (${filePaths.length})`);
          }
        }
      }
    }

    return NextResponse.json({
      ok: errors.length === 0,
      cleared,
      skipped,
      staffRemoved,
      filesRemoved,
      errors,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}