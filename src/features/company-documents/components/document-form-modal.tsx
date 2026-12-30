'use client';

import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  cleanupEmptyCompanyDocumentAction,
  createCompanyDocumentAction,
  registerCompanyDocumentVersionAction,
  updateCompanyDocumentAction,
} from '@/features/company-documents/actions';
import { createClient } from '@/lib/supabase/client';
import { formatFileSize, sanitizeFileName } from '@/lib/validations/company-documents';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_ACCEPT_ATTR,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CATEGORY_VALUES,
  DOCUMENT_VISIBILITY_LABELS,
  DOCUMENT_VISIBILITY_VALUES,
  MAX_DOCUMENT_BYTES,
  type CompanyDocumentView,
  type DocumentCategory,
  type DocumentVisibility,
  type LookupOption,
} from '@/types/company-documents';

interface Props {
  mode: 'create' | 'edit';
  initialDoc?: CompanyDocumentView | null;
  isCeo: boolean;
  projects: LookupOption[];
  equipment: LookupOption[];
  assignments: LookupOption[];
  departments: LookupOption[];
  defaultProjectId?: string;
  defaultEquipmentId?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const MIME_SET = new Set<string>(ALLOWED_DOCUMENT_MIME_TYPES);

export function DocumentFormModal({
  mode,
  initialDoc,
  isCeo,
  projects,
  equipment,
  assignments,
  departments,
  defaultProjectId = '',
  defaultEquipmentId = '',
  onClose,
  onSuccess,
  onError,
}: Props) {
  const isEdit = mode === 'edit' && Boolean(initialDoc);

  const [title, setTitle] = useState(initialDoc?.title ?? '');
  const [category, setCategory] = useState<DocumentCategory>(
    initialDoc?.category ?? 'corporate_legal'
  );
  const [visibility, setVisibility] = useState<DocumentVisibility>(
    initialDoc?.visibility ?? 'management_only'
  );
  const [documentNumber, setDocumentNumber] = useState(initialDoc?.document_number ?? '');
  const [issuer, setIssuer] = useState(initialDoc?.issuer ?? '');
  const [issueDate, setIssueDate] = useState(initialDoc?.issue_date ?? '');
  const [expiryDate, setExpiryDate] = useState(initialDoc?.expiry_date ?? '');
  const [tagsText, setTagsText] = useState((initialDoc?.tags ?? []).join(', '));
  const [projectId, setProjectId] = useState(initialDoc?.project_id ?? defaultProjectId);
  const [equipmentId, setEquipmentId] = useState(
    initialDoc?.equipment_id ?? defaultEquipmentId
  );
  const [assignmentId, setAssignmentId] = useState(initialDoc?.assignment_id ?? '');
  const [departmentId, setDepartmentId] = useState(initialDoc?.department_id ?? '');
  const [description, setDescription] = useState(initialDoc?.description ?? '');
  const [changeNote, setChangeNote] = useState('Initial upload');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const visibilityOptions = DOCUMENT_VISIBILITY_VALUES.filter(
    (v) => isCeo || v !== 'ceo_only'
  );

  function handleFileChange(selected: File | null) {
    setLocalError('');
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > MAX_DOCUMENT_BYTES) {
      setLocalError('File exceeds the 25 MB maximum size limit.');
      return;
    }
    if (selected.type && !MIME_SET.has(selected.type)) {
      setLocalError(`Unsupported file type (${selected.type}). Upload PDF, image, Office, CSV, or TXT.`);
      return;
    }
    setFile(selected);
    if (!title.trim()) {
      const stripped = selected.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(stripped.slice(0, 120));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError('');

    if (!isEdit && !file) {
      setLocalError('Please choose a file to upload.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && initialDoc) {
        const res = await updateCompanyDocumentAction({
          documentId: initialDoc.id,
          title,
          category,
          visibility,
          description,
          documentNumber,
          issuer,
          issueDate,
          expiryDate,
          tagsText,
          projectId,
          equipmentId,
          assignmentId,
          departmentId,
        });
        if (!res.ok) {
          setLocalError(res.error ?? 'Could not update document.');
          return;
        }
        onSuccess(`Updated ${initialDoc.doc_code}.`);
        return;
      }

      const created = await createCompanyDocumentAction({
        title,
        category,
        visibility,
        description,
        documentNumber,
        issuer,
        issueDate,
        expiryDate,
        tagsText,
        projectId,
        equipmentId,
        assignmentId,
        departmentId,
      });

      if (!created.ok || !created.data) {
        setLocalError(created.error ?? 'Could not create document record.');
        return;
      }

      const { id: docId, docCode } = created.data;
      const targetFile = file!;
      const safeName = sanitizeFileName(targetFile.name);
      const uniquePart = Math.random().toString(36).slice(2, 10);
      const storagePath = `docs/${docId}/${Date.now()}-${uniquePart}-${safeName}`;
      const mimeType = targetFile.type || 'application/octet-stream';

      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage
        .from('company-documents')
        .upload(storagePath, targetFile, {
          upsert: false,
          contentType: mimeType,
        });

      if (uploadErr) {
        await cleanupEmptyCompanyDocumentAction(docId);
        const msg = `Upload failed: ${uploadErr.message}`;
        setLocalError(msg);
        onError(msg);
        return;
      }

      const reg = await registerCompanyDocumentVersionAction({
        documentId: docId,
        storagePath,
        fileName: targetFile.name,
        mimeType,
        fileSizeBytes: targetFile.size,
        changeNote,
      });

      if (!reg.ok) {
        const msg = `File uploaded, but version registration failed: ${reg.error ?? 'unknown error'}`;
        setLocalError(msg);
        onError(msg);
        return;
      }

      onSuccess(`Uploaded ${docCode} (${title.trim()}).`);
    } finally {
      setSubmitting(false);
    }
  }

  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none';
  const labelCls = 'mb-1 block text-xs font-semibold text-slate-700';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isEdit ? `Edit Document — ${initialDoc?.doc_code}` : 'Upload Company Document'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isEdit
                ? 'Update classification, expiry, visibility, and module links.'
                : 'Files are stored privately with expiring signed preview and download links.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {localError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {localError}
            </div>
          ) : null}

          {!isEdit ? (
            <div>
              <label className={labelCls}>Document File *</label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-slate-500 hover:bg-slate-100">
                <Upload className="mb-2 size-5 text-slate-600" />
                <span className="text-sm font-medium text-slate-800">
                  {file ? file.name : 'Click to choose PDF, image, Word, Excel, PowerPoint, CSV, or TXT'}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  {file ? formatFileSize(file.size) : 'Max file size: 25 MB'}
                </span>
                <input
                  type="file"
                  accept={DOCUMENT_ACCEPT_ATTR}
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelCls}>Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., CAC Certificate of Incorporation"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className={inputCls}
              >
                {DOCUMENT_CATEGORY_VALUES.map((c) => (
                  <option key={c} value={c}>
                    {DOCUMENT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Visibility *</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}
                className={inputCls}
              >
                {visibilityOptions.map((v) => (
                  <option key={v} value={v}>
                    {DOCUMENT_VISIBILITY_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Reference / Cert #</label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="e.g., RC-1234567"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Issuer / Counterparty</label>
              <input
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="e.g., CAC, FIRS, NIMASA, Client"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Expiry Date (Optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Link to Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={inputCls}
              >
                <option value="">Company-wide / None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Link to Equipment</label>
              <select
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
                className={inputCls}
              >
                <option value="">None</option>
                {equipment.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Link to Assignment</label>
              <select
                value={assignmentId}
                onChange={(e) => setAssignmentId(e.target.value)}
                className={inputCls}
              >
                <option value="">None</option>
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className={inputCls}
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g., marine, insurance, 2027"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>Description / Notes</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief context or renewal notes..."
                className={inputCls}
              />
            </div>

            {!isEdit ? (
              <div className="sm:col-span-2">
                <label className={labelCls}>Version Note</label>
                <input
                  type="text"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  className={inputCls}
                />
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting
                ? isEdit
                  ? 'Saving...'
                  : 'Uploading...'
                : isEdit
                  ? 'Save Changes'
                  : 'Upload to Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}