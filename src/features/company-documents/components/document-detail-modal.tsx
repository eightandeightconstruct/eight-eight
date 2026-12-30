'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  ExternalLink,
  History,
  Upload,
  X,
} from 'lucide-react';
import {
  getCompanyDocumentDetailsAction,
  getCompanyDocumentSignedUrlAction,
  registerCompanyDocumentVersionAction,
} from '@/features/company-documents/actions';
import { createClient } from '@/lib/supabase/client';
import {
  formatFileSize,
  formatWatDate,
  formatWatDateTime,
  sanitizeFileName,
} from '@/lib/validations/company-documents';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_ACCEPT_ATTR,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_VISIBILITY_LABELS,
  MAX_DOCUMENT_BYTES,
  type CompanyDocumentHistoryView,
  type CompanyDocumentVersionView,
  type CompanyDocumentView,
} from '@/types/company-documents';

interface Props {
  doc: CompanyDocumentView;
  canManage: boolean;
  onClose: () => void;
  onVersionUploaded: (message: string) => void;
  onError: (message: string) => void;
}

const MIME_SET = new Set<string>(ALLOWED_DOCUMENT_MIME_TYPES);

export function DocumentDetailModal({
  doc,
  canManage,
  onClose,
  onVersionUploaded,
  onError,
}: Props) {
  const [versions, setVersions] = useState<CompanyDocumentVersionView[]>([]);
  const [history, setHistory] = useState<CompanyDocumentHistoryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [changeNote, setChangeNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadErr('');
      const res = await getCompanyDocumentDetailsAction(doc.id);
      if (!active) return;
      if (!res.ok || !res.data) {
        setLoadErr(res.error ?? 'Could not load document history.');
      } else {
        setVersions(res.data.versions);
        setHistory(res.data.history);
      }
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [doc.id]);

  async function openVersion(versionId: string, download: boolean) {
    setBusyVersionId(versionId);
    try {
      const res = await getCompanyDocumentSignedUrlAction({
        documentId: doc.id,
        versionId,
        download,
      });
      if (!res.ok || !res.data) {
        onError(res.error ?? 'Could not open file.');
        return;
      }
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } finally {
      setBusyVersionId(null);
    }
  }

  async function handleNewVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!newFile) {
      onError('Choose a file for the new version.');
      return;
    }
    if (newFile.size > MAX_DOCUMENT_BYTES) {
      onError('File exceeds the 25 MB limit.');
      return;
    }
    if (newFile.type && !MIME_SET.has(newFile.type)) {
      onError(`Unsupported file type (${newFile.type}).`);
      return;
    }

    setUploading(true);
    try {
      const safeName = sanitizeFileName(newFile.name);
      const uniquePart = Math.random().toString(36).slice(2, 10);
      const storagePath = `docs/${doc.id}/${Date.now()}-${uniquePart}-${safeName}`;
      const mimeType = newFile.type || 'application/octet-stream';

      const supabase = createClient();
      const { error: upErr } = await supabase.storage
        .from('company-documents')
        .upload(storagePath, newFile, {
          upsert: false,
          contentType: mimeType,
        });

      if (upErr) {
        onError(`Upload failed: ${upErr.message}`);
        return;
      }

      const reg = await registerCompanyDocumentVersionAction({
        documentId: doc.id,
        storagePath,
        fileName: newFile.name,
        mimeType,
        fileSizeBytes: newFile.size,
        changeNote,
      });

      if (!reg.ok || !reg.data) {
        onError(reg.error ?? 'Could not register new version.');
        return;
      }

      setNewFile(null);
      setChangeNote('');
      onVersionUploaded(`Uploaded v${reg.data.versionNumber} for ${doc.doc_code}.`);

      const refreshed = await getCompanyDocumentDetailsAction(doc.id);
      if (refreshed.ok && refreshed.data) {
        setVersions(refreshed.data.versions);
        setHistory(refreshed.data.history);
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0 pr-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-slate-600">
                {doc.doc_code}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {DOCUMENT_CATEGORY_LABELS[doc.category]}
              </span>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                {DOCUMENT_VISIBILITY_LABELS[doc.visibility]}
              </span>
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-slate-900">{doc.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close details"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
          {/* Metadata */}
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="font-medium text-slate-500">Reference #</p>
              <p className="mt-0.5 font-semibold text-slate-900">{doc.document_number ?? '—'}</p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Issuer</p>
              <p className="mt-0.5 font-semibold text-slate-900">{doc.issuer ?? '—'}</p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Issue / Expiry</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatWatDate(doc.issue_date)} → {formatWatDate(doc.expiry_date)}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Project</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {doc.projectLabel ? (
                  <Link href="/portal/projects" className="text-sky-700 hover:underline">
                    {doc.projectLabel}
                  </Link>
                ) : (
                  'Company-wide'
                )}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Equipment</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {doc.equipmentLabel ? (
                  <Link href="/portal/equipment" className="text-sky-700 hover:underline">
                    {doc.equipmentLabel}
                  </Link>
                ) : (
                  '—'
                )}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Assignment / Dept</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {doc.assignment_id && doc.assignmentTitle ? (
                  <Link
                    href={`/portal/assignments/${doc.assignment_id}`}
                    className="text-sky-700 hover:underline"
                  >
                    {doc.assignmentTitle}
                  </Link>
                ) : (
                  doc.departmentName ?? '—'
                )}
              </p>
            </div>
            {doc.description ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <p className="font-medium text-slate-500">Notes</p>
                <p className="mt-0.5 text-slate-800">{doc.description}</p>
              </div>
            ) : null}
          </div>

          {/* Upload new version */}
          {canManage ? (
            <form
              onSubmit={handleNewVersion}
              className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-white p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Upload className="size-3.5" />
                Upload New Revision (keeps previous versions)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="file"
                  accept={DOCUMENT_ACCEPT_ATTR}
                  onChange={(e) => setNewFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
                />
                <input
                  type="text"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="Revision note (e.g., Signed copy, 2027 renewal)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading || !newFile}
                  className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {uploading ? 'Uploading revision...' : 'Upload New Version'}
                </button>
              </div>
            </form>
          ) : null}

          {/* Versions */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Version History ({versions.length})
            </h3>
            {loading ? (
              <p className="text-xs text-slate-500">Loading versions...</p>
            ) : loadErr ? (
              <p className="text-xs text-red-700">{loadErr}</p>
            ) : versions.length === 0 ? (
              <p className="text-xs text-slate-500">No files attached yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          v{ver.version_number}
                        </span>
                        <span className="truncate font-semibold text-slate-900">
                          {ver.file_name}
                        </span>
                        <span className="text-slate-400">
                          {formatFileSize(ver.file_size_bytes)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-500">
                        {formatWatDateTime(ver.uploaded_at)}
                        {ver.uploadedByName ? ` · ${ver.uploadedByName}` : ''}
                        {ver.change_note ? ` · ${ver.change_note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyVersionId === ver.id}
                        onClick={() => openVersion(ver.id, false)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="size-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={busyVersionId === ver.id}
                        onClick={() => openVersion(ver.id, true)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="size-3" />
                        Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit log */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              <History className="size-3.5" />
              Activity Log ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No recorded activity yet.</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                {history.map((h) => (
                  <div key={h.id} className="text-xs">
                    <p className="font-medium text-slate-800">{h.summary}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatWatDateTime(h.created_at)}
                      {h.actorName ? ` · ${h.actorName}` : ''}
                      {h.actor_role ? ` (${h.actor_role})` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}