'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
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
  WEBSITE_MEDIA_MAX_BATCH,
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

function cleanFileTitle(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 100) || 'Site Media';
}

async function optimizeImageIfNeeded(file: File, enabled: boolean): Promise<File> {
  if (!enabled) return file;
  if (file.type === 'image/avif' || file.type.startsWith('video/')) return file;
  if (file.size <= 450 * 1024) return file;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size <= 1200 * 1024) return file;

      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);

      const targetMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      const targetExt = targetMime === 'image/webp' ? 'webp' : 'jpg';
      const quality = targetMime === 'image/webp' ? 0.84 : 0.82;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, targetMime, quality)
      );
      if (!blob || blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
      return new File([blob], `${baseName}.${targetExt}`, { type: targetMime });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

type QueueStatus = 'queued' | 'optimizing' | 'uploading' | 'saving' | 'done' | 'error';

interface QueuedMediaFile {
  localId: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  title: string;
  customTitle: boolean;
  status: QueueStatus;
  errorMsg: string | null;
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
  const [filterProjectSlug, setFilterProjectSlug] = useState<string>('all');
  const [showGuide, setShowGuide] = useState(true);

  // CEO Staff Access Control state
  const [accessRows, setAccessRows] = useState<MediaAccessStaffRow[]>(initialAccessRows);
  const [busyAccessId, setBusyAccessId] = useState<string | null>(null);

  // Batch Upload form state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<QueuedMediaFile[]>([]);
  const queueRef = useRef<QueuedMediaFile[]>([]);
  queueRef.current = queue;
  const [dragActive, setDragActive] = useState(false);

  const [titlePrefix, setTitlePrefix] = useState('');
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [placement, setPlacement] = useState<WebsiteMediaPlacement>('project');
  const [projectSlug, setProjectSlug] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState<string>(currentUserId);
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [autoCompress, setAutoCompress] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });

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

  useEffect(() => {
    return () => {
      for (const entry of queueRef.current) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    };
  }, []);

  const staffNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffOptions) {
      map.set(s.id, s.fullName);
    }
    return map;
  }, [staffOptions]);

  const projectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projectOptions) {
      map.set(p.slug, p.title);
    }
    return map;
  }, [projectOptions]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterPlacement !== 'all' && item.placement !== filterPlacement) {
        return false;
      }
      if (filterStaffId !== 'all') {
        const ownerId = item.assigned_staff_id ?? item.uploaded_by ?? '';
        if (ownerId !== filterStaffId) return false;
      }
      if (filterProjectSlug !== 'all') {
        if (filterProjectSlug === '__none__') {
          if (item.project_slug) return false;
        } else if (item.project_slug !== filterProjectSlug) {
          return false;
        }
      }
      return true;
    });
  }, [items, filterPlacement, filterStaffId, filterProjectSlug]);

  const counts = useMemo(() => {
    return {
      total: items.length,
      published: items.filter((i) => i.is_published).length,
      hero: items.filter((i) => i.placement === 'hero' && i.is_published).length,
      delegated: accessRows.filter((r) => r.hasAccess).length,
    };
  }, [items, accessRows]);

  const pendingQueueCount = queue.filter((q) => q.status === 'queued' || q.status === 'error').length;
  const failedQueueCount = queue.filter((q) => q.status === 'error').length;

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

  function addFilesToQueue(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const currentCount = queue.length;
    const availableSlots = WEBSITE_MEDIA_MAX_BATCH - currentCount;

    if (availableSlots <= 0) {
      toast.error(`Maximum ${WEBSITE_MEDIA_MAX_BATCH} files per batch. Upload or clear the queue first.`);
      return;
    }

    const accepted: QueuedMediaFile[] = [];
    const skipped: string[] = [];

    for (const file of incoming) {
      if (accepted.length >= availableSlots) {
        skipped.push(`${file.name} (batch limit ${WEBSITE_MEDIA_MAX_BATCH})`);
        continue;
      }
      if (!ALL_ALLOWED_MEDIA_MIMES.includes(file.type)) {
        skipped.push(`${file.name} (unsupported type)`);
        continue;
      }
      if (file.size > WEBSITE_MEDIA_MAX_BYTES) {
        skipped.push(`${file.name} (over 50 MB)`);
        continue;
      }
      accepted.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        isVideo: (ALLOWED_VIDEO_MIMES as readonly string[]).includes(file.type),
        title: cleanFileTitle(file.name),
        customTitle: false,
        status: 'queued',
        errorMsg: null,
      });
    }

    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
      toast.success(`Added ${accepted.length} file${accepted.length === 1 ? '' : 's'} to upload queue.`);
    }
    if (skipped.length > 0) {
      toast.error(`Skipped ${skipped.length}: ${skipped.slice(0, 2).join(', ')}${skipped.length > 2 ? '…' : ''}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeQueuedFile(localId: string) {
    setQueue((prev) => {
      const target = prev.find((q) => q.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.localId !== localId);
    });
  }

  function clearQueue() {
    if (uploading) return;
    for (const q of queue) URL.revokeObjectURL(q.previewUrl);
    setQueue([]);
    setUploadProgress({ current: 0, total: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function updateQueuedTitle(localId: string, nextTitle: string) {
    setQueue((prev) =>
      prev.map((q) =>
        q.localId === localId ? { ...q, title: nextTitle, customTitle: true } : q
      )
    );
  }

  function applyPrefixToQueue() {
    const prefix = titlePrefix.trim();
    if (!prefix) {
      toast.error('Type a Batch Title Prefix first.');
      return;
    }
    setQueue((prev) => {
      const single = prev.length === 1;
      return prev.map((q, idx) =>
        q.status === 'done'
          ? q
          : {
              ...q,
              title: single ? prefix : `${prefix} — ${String(idx + 1).padStart(2, '0')}`,
              customTitle: true,
            }
      );
    });
    toast.success('Applied prefix to queued items.');
  }

  async function runQueueUpload(onlyFailed = false) {
    const targets = queue.filter((q) =>
      onlyFailed ? q.status === 'error' : q.status === 'queued' || q.status === 'error'
    );
    if (targets.length === 0) {
      toast.error('Choose one or more images or videos first.');
      return;
    }

    setUploading(true);
    setUploadProgress({ current: 0, total: targets.length });
    const supabase = createBrowserClient();
    const parsedBaseSort = Number.parseInt(sortOrder, 10);
    const baseSort = Number.isFinite(parsedBaseSort) ? parsedBaseSort : 0;
    const prefixTrimmed = titlePrefix.trim();
    const singleFileBatch = queue.length === 1;

    let succeeded = 0;
    let failed = 0;
    const insertedItems: WebsiteMediaItem[] = [];

    try {
      for (let i = 0; i < targets.length; i++) {
        const entry = targets[i];
        if (!entry) continue;

        const queueIndex = queue.findIndex((q) => q.localId === entry.localId);
        const displayIndex = queueIndex >= 0 ? queueIndex : i;

        let finalTitle = entry.title.trim();
        if (!entry.customTitle && prefixTrimmed) {
          finalTitle = singleFileBatch
            ? prefixTrimmed
            : `${prefixTrimmed} — ${String(displayIndex + 1).padStart(2, '0')}`;
        }
        if (finalTitle.length < 2) {
          finalTitle = cleanFileTitle(entry.file.name);
        }

        const effectiveAlt =
          altText.trim().length > 0
            ? singleFileBatch
              ? altText.trim()
              : `${altText.trim()} (${displayIndex + 1})`
            : finalTitle;

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === entry.localId
              ? { ...q, status: 'optimizing', errorMsg: null }
              : q
          )
        );

        const preparedFile = await optimizeImageIfNeeded(entry.file, autoCompress);
        const ext = getSafeExtension(preparedFile);
        const randomPart = Math.random().toString(36).slice(2, 9);
        const storagePath = `${placement}/${Date.now()}-${displayIndex}-${randomPart}.${ext}`;
        const isVideo = (ALLOWED_VIDEO_MIMES as readonly string[]).includes(preparedFile.type);

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === entry.localId ? { ...q, status: 'uploading' } : q
          )
        );

        const { error: uploadErr } = await supabase.storage
          .from(WEBSITE_MEDIA_BUCKET)
          .upload(storagePath, preparedFile, {
            contentType: preparedFile.type,
            upsert: false,
            cacheControl: '31536000',
          });

        if (uploadErr) {
          failed += 1;
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === entry.localId
                ? { ...q, status: 'error', errorMsg: uploadErr.message }
                : q
            )
          );
          setUploadProgress({ current: i + 1, total: targets.length });
          continue;
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === entry.localId ? { ...q, status: 'saving' } : q
          )
        );

        const res = await createWebsiteMediaRecordAction({
          title: finalTitle.slice(0, 120),
          caption: caption.trim(),
          altText: effectiveAlt.slice(0, 180),
          placement,
          mediaType: isVideo ? 'video' : 'image',
          storagePath,
          fileName: preparedFile.name,
          mimeType: preparedFile.type,
          sizeBytes: preparedFile.size,
          sortOrder: baseSort + displayIndex,
          isPublished,
          isFeatured,
          projectSlug: projectSlug || '',
          assignedStaffId: assignedStaffId || currentUserId,
        });

        if (!res.ok || !res.data) {
          await supabase.storage.from(WEBSITE_MEDIA_BUCKET).remove([storagePath]);
          failed += 1;
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === entry.localId
                ? {
                    ...q,
                    status: 'error',
                    errorMsg: res.error ?? 'Could not save metadata.',
                  }
                : q
            )
          );
        } else {
          succeeded += 1;
          insertedItems.push(res.data);
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === entry.localId
                ? { ...q, status: 'done', title: finalTitle, errorMsg: null }
                : q
            )
          );
        }

        setUploadProgress({ current: i + 1, total: targets.length });
      }

      if (insertedItems.length > 0) {
        setItems((prev) => [...insertedItems.reverse(), ...prev]);
      }

      if (failed === 0 && succeeded > 0) {
        toast.success(
          `Uploaded ${succeeded} item${succeeded === 1 ? '' : 's'} live to the public website.`
        );
        // Clear finished queue automatically & reset batch inputs slightly
        setQueue((prev) => {
          for (const q of prev) URL.revokeObjectURL(q.previewUrl);
          return [];
        });
        setTitlePrefix('');
        setCaption('');
        setAltText('');
        setSortOrder(String(baseSort + targets.length));
      } else if (succeeded > 0 && failed > 0) {
        toast.warning(`Uploaded ${succeeded} item(s). ${failed} failed — click Retry Failed.`);
      } else {
        toast.error('Upload failed. Check errors on the queued items.');
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runQueueUpload(false);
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

      {/* Collapsible Content Checklist */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <BookOpen className="size-4 text-[#9A7210]" />
            What Media to Post — 6 Placement Checklist
          </span>
          {showGuide ? (
            <ChevronUp className="size-4 text-slate-500" />
          ) : (
            <ChevronDown className="size-4 text-slate-500" />
          )}
        </button>

        {showGuide ? (
          <div className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {WEBSITE_MEDIA_PLACEMENTS.map((key) => {
              const meta = PLACEMENT_META[key];
              const count = items.filter((i) => i.placement === key && i.is_published).length;
              return (
                <div
                  key={key}
                  className="flex flex-col gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0f2342]">{meta.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        count > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {count} live
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-700">
                    {meta.whereShown}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {meta.recommendedCount} &middot; {meta.aspectRatio}
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                    {meta.examples.map((ex) => (
                      <li key={ex}>{ex}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setPlacement(key);
                      fileInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="mt-auto pt-2 text-left text-[11px] font-semibold text-[#9A7210] hover:underline"
                  >
                    Select &ldquo;{meta.label}&rdquo; for upload &rarr;
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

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

      {/* Multi-File Batch Upload Form */}
      <form
        onSubmit={handleUploadSubmit}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Upload className="size-4 text-slate-700" />
              Upload Photos or Videos (Up to {WEBSITE_MEDIA_MAX_BATCH} at Once)
            </h2>
            <p className="text-xs text-slate-500">
              Select or drop multiple JPG, PNG, WebP, AVIF, MP4, or WebM files (50 MB max each). Uploads sequentially straight to Supabase so large batches stay reliable.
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

        {/* Drag & Drop Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (!uploading) addFilesToQueue(e.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            dragActive
              ? 'border-[#C59B27] bg-amber-50/70'
              : 'border-slate-300 bg-slate-50/80'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            disabled={uploading}
            accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
            onChange={(e) => addFilesToQueue(e.target.files)}
            className="mx-auto block w-full max-w-md cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0f2342] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800 disabled:opacity-50"
          />
          <p className="mt-2 text-[11px] text-slate-500">
            Drag &amp; drop up to {WEBSITE_MEDIA_MAX_BATCH} files here, or hold Ctrl / Shift to select multiple photos for a current project.
          </p>
        </div>

        {/* Batch Metadata Controls */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Website Placement *
            </label>
            <select
              value={placement}
              disabled={uploading}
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
              {PLACEMENT_META[placement].whereShown}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Link All to Project (recommended for batches)
            </label>
            <select
              value={projectSlug}
              disabled={uploading}
              onChange={(e) => setProjectSlug(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">None (general gallery)</option>
              {projectOptions.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Responsible Staff *
            </label>
            <select
              value={assignedStaffId}
              disabled={uploading}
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
              Batch Title Prefix (optional — auto-numbers queue as 01, 02, 03…)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                disabled={uploading}
                value={titlePrefix}
                onChange={(e) => setTitlePrefix(e.target.value)}
                placeholder="e.g. Victoria Island Slab Pour — Dec 2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              {queue.length > 0 ? (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={applyPrefixToQueue}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Apply
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Starting Sort Order (auto +1 each)
            </label>
            <input
              type="number"
              disabled={uploading}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Shared Caption (optional)
            </label>
            <input
              type="text"
              disabled={uploading}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g. First-floor concrete pour and site engineer inspection"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Alt Text (defaults to each title)
            </label>
            <input
              type="text"
              disabled={uploading}
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Optional accessibility label"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-700 lg:col-span-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPublished}
                disabled={uploading}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-slate-300"
              />
              Publish live immediately
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isFeatured}
                disabled={uploading}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded border-slate-300"
              />
              Mark as Featured
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={autoCompress}
                disabled={uploading}
                onChange={(e) => setAutoCompress(e.target.checked)}
                className="rounded border-slate-300"
              />
              Auto-compress large photos (max 1920px, faster mobile loading)
            </label>
          </div>
        </div>

        {/* Queued Files Preview Grid */}
        {queue.length > 0 ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Queue: {queue.length} / {WEBSITE_MEDIA_MAX_BATCH} selected
                {uploading ? ` — Processing ${uploadProgress.current} of ${uploadProgress.total}` : ''}
              </p>
              {!uploading ? (
                <button
                  type="button"
                  onClick={clearQueue}
                  className="text-xs font-semibold text-red-700 hover:underline"
                >
                  Clear queue
                </button>
              ) : null}
            </div>

            {uploading && uploadProgress.total > 0 ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-[#0f2342] transition-all duration-300"
                  style={{
                    width: `${Math.round((uploadProgress.current / uploadProgress.total) * 100)}%`,
                  }}
                />
              </div>
            ) : null}

            <div className="grid max-h-[380px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {queue.map((entry, idx) => (
                <div
                  key={entry.localId}
                  className="flex gap-2.5 rounded-xl border border-slate-200 bg-white p-2"
                >
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                    {entry.isVideo ? (
                      <video
                        src={entry.previewUrl}
                        muted
                        className="size-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={entry.previewUrl}
                        alt={entry.title}
                        className="size-full object-cover"
                      />
                    )}
                    <span className="absolute top-0.5 left-0.5 rounded bg-black/70 px-1 font-mono text-[9px] text-white">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <input
                      type="text"
                      value={entry.title}
                      disabled={uploading || entry.status === 'done'}
                      onChange={(e) => updateQueuedTitle(entry.localId, e.target.value)}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-900"
                    />
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="truncate text-slate-400">
                        {formatBytes(entry.file.size)}
                      </span>
                      {entry.status === 'queued' ? (
                        <span className="font-semibold text-slate-500">Queued</span>
                      ) : entry.status === 'optimizing' ? (
                        <span className="font-semibold text-amber-700">Optimizing…</span>
                      ) : entry.status === 'uploading' ? (
                        <span className="font-semibold text-blue-700">Uploading…</span>
                      ) : entry.status === 'saving' ? (
                        <span className="font-semibold text-indigo-700">Saving…</span>
                      ) : entry.status === 'done' ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                          <CheckCircle2 className="size-3" /> Done
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-red-700">
                          <AlertCircle className="size-3" /> Failed
                        </span>
                      )}
                    </div>
                    {entry.errorMsg ? (
                      <p className="truncate text-[10px] text-red-600" title={entry.errorMsg}>
                        {entry.errorMsg}
                      </p>
                    ) : null}
                  </div>

                  {!uploading && entry.status !== 'done' ? (
                    <button
                      type="button"
                      aria-label={`Remove ${entry.file.name}`}
                      onClick={() => removeQueuedFile(entry.localId)}
                      className="self-start rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          {failedQueueCount > 0 && !uploading ? (
            <button
              type="button"
              onClick={() => runQueueUpload(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <RotateCcw className="size-3.5" />
              Retry Failed ({failedQueueCount})
            </button>
          ) : null}
          <button
            type="submit"
            disabled={uploading || pendingQueueCount === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f2342] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Uploading {uploadProgress.current}/{uploadProgress.total}...
              </>
            ) : (
              <>
                <Upload className="size-3.5" />
                {pendingQueueCount > 1
                  ? `Upload ${pendingQueueCount} Files to Website`
                  : 'Upload to Website'}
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

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by project"
            value={filterProjectSlug}
            onChange={(e) => setFilterProjectSlug(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Projects</option>
            <option value="__none__">No Project Link</option>
            {projectOptions.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </select>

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
      </div>

      {/* Media Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center text-xs text-slate-500">
          No media found for this filter. Use the multi-file upload box above to post a Hero banner or project photo batch.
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
            const linkedProject =
              item.project_slug ? projectNameMap.get(item.project_slug) ?? item.project_slug : null;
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
                    {linkedProject ? (
                      <p className="mt-1 text-[11px] font-semibold text-[#9A7210]">
                        Project: {linkedProject}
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