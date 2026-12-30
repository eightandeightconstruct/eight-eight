import Link from 'next/link';
import { AlertTriangle, Lock } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { CompanyDocumentsWorkbench } from '@/features/company-documents/components/company-documents-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { todayWatIso } from '@/lib/validations/company-documents';
import type {
  CompanyDocumentRow,
  CompanyDocumentView,
  LookupOption,
} from '@/types/company-documents';

export const instant = false;

function isMissingTableError(code?: string | null): boolean {
  return code === '42P01' || code === 'PGRST205';
}

function singleParam(val: string | string[] | undefined): string {
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
  const { profile, permissions } = session;
  const isCeo = profile.role_code === 'CEO';
  const isSupervisor = profile.role_code === 'SITE_SUPERVISOR';
  const canManage = isCeo || (profile.role_code === 'ADMIN' && Boolean(permissions['documents.manage']));

  if (profile.role_code === 'ADMIN' && !canManage) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Company Documents Vault
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Centralized storage for legal records, contracts, drawings, permits, and manuals.
            </p>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <Lock className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Documents permission required</p>
              <p className="mt-1 text-xs">
                Ask the CEO to enable <strong>Manage Documents (documents.manage)</strong> for your role under Permissions.
              </p>
              <Link
                href="/portal/dashboard"
                className="mt-3 inline-flex rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </PortalShell>
    );
  }

  const sp = await searchParams;
  const initialSearch = singleParam(sp.q);
  const initialProjectId = singleParam(sp.projectId);
  const initialEquipmentId = singleParam(sp.equipmentId);

  const supabase = await createClient();
  const [docsRes, projRes, equipRes, asnRes, deptRes, profRes] = await Promise.all([
    supabase
      .from('company_documents')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('projects')
      .select('id, project_code, name')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('equipment_assets')
      .select('id, asset_code, name')
      .order('asset_code', { ascending: true })
      .limit(500),
    supabase
      .from('work_assignments')
      .select('id, title')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('departments').select('id, name').order('name', { ascending: true }),
    supabase.from('profiles').select('id, full_name'),
  ]);

  if (isMissingTableError(docsRes.error?.code)) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Company Documents Vault
          </h1>
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Database setup required</p>
              <p className="mt-1 text-xs">
                Run <code>supabase/migrations/20261230000150_phase15_company_documents.sql</code> in Supabase SQL Editor, then refresh this page.
              </p>
            </div>
          </div>
        </div>
      </PortalShell>
    );
  }

  const projectMap = new Map<string, { label: string; code: string }>();
  const projects: LookupOption[] = [];
  for (const p of (projRes.data ?? []) as Array<{ id: string; project_code: string; name: string }>) {
    const label = `${p.project_code} — ${p.name}`;
    projectMap.set(p.id, { label, code: p.project_code });
    projects.push({ id: p.id, label, code: p.project_code });
  }

  const equipMap = new Map<string, { label: string; code: string }>();
  const equipment: LookupOption[] = [];
  for (const e of (equipRes.data ?? []) as Array<{ id: string; asset_code: string; name: string }>) {
    const label = `${e.asset_code} — ${e.name}`;
    equipMap.set(e.id, { label, code: e.asset_code });
    equipment.push({ id: e.id, label, code: e.asset_code });
  }

  const asnMap = new Map<string, string>();
  const assignments: LookupOption[] = [];
  for (const a of (asnRes.data ?? []) as Array<{ id: string; title: string }>) {
    asnMap.set(a.id, a.title);
    assignments.push({ id: a.id, label: a.title });
  }

  const deptMap = new Map<string, string>();
  const departments: LookupOption[] = [];
  for (const d of (deptRes.data ?? []) as Array<{ id: string; name: string }>) {
    deptMap.set(d.id, d.name);
    departments.push({ id: d.id, label: d.name });
  }

  const profMap = new Map<string, string>();
  for (const pr of (profRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    profMap.set(pr.id, pr.full_name);
  }

  const docRows = (docsRes.data ?? []) as CompanyDocumentRow[];
  const documents: CompanyDocumentView[] = docRows.map((row) => {
    const proj = row.project_id ? projectMap.get(row.project_id) : undefined;
    const eq = row.equipment_id ? equipMap.get(row.equipment_id) : undefined;
    return {
      ...row,
      tags: Array.isArray(row.tags) ? row.tags : [],
      current_file_size_bytes:
        row.current_file_size_bytes !== null ? Number(row.current_file_size_bytes) : null,
      projectLabel: proj?.label ?? null,
      projectCode: proj?.code ?? null,
      equipmentLabel: eq?.label ?? null,
      equipmentCode: eq?.code ?? null,
      assignmentTitle: row.assignment_id ? (asnMap.get(row.assignment_id) ?? null) : null,
      departmentName: row.department_id ? (deptMap.get(row.department_id) ?? null) : null,
      uploadedByName: row.created_by ? (profMap.get(row.created_by) ?? null) : null,
    };
  });

  const filterKey = `${initialProjectId}|${initialEquipmentId}|${initialSearch}`;

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isSupervisor ? 'Site Documents & Manuals' : 'Company Documents Vault'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isSupervisor
              ? 'Read-only drawings, SOPs, HSE guidance, and permits shared with your assigned sites.'
              : 'Private, versioned vault for corporate records, contracts, BOQs, permits, HSE docs, and equipment manuals.'}
          </p>
        </div>

        {docsRes.error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            <strong>Query error:</strong> {docsRes.error.message}
          </div>
        ) : null}

        <CompanyDocumentsWorkbench
          key={filterKey}
          documents={documents}
          projects={projects}
          equipment={equipment}
          assignments={assignments}
          departments={departments}
          canManage={canManage}
          isCeo={isCeo}
          todayIso={todayWatIso()}
          initialSearch={initialSearch}
          initialProjectId={initialProjectId}
          initialEquipmentId={initialEquipmentId}
        />
      </div>
    </PortalShell>
  );
}