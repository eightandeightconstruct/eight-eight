'use server';

import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  updateContactStatusSchema,
  updateQuotationStatusSchema,
} from '@/lib/validations/inquiries';

export interface InquiryActionResult {
  ok: boolean;
  error?: string;
}

export async function updateContactInquiryStatusAction(
  input: unknown
): Promise<InquiryActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof AuthorizationError ? err.message : 'Unauthorized.',
    };
  }

  const parsed = updateContactStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid status update.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('contact_inquiries')
    .update({ status: parsed.data.status, reviewed_by: actorId })
    .eq('id', parsed.data.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/inquiries');
  revalidatePath('/portal/dashboard');
  return { ok: true };
}

export async function updateQuotationRequestStatusAction(
  input: unknown
): Promise<InquiryActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof AuthorizationError ? err.message : 'Unauthorized.',
    };
  }

  const parsed = updateQuotationStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid status update.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('quotation_requests')
    .update({ status: parsed.data.status, reviewed_by: actorId })
    .eq('id', parsed.data.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/inquiries');
  revalidatePath('/portal/dashboard');
  return { ok: true };
}