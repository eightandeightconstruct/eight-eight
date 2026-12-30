import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { quotationRequestSchema } from '@/lib/validations/public';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const parsed = quotationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          'Your quotation request passed validation, but Supabase is not configured in .env.local yet.',
      },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  // Do NOT chain .select(): anon role has INSERT-only RLS on quotation_requests.
  const { error } = await supabase.from('quotation_requests').insert({
    full_name: parsed.data.fullName,
    company: parsed.data.company || null,
    email: parsed.data.email,
    phone: parsed.data.phone,
    service_category: parsed.data.serviceCategory,
    project_location: parsed.data.projectLocation,
    estimated_budget: parsed.data.estimatedBudget || null,
    target_timeline: parsed.data.targetTimeline || null,
    project_scope: parsed.data.projectScope,
    status: 'new',
  });

  if (error) {
    return NextResponse.json(
      { error: 'Could not save your quotation request right now. Please try again later.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}