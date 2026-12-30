'use client';

import { useRef, useState } from 'react';
import { Loader2, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import { registerFinanceReceiptAction } from '@/features/finance/actions';
import { resolveFinanceReceiptMeta } from '@/lib/finance-utils';
import { createClient } from '@/lib/supabase/client';
import {
  FINANCE_RECEIPTS_BUCKET,
  FINANCE_RECEIPT_MAX_BYTES,
} from '@/lib/validations/finance';

export async function uploadAndRegisterFinanceReceipt(
  entityType: 'transaction' | 'expense_request',
  entityId: string,
  file: File
): Promise<{ ok: boolean; error?: string }> {
  const meta = resolveFinanceReceiptMeta(file.name, file.type);
  if (!meta) {
    return {
      ok: false,
      error: 'Only JPG, PNG, WEBP, HEIC images or PDF receipts are allowed.',
    };
  }
  if (file.size <= 0 || file.size > FINANCE_RECEIPT_MAX_BYTES) {
    return {
      ok: false,
      error: 'Receipt file must be non-empty and 10 MB or smaller.',
    };
  }

  const folder = entityType === 'transaction' ? 'transactions' : 'expense-requests';
  const storagePath = `${folder}/${entityId}/${crypto.randomUUID()}.${meta.ext}`;
  const supabase = createClient();

  const { error: uploadError } = await supabase.storage
    .from(FINANCE_RECEIPTS_BUCKET)
    .upload(storagePath, file, {
      contentType: meta.mime,
      upsert: false,
    });

  if (uploadError) {
    return {
      ok: false,
      error: `Upload failed: ${uploadError.message}`,
    };
  }

  const reg = await registerFinanceReceiptAction({
    entityType,
    entityId,
    storagePath,
    fileName: file.name.slice(0, 250),
  });

  if (!reg.ok) {
    return { ok: false, error: reg.error ?? 'Could not attach receipt record.' };
  }

  return { ok: true };
}

export function ReceiptUploadButton({
  entityType,
  entityId,
  label = 'Attach Receipt',
  onUploaded,
}: {
  entityType: 'transaction' | 'expense_request';
  entityId: string;
  label?: string;
  onUploaded: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    const res = await uploadAndRegisterFinanceReceipt(entityType, entityId, file);
    setUploading(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not attach receipt.');
      return;
    }

    toast.success('Receipt attached.');
    onUploaded();
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-white px-2.5 text-xs font-medium text-brand-navy hover:bg-secondary disabled:opacity-50"
      >
        {uploading ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Paperclip className="size-3.5" aria-hidden="true" />
        )}
        {uploading ? 'Uploading...' : label}
      </button>
    </>
  );
}