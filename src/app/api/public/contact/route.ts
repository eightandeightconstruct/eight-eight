import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { contactInquirySchema } from '@/lib/validations/public';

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

  const parsed = contactInquirySchema.safeParse(body);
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
          'Your inquiry passed validation, but Supabase is not configured in .env.local yet.',
      },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  // Do NOT chain .select(): anon role has INSERT-only RLS on contact_inquiries.
  const { error } = await supabase.from('contact_inquiries').insert({
    full_name: parsed.data.fullName,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    subject: parsed.data.subject,
    message: parsed.data.message,
    status: 'new',
  });

  if (error) {
    return NextResponse.json(
      { error: 'Could not save your inquiry right now. Please try again later.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}