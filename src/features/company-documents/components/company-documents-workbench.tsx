'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  deleteCompanyDocumentAction,
  getCompanyDocumentSignedUrlAction,
  setCompanyDocumentStatusAction,
} from '@/features/company-documents/actions';
import { DocumentDetailModal } from '@/features/company-documents/components/document-detail-modal';
import { DocumentFormModal } from '@/features/company-documents/components/document-form-modal';
import {
  formatFileSize,
  formatWatDate,
  getExpiryInfo,
} from '@/lib/validations/company-documents';
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CATEGORY_VALUES,
  DOCUMENT_VISIBILITY_LABELS,
  DOCUMENT_VISIBILITY_VALUES,
  type CompanyDocumentView,
  type DocumentCategory,
  type DocumentVisibility,
  type LookupOption,
} from '@/types/company-documents';

type StatusTab = 'active' | 'expiring_soon' | 'expired' | 'archived' | 'all';

interface Props {
  documents: CompanyDocumentView[];
  projects: LookupOption[];
  equipment: LookupOption[];
  assignments: LookupOption[];
  departments: LookupOption[];
  canManage: boolean;
  isCeo: boolean;
  todayIso: string;
  initialSearch?: string;
  initialProjectId?: string;
  initialEquipmentId?: string;
}

export function CompanyDocumentsWorkbench({
  documents,
  projects,
  equipment,
  assignments,
  departments,
  canManage,
  isCeo,
  todayIso,
  initialSearch = '',
  initialProjectId = '',
  initialEquipmentId = '',
}: Props) {
  const router = useRouter();
  const [statusTab, setStatusTab] = useState<StatusTab>('active');
  const [categoryFilter, setCategoryFilter] = useState<DocumentCategory | 'all'>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<DocumentVisibility | 'all'>('all');
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [equipmentFilter, setEquipmentFilter] = useState(initialEquipmentId);
  const [search, setSearch] = useState(initialSearch);

  const [showCreate, setShowCreate] = useState(false);
  const [editTarget, setEditTarget] = useState<CompanyDocumentView | null>(null);
  const [detailTarget, setDetailTarget] = useState<CompanyDocumentView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [flashOk, setFlashOk] = useState('');
  const [flashErr, setFlashErr] = useState('');

  const enriched = useMemo(
    () =>
      documents.map((d) => ({
        doc: d,
        expiry: getExpiryInfo(d.expiry_date, todayIso),
      })),
    [documents, todayIso]
  );

  const kpis = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    let siteVisible = 0;
    let totalVersions = 0;
    for (const item of enriched) {
      totalVersions += item.doc.current_version;
      if (item.doc.status === 'active') {
        active += 1;
        if (item.expiry.state === 'expiring_soon') expiring += 1;
        if (item.expiry.state === 'expired') expired += 1;
        if (item.doc.visibility === 'site_visible') siteVisible += 1;
      }
    }
    return { active, expiring, expired, siteVisible, totalVersions };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ doc, expiry }) => {
      if (statusTab === 'active' && doc.status !== 'active') return false;
      if (statusTab === 'archived' && doc.status !== 'archived') return false;
      if (statusTab === 'expiring_soon' && (doc.status !== 'active' || expiry.state !== 'expiring_soon')) return false;
      if (statusTab === 'expired' && (doc.status !== 'active' || expiry.state !== 'expired')) return false;
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
      if (visibilityFilter !== 'all' && doc.visibility !== visibilityFilter) return false;
      if (projectFilter && doc.project_id !== projectFilter) return false;
      if (equipmentFilter && doc.equipment_id !== equipmentFilter) return false;
      if (!q) return true;
      const haystack = [
        doc.doc_code,
        doc.title,
        doc.document_number ?? '',
        doc.issuer ?? '',
        doc.current_file_name ?? '',
        doc.projectLabel ?? '',
        doc.equipmentLabel ?? '',
        doc.departmentName ?? '',
        ...(doc.tags ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enriched, statusTab, categoryFilter, visibilityFilter, projectFilter, equipmentFilter, search]);

  function notifyOk(msg: string) {
    setFlashErr('');
    setFlashOk(msg);
    router.refresh();
  }

  function notifyErr(msg: string) {
    setFlashOk('');
    setFlashErr(msg);
  }

  async function handleQuickFile(doc: CompanyDocumentView, download: boolean) {
    setBusyId(doc.id);
    try {
      const res = await getCompanyDocumentSignedUrlAction({
        documentId: doc.id,
        download,
      });
      if (!res.ok || !res.data) {
        notifyErr(res.error ?? 'Could not open file.');
        return;
      }
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusToggle(doc: CompanyDocumentView) {
    const next = doc.status === 'active' ? 'archived' : 'active';
    setBusyId(doc.id);
    try {
      const res = await setCompanyDocumentStatusAction(doc.id, next);
      if (!res.ok) {
        notifyErr(res.error ?? 'Could not update status.');
        return;
      }
      notifyOk(next === 'archived' ? `Archived ${doc.doc_code}.` : `Restored ${doc.doc_code}.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(doc: CompanyDocumentView) {
    if (!window.confirm(`Permanently delete ${doc.doc_code} (${doc.title}) and all uploaded versions?`)) {
      return;
    }
    setBusyId(doc.id);
    try {
      const res = await deleteCompanyDocumentAction(doc.id);
      if (!res.ok) {
        notifyErr(res.error ?? 'Could not delete document.');
        return;
      }
      notifyOk(`Deleted ${doc.doc_code}.`);
    } finally {
      setBusyId(null);
    }
  }

  const tabs: Array<{ key: StatusTab; label: string; count?: number }> = [
    { key: 'active', label: 'Active', count: kpis.active },
    { key: 'expiring_soon', label: 'Expiring ≤30d', count: kpis.expiring },
    { key: 'expired', label: 'Expired', count: kpis.expired },
    { key: 'archived', label: 'Archived' },
    { key: 'all', label: 'All', count: documents.length },
  ];

  const visibilityBadge = (vis: DocumentVisibility) => {
    if (vis === 'site_visible') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
    if (vis === 'ceo_only') {
      return 'border-amber-300 bg-amber-50 text-amber-900';
    }
    return 'border-slate-200 bg-slate-100 text-slate-700';
  };

  return (
    <div className="space-y-5">
      {flashOk ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          <span>{flashOk}</span>
          <button type="button" onClick={() => setFlashOk('')} className="ml-4 font-bold">
            ×
          </button>
        </div>
      ) : null}
      {flashErr ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900">
          <span>{flashErr}</span>
          <button type="button" onClick={() => setFlashErr('')} className="ml-4 font-bold">
            ×
          </button>
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-[#0f2342] p-5 text-white shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <span>Active Vault Docs</span>
            <FolderOpen className="size-4 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums">{kpis.active}</p>
          <p className="mt-1 text-xs text-slate-300">
            {kpis.totalVersions} stored file revision{kpis.totalVersions === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Expiring Soon</span>
            <Clock className="size-4 text-amber-600" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-amber-700">{kpis.expiring}</p>
          <p className="mt-1 text-xs text-slate-500">Due within 30 days (WAT)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Expired</span>
            <AlertTriangle className="size-4 text-red-600" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-red-700">{kpis.expired}</p>
          <p className="mt-1 text-xs text-slate-500">Needs renewal or archiving</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Site Visible</span>
            <FileText className="size-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums text-emerald-700">
            {kpis.siteVisible}
          </p>
          <p className="mt-1 text-xs text-slate-500">Shared with scoped supervisors</p>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusTab === tab.key
                    ? 'bg-[#0f2342] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
                {typeof tab.count === 'number' ? ` (${tab.count})` : ''}
              </button>
            ))}
          </div>

          {canManage ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2342] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="size-3.5" />
              Upload Document
            </button>
          ) : (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600">
              Read-only Site View
            </span>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, title, ref #, issuer, tag, file..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as DocumentCategory | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
          >
            <option value="all">All Categories</option>
            {DOCUMENT_CATEGORY_VALUES.map((c) => (
              <option key={c} value={c}>
                {DOCUMENT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>

          <select
            value={visibilityFilter}
            onChange={(e) => setVisibilityFilter(e.target.value as DocumentVisibility | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
          >
            <option value="all">All Visibility</option>
            {DOCUMENT_VISIBILITY_VALUES.filter((v) => isCeo || v !== 'ceo_only').map((v) => (
              <option key={v} value={v}>
                {DOCUMENT_VISIBILITY_LABELS[v]}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {equipmentFilter ? (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Filtered by equipment asset.</span>
            <button
              type="button"
              onClick={() => setEquipmentFilter('')}
              className="font-semibold text-sky-700 hover:underline"
            >
              Clear filter
            </button>
          </div>
        ) : null}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <FileText className="mx-auto size-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-800">No documents match this view</p>
            <p className="mt-1 text-xs text-slate-500">
              {canManage
                ? 'Upload company certificates, contracts, drawings, or equipment manuals to build the vault.'
                : 'No site-visible documents are shared with your account yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Category & Access</th>
                  <th className="px-4 py-3">Linked Record</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Latest File</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ doc, expiry }) => (
                  <tr key={doc.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] font-semibold text-slate-500">
                        {doc.doc_code}
                        {doc.document_number ? ` · ${doc.document_number}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailTarget(doc)}
                        className="mt-0.5 text-left text-sm font-semibold text-slate-900 hover:text-sky-700 hover:underline"
                      >
                        {doc.title}
                      </button>
                      {doc.issuer ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">Issuer: {doc.issuer}</p>
                      ) : null}
                      {doc.tags.length > 0 ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {doc.tags.slice(0, 4).map((t) => (
                            <span
                              key={t}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]}
                      </span>
                      <div className="mt-1.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${visibilityBadge(doc.visibility)}`}
                        >
                          {DOCUMENT_VISIBILITY_LABELS[doc.visibility]}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      {doc.projectLabel ? (
                        <div>
                          <Link href="/portal/projects" className="font-medium text-sky-700 hover:underline">
                            {doc.projectLabel}
                          </Link>
                        </div>
                      ) : null}
                      {doc.equipmentLabel ? (
                        <div>
                          <Link href="/portal/equipment" className="font-medium text-sky-700 hover:underline">
                            {doc.equipmentLabel}
                          </Link>
                        </div>
                      ) : null}
                      {doc.assignment_id && doc.assignmentTitle ? (
                        <div>
                          <Link
                            href={`/portal/assignments/${doc.assignment_id}`}
                            className="font-medium text-sky-700 hover:underline"
                          >
                            {doc.assignmentTitle}
                          </Link>
                        </div>
                      ) : null}
                      {!doc.projectLabel && !doc.equipmentLabel && !doc.assignmentTitle ? (
                        <span className="text-slate-400">
                          {doc.departmentName ?? 'Company-wide'}
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          expiry.state === 'expired'
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : expiry.state === 'expiring_soon'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : expiry.state === 'valid'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                        }`}
                      >
                        {expiry.label}
                      </span>
                      {doc.expiry_date ? (
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatWatDate(doc.expiry_date)}
                        </p>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      {doc.current_version > 0 ? (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              v{doc.current_version}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {formatFileSize(doc.current_file_size_bytes)}
                            </span>
                          </div>
                          <p className="mt-0.5 max-w-[180px] truncate text-[11px] text-slate-700">
                            {doc.current_file_name}
                          </p>
                        </>
                      ) : (
                        <span className="text-amber-700">No file yet</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {doc.current_version > 0 ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === doc.id}
                              onClick={() => handleQuickFile(doc, false)}
                              title="Open file"
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <ExternalLink className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === doc.id}
                              onClick={() => handleQuickFile(doc, true)}
                              title="Download file"
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Download className="size-3.5" />
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setDetailTarget(doc)}
                          title="Details & version history"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="size-3.5" />
                        </button>
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditTarget(doc)}
                              title="Edit metadata"
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === doc.id}
                              onClick={() => handleStatusToggle(doc)}
                              title={doc.status === 'active' ? 'Archive document' : 'Restore document'}
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              {doc.status === 'active' ? (
                                <Archive className="size-3.5" />
                              ) : (
                                <RotateCcw className="size-3.5" />
                              )}
                            </button>
                          </>
                        ) : null}
                        {isCeo ? (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={() => handleDelete(doc)}
                            title="Delete permanently (CEO)"
                            className="rounded-md border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate ? (
        <DocumentFormModal
          mode="create"
          isCeo={isCeo}
          projects={projects}
          equipment={equipment}
          assignments={assignments}
          departments={departments}
          defaultProjectId={initialProjectId}
          defaultEquipmentId={initialEquipmentId}
          onClose={() => setShowCreate(false)}
          onSuccess={(msg) => {
            setShowCreate(false);
            notifyOk(msg);
          }}
          onError={(msg) => notifyErr(msg)}
        />
      ) : null}

      {editTarget ? (
        <DocumentFormModal
          mode="edit"
          initialDoc={editTarget}
          isCeo={isCeo}
          projects={projects}
          equipment={equipment}
          assignments={assignments}
          departments={departments}
          onClose={() => setEditTarget(null)}
          onSuccess={(msg) => {
            setEditTarget(null);
            notifyOk(msg);
          }}
          onError={(msg) => notifyErr(msg)}
        />
      ) : null}

      {detailTarget ? (
        <DocumentDetailModal
          doc={detailTarget}
          canManage={canManage}
          onClose={() => setDetailTarget(null)}
          onVersionUploaded={(msg) => notifyOk(msg)}
          onError={(msg) => notifyErr(msg)}
        />
      ) : null}
    </div>
  );
}