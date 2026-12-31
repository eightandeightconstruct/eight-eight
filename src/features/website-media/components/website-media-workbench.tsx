'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  createWebsiteMediaRecordAction,
  deleteWebsiteMediaAction,
  toggleWebsiteMediaFieldAction,
  toggleWebsiteMediaStaffAccessAction,
  updateWebsiteMediaAction,
} from '@/features/website-media/actions';
import { createClient as createBrowserClient } from '@/lib/supabase/client';
import {
  ALL_ALLOWED_MEDIA_MIMES,
  ALLOWED_VIDEO_MIMES,
} from '@/lib/validations/website-media';
import { ROLE_LABELS } from '@/types/roles';
import {
  PLACEMENT_META,
  WEBSITE_MEDIA_BUCKET,
  WEBSITE_MEDIA_MAX_BYTES,
  WEBSITE_MEDIA_PLACEMENTS,
  type MediaAccessStaffRow,
  type MediaStaffOption,
  type WebsiteMediaItem,
  type WebsiteMediaPlacement,
} from '@/types/website-media';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getSafeExtension(file: File): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
  };
  return map[file.type] ?? 'bin';
}

interface Props {
  initialItems: WebsiteMediaItem[];
  projectOptions: Array<{ slug: string; title: string }>;
  staffOptions: MediaStaffOption[];
  currentUserId: string;
  isCeo: boolean;
  initialAccessRows: MediaAccessStaffRow[];
}

export function WebsiteMediaWorkbench({
  initialItems,
  projectOptions,
  staffOptions,
  currentUserId,
  isCeo,
  initialAccessRows,
}: Props) {
  const [items, setItems] = useState<WebsiteMediaItem[]>(initialItems);
  const [filterPlacement, setFilterPlacement] = useState<'all' | WebsiteMediaPlacement>('all');
  const [filterStaffId, setFilterStaffId] = useState<string>('all');

  // CEO Staff Access Control state
  const [accessRows, setAccessRows] = useState<MediaAccessStaffRow[]>(initialAccessRows);
  const [busyAccessId, setBusyAccessId] = useState<string | null>(null);

  // Upload form state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [placement, setPlacement] = useState<WebsiteMediaPlacement>('hero');
  const [projectSlug, setProjectSlug] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState<string>(currentUserId);
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<WebsiteMediaItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [editPlacement, setEditPlacement] = useState<WebsiteMediaPlacement>('gallery');
  const [editProjectSlug, setEditProjectSlug] = useState('');
  const [editAssignedStaffId, setEditAssignedStaffId] = useState('');
  const [editSort, setEditSort] = useState('0');
  const [editPublished, setEditPublished] = useState(true);
  const [editFeatured, setEditFeatured] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const staffNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffOptions) {
      map.set(s.id, s.fullName);
    }
    return map;
  }, [staffOptions]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterPlacement !== 'all' && item.placement !== filterPlacement) {
        return false;
      }
      if (filterStaffId !== 'all') {
        const ownerId = item.assigned_staff_id ?? item.uploaded_by ?? '';
        if (ownerId !== filterStaffId) return false;
      }
      return true;
    });
  }, [items, filterPlacement, filterStaffId]);

  const counts = useMemo(() => {
    return {
      total: items.length,
      published: items.filter((i) => i.is_published).length,
      hero: items.filter((i) => i.placement === 'hero' && i.is_published).length,
      delegated: accessRows.filter((r) => r.hasAccess).length,
    };
  }, [items, accessRows]);

  async function handleToggleStaffAccess(row: MediaAccessStaffRow) {
    const nextValue = !row.hasAccess;
    setBusyAccessId(row.id);
    const res = await toggleWebsiteMediaStaffAccessAction({
      targetUserId: row.id,
      granted: nextValue,
    });
    setBusyAccessId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update staff access.');
      return;
    }

    setAccessRows((prev) =>
      prev.map((r) => (r.id === row.id ? { ...r, hasAccess: nextValue } : r))
    );
    toast.success(
      nextValue
        ? `${row.fullName} can now manage Website Media.`
        : `Website Media access removed for ${row.fullName}.`
    );
  }

  function onFilePicked(file: File | null) {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!ALL_ALLOWED_MEDIA_MIMES.includes(file.type)) {
      toast.error('Unsupported file type. Use JPG, PNG, WebP, AVIF, MP4, or WebM.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > WEBSITE_MEDIA_MAX_BYTES) {
      toast.error('File exceeds the 50 MB limit. Compress it before uploading.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleaned.slice(0, 100));
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Choose an image or video file first.');
      return;
    }
    if (title.trim().length < 2) {
      toast.error('Enter a short title (at least 2 characters).');
      return;
    }

    setUploading(true);
    const supabase = createBrowserClient();
    const ext = getSafeExtension(selectedFile);
    const randomPart = Math.random().toString(36).slice(2, 10);
    const storagePath = `${placement}/${Date.now()}-${randomPart}.${ext}`;
    const isVideo = (ALLOWED_VIDEO_MIMES as readonly string[]).includes(selectedFile.type);

    try {
      const { error: uploadErr } = await supabase.storage
        .from(WEBSITE_MEDIA_BUCKET)
        .upload(storagePath, selectedFile, {
          contentType: selectedFile.type,
          upsert: false,
          cacheControl: '31536000',
        });

      if (uploadErr) {
        toast.error(`Upload failed: ${uploadErr.message}`);
        return;
      }

      const parsedSort = Number.parseInt(sortOrder, 10);
      const res = await createWebsiteMediaRecordAction({
        title: title.trim(),
        caption: caption.trim(),
        altText: altText.trim(),
        placement,
        mediaType: isVideo ? 'video' : 'image',
        storagePath,
        fileName: selectedFile.name,
        mimeType: selectedFile.type,
        sizeBytes: selectedFile.size,
        sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
        isPublished,
        isFeatured,
        projectSlug: projectSlug || '',
        assignedStaffId: assignedStaffId || currentUserId,
      });

      if (!res.ok || !res.data) {
        await supabase.storage.from(WEBSITE_MEDIA_BUCKET).remove([storagePath]);
        toast.error(res.error ?? 'Could not save media metadata.');
        return;
      }

      setItems((prev) => [res.data!, ...prev]);
      setSelectedFile(null);
      setTitle('');
      setCaption('');
      setAltText('');
      setProjectSlug('');
      setAssignedStaffId(currentUserId);
      setSortOrder('0');
      setIsFeatured(false);
      setIsPublished(true);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast.success('Media uploaded and updated on the public website.');
    } finally {
      setUploading(false);
    }
  }

  async function handleToggle(
    item: WebsiteMediaItem,
    field: 'is_published' | 'is_featured'
  ) {
    setBusyId(item.id);
    const nextValue = !item[field];
    const res = await toggleWebsiteMediaFieldAction({
      id: item.id,
      field,
      value: nextValue,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update item.');
      return;
    }

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, [field]: nextValue } : row
      )
    );
    toast.success(
      field === 'is_published'
        ? nextValue
          ? 'Published to website.'
          : 'Hidden from website.'
        : nextValue
          ? 'Marked as featured.'
          : 'Removed featured flag.'
    );
  }

  function openEdit(item: WebsiteMediaItem) {
    setEditing(item);
    setEditTitle(item.title);
    setEditCaption(item.caption ?? '');
    setEditAlt(item.alt_text ?? '');
    setEditPlacement(item.placement);
    setEditProjectSlug(item.project_slug ?? '');
    setEditAssignedStaffId(item.assigned_staff_id ?? item.uploaded_by ?? '');
    setEditSort(String(item.sort_order));
    setEditPublished(item.is_published);
    setEditFeatured(item.is_featured);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    const parsedSort = Number.parseInt(editSort, 10);
    const res = await updateWebsiteMediaAction({
      id: editing.id,
      title: editTitle.trim(),
      caption: editCaption.trim(),
      altText: editAlt.trim(),
      placement: editPlacement,
      sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
      isPublished: editPublished,
      isFeatured: editFeatured,
      projectSlug: editProjectSlug || '',
      assignedStaffId: editAssignedStaffId || '',
    });
    setSavingEdit(false);

    if (!res.ok || !res.data) {
      toast.error(res.error ?? 'Could not save changes.');
      return;
    }

    setItems((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    setEditing(null);
    toast.success('Media details updated.');
  }

  async function handleDelete(item: WebsiteMediaItem) {
    const confirmed = window.confirm(
      `Delete "${item.title}" permanently from the website and storage?`
    );
    if (!confirmed) return;

    setBusyId(item.id);
    const res = await deleteWebsiteMediaAction({ id: item.id });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete media.');
      return;
    }

    setItems((prev) => prev.filter((r) => r.id !== item.id));
    toast.success('Media deleted.');
  }

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-[#0f2342] p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Total Library Items
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Live on Website
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {counts.published}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Active Hero Banners
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {counts.hero}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isCeo ? 'Delegated Staff' : 'Access Mode'}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {isCeo ? counts.delegated : 'Enabled'}
          </p>
        </div>
      </div>

      {/* CEO-only Staff Access Control Panel */}
      {isCeo ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShieldCheck className="size-4 text-[#0f2342]" />
                Website Media Access Control (CEO Only)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Fail-closed by default. Turn the toggle ON for specific Admin or Site Supervisor staff who should see and control this section. Every change is logged in Audit Logs.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              <Lock className="size-3 text-amber-600" />
              CEO Protected
            </span>
          </div>

          {accessRows.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-amber-300 bg-white/80 px-4 py-3 text-xs text-slate-600">
              No active Admin or Site Supervisor accounts found yet. Add staff under{' '}
              <Link href="/portal/staff" className="font-semibold text-[#0f2342] underline">
                Staff
              </Link>{' '}
              to delegate Website Media access.
            </p>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {accessRows.map((row) => {
                const isBusy = busyAccessId === row.id;
                return (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {row.fullName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {ROLE_LABELS[row.roleCode]}
                        {row.jobTitle ? ` · ${row.jobTitle}` : ''}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {row.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.hasAccess}
                      aria-label={`Toggle Website Media access for ${row.fullName}`}
                      disabled={isBusy}
                      onClick={() => handleToggleStaffAccess(row)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f2342] disabled:cursor-not-allowed disabled:opacity-50 ${
                        row.hasAccess
                          ? 'border-emerald-600 bg-emerald-600'
                          : 'border-slate-300 bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block size-4 transform rounded-full bg-white shadow transition-transform ${
                          row.hasAccess ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Upload className="size-4 text-slate-700" />
              Upload Photo or Video to Public Website
            </h2>
            <p className="text-xs text-slate-500">
              Accepts JPG, PNG, WebP, AVIF, MP4, or WebM up to 50 MB. Files go straight to the public <code>website-media</code> bucket.
            </p>
          </div>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Preview Main Site
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Choose File (Image or Video)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
              onChange={(e) => onFilePicked(e.target.files?.[0] ?? null)}
              className="block w-full cursor-pointer rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0f2342] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
            />
            {selectedFile ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-700">
                <CheckCircle2 className="size-3.5" />
                Ready: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.size)})
              </p>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Arrival Float Bridge Pouring"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Website Placement *
            </label>
            <select
              value={placement}
              onChange={(e) => setPlacement(e.target.value as WebsiteMediaPlacement)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {WEBSITE_MEDIA_PLACEMENTS.map((key) => (
                <option key={key} value={key}>
                  {PLACEMENT_META[key].label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              {PLACEMENT_META[placement].hint}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Responsible Staff *
            </label>
            <select
              value={assignedStaffId}
              onChange={(e) => setAssignedStaffId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.roleCode === 'CEO' ? 'CEO' : s.roleCode === 'ADMIN' ? 'Admin' : 'Supervisor'})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Caption (optional, shown on gallery cards)
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g. Structural slab curing at Victoria Island site"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sort Order (lower shows first)
            </label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Link to Project (optional)
            </label>
            <select
              value={projectSlug}
              onChange={(e) => setProjectSlug(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">None</option>
              {projectOptions.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Alt Text (accessibility / SEO)
            </label>
            <input
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Defaults to title if blank"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-5 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-slate-300"
              />
              Publish live
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded border-slate-300"
              />
              Featured
            </label>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-3">
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f2342] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="size-3.5" />
                Upload to Website
              </>
            )}
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterPlacement('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              filterPlacement === 'all'
                ? 'bg-[#0f2342] text-white'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            All ({items.length})
          </button>
          {WEBSITE_MEDIA_PLACEMENTS.map((key) => {
            const cnt = items.filter((i) => i.placement === key).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilterPlacement(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  filterPlacement === key
                    ? 'bg-[#0f2342] text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {PLACEMENT_META[key].label} ({cnt})
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter by responsible staff"
          value={filterStaffId}
          onChange={(e) => setFilterStaffId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="all">All Staff Owners</option>
          {staffOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.fullName}
            </option>
          ))}
        </select>
      </div>

      {/* Media Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center text-xs text-slate-500">
          No media found for this filter. Use the upload form above to add a Hero banner or site photo.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const busy = busyId === item.id;
            const ownerName =
              (item.assigned_staff_id && staffNameMap.get(item.assigned_staff_id)) ||
              (item.uploaded_by && staffNameMap.get(item.uploaded_by)) ||
              'Unassigned';
            const uploaderName =
              (item.uploaded_by && staffNameMap.get(item.uploaded_by)) || null;
            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative aspect-[16/10] bg-slate-900">
                  {item.media_type === 'video' ? (
                    <video
                      src={item.public_url}
                      controls
                      preload="metadata"
                      className="size-full object-cover"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.public_url}
                      alt={item.alt_text ?? item.title}
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  )}
                  <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#0f2342] shadow-xs">
                      {item.media_type === 'video' ? (
                        <Film className="size-3" />
                      ) : (
                        <ImageIcon className="size-3" />
                      )}
                      {PLACEMENT_META[item.placement].label}
                    </span>
                    {!item.is_published ? (
                      <span className="rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Hidden
                      </span>
                    ) : null}
                    {item.is_featured ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#0f2342]">
                        <Star className="size-2.5" />
                        Featured
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    {item.caption ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                        {item.caption}
                      </p>
                    ) : null}
                    <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      <UserCheck className="size-3 text-[#0f2342]" />
                      Owner: {ownerName}
                    </p>
                    {uploaderName && uploaderName !== ownerName ? (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Uploaded by {uploaderName}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatBytes(item.size_bytes)} · Order {item.sort_order} · {item.file_name}
                    </p>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggle(item, 'is_published')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {item.is_published ? (
                        <>
                          <EyeOff className="size-3" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="size-3" /> Publish
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggle(item, 'is_featured')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Star className="size-3" />
                      {item.is_featured ? 'Unfeature' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Pencil className="size-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(item)}
                      className="ml-auto inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Website Media</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Placement</label>
                  <select
                    value={editPlacement}
                    onChange={(e) => setEditPlacement(e.target.value as WebsiteMediaPlacement)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {WEBSITE_MEDIA_PLACEMENTS.map((key) => (
                      <option key={key} value={key}>
                        {PLACEMENT_META[key].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Sort Order</label>
                  <input
                    type="number"
                    value={editSort}
                    onChange={(e) => setEditSort(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Responsible Staff</label>
                <select
                  value={editAssignedStaffId}
                  onChange={(e) => setEditAssignedStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="">Unassigned</option>
                  {staffOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.roleCode === 'CEO' ? 'CEO' : s.roleCode === 'ADMIN' ? 'Admin' : 'Supervisor'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Caption</label>
                <input
                  type="text"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Alt Text</label>
                <input
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Project Link (optional)</label>
                <select
                  value={editProjectSlug}
                  onChange={(e) => setEditProjectSlug(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="">None</option>
                  {projectOptions.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-5 pt-1">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editPublished}
                    onChange={(e) => setEditPublished(e.target.checked)}
                  />
                  Published live
                </label>
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editFeatured}
                    onChange={(e) => setEditFeatured(e.target.checked)}
                  />
                  Featured
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-lg bg-[#0f2342] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}