'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDownToLine,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  ImagePlus,
  Images,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  createPublicProjectAction,
  deletePublicProjectAction,
  togglePublicProjectFieldAction,
  updatePublicProjectAction,
} from '@/features/public-projects/actions';
import {
  QuickProjectPhotoUploader,
  type ProjectPhotoSummary,
} from '@/features/public-projects/components/quick-project-photo-uploader';
import type { PublicProjectStatus } from '@/config/company';
import {
  slugifyProjectTitle,
  type PublicProjectDraft,
} from '@/lib/public-projects-draft';
import {
  PUBLIC_PROJECT_CATEGORIES,
  PUBLIC_PROJECT_STATUSES,
  type InternalProjectOption,
  type PublicProjectRow,
} from '@/types/public-projects';

interface Props {
  initialItems: PublicProjectRow[];
  initialDraft?: PublicProjectDraft | null;
  internalProjects?: InternalProjectOption[];
  internalProjectsError?: string | null;
  photoCounts: Record<string, number>;
  photosBySlug?: Record<string, ProjectPhotoSummary[]>;
  currentUserId?: string;
  canManageMedia?: boolean;
  canDelete: boolean;
  setupRequired: boolean;
  setupError: string | null;
}

const STATUS_BADGE: Record<PublicProjectStatus, string> = {
  Planning: 'bg-sky-100 text-sky-800',
  Ongoing: 'bg-amber-100 text-amber-900',
  Completed: 'bg-emerald-100 text-emerald-800',
  Suspended: 'bg-slate-200 text-slate-700',
};

const DEFAULT_CATEGORY =
  PUBLIC_PROJECT_CATEGORIES[0] ?? 'General Building Construction';

export function PublicProjectsWorkbench({
  initialItems,
  initialDraft = null,
  internalProjects = [],
  internalProjectsError = null,
  photoCounts,
  photosBySlug = {},
  currentUserId = '',
  canManageMedia = false,
  canDelete,
  setupRequired,
  setupError,
}: Props) {
  const [items, setItems] = useState<PublicProjectRow[]>(initialItems);
  const [galleryMap, setGalleryMap] = useState<Record<string, ProjectPhotoSummary[]>>(photosBySlug);
  const [photoModalItem, setPhotoModalItem] = useState<PublicProjectRow | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [selectedInternalId, setSelectedInternalId] = useState('');
  const [allowInternalPull, setAllowInternalPull] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create form
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [slug, setSlug] = useState(initialDraft?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(false);
  const [location, setLocation] = useState(initialDraft?.location ?? '');
  const [category, setCategory] = useState<string>(
    initialDraft?.category || DEFAULT_CATEGORY
  );
  const [status, setStatus] = useState<PublicProjectStatus>(
    initialDraft?.status ?? 'Ongoing'
  );
  const [clientLabel, setClientLabel] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [startDate, setStartDate] = useState(initialDraft?.startDate ?? '');
  const [completionDate, setCompletionDate] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(!initialDraft);
  const [featured, setFeatured] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<PublicProjectRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editStatus, setEditStatus] = useState<PublicProjectStatus>('Ongoing');
  const [editClientLabel, setEditClientLabel] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editCompletionDate, setEditCompletionDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editSort, setEditSort] = useState('0');
  const [editPublished, setEditPublished] = useState(true);
  const [editFeatured, setEditFeatured] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const counts = useMemo(
    () => ({
      total: items.length,
      completed: items.filter((p) => p.status === 'Completed' && p.is_published).length,
      ongoing: items.filter((p) => p.status === 'Ongoing' && p.is_published).length,
    }),
    [items]
  );

  const existingSlugs = useMemo(
    () => new Set<string>(items.map((row) => row.slug)),
    [items]
  );

  const activeDraft = initialDraft && !draftDismissed ? initialDraft : null;
  const needsApproval = Boolean(selectedInternalId || activeDraft);

  const currentSlug = (slug || slugifyProjectTitle(title)).trim().toLowerCase();
  const duplicateRow = useMemo(() => {
    if (!needsApproval || !currentSlug) return null;
    return items.find((row) => row.slug === currentSlug) ?? null;
  }, [needsApproval, currentSlug, items]);

  function handleSelectInternalProject(projectId: string) {
    setDraftDismissed(true);
    setSelectedInternalId(projectId);
    setAllowInternalPull(false);

    if (!projectId) {
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setLocation('');
      setCategory(DEFAULT_CATEGORY);
      setStatus('Ongoing');
      setClientLabel('');
      setCoverImageUrl('');
      setStartDate('');
      setCompletionDate('');
      setDescription('');
      setSortOrder('0');
      setFeatured(false);
      setIsPublished(true);
      return;
    }

    const picked = internalProjects.find((p) => p.id === projectId);
    if (!picked) return;

    setTitle(picked.title);
    setSlug(picked.slug);
    setSlugTouched(false);
    setLocation(picked.location);
    setCategory(picked.category || DEFAULT_CATEGORY);
    setStatus(picked.status);
    setClientLabel('');
    setStartDate(picked.startDate);
    setCompletionDate('');
    setDescription('');
    setFeatured(false);
    setIsPublished(false);

    toast.info(
      'Safe fields loaded as hidden Draft. Add a public summary and tick the permission box to save.'
    );
  }

  function handleTitleChange(val: string) {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyProjectTitle(val));
    }
  }

  function clearCreateForm() {
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setLocation('');
    setCategory(DEFAULT_CATEGORY);
    setStatus('Ongoing');
    setClientLabel('');
    setCoverImageUrl('');
    setStartDate('');
    setCompletionDate('');
    setDescription('');
    setSortOrder('0');
    setFeatured(false);
    setIsPublished(true);
    setSelectedInternalId('');
    setAllowInternalPull(false);
    setDraftDismissed(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (needsApproval && !allowInternalPull) {
      toast.error(
        'Please tick the permission box confirming this internal project may be added to Public Portfolio.'
      );
      return;
    }

    setSaving(true);
    const parsedSort = Number.parseInt(sortOrder, 10);
    const res = await createPublicProjectAction({
      title: title.trim(),
      slug: (slug || slugifyProjectTitle(title)).trim().toLowerCase(),
      location: location.trim(),
      category: category.trim(),
      status,
      clientLabel: clientLabel.trim(),
      coverImageUrl: coverImageUrl.trim(),
      startDate,
      completionDate,
      description: description.trim(),
      sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
      isPublished,
      featured,
    });
    setSaving(false);

    if (!res.ok || !res.data) {
      toast.error(res.error ?? 'Could not create public project.');
      return;
    }

    setItems((prev) => [res.data!, ...prev]);
    clearCreateForm();
    toast.success(
      res.data.is_published
        ? 'Public project published. Click Add Photos on its card to upload images.'
        : 'Saved as hidden draft. Click Add Photos or Publish on its card when ready.'
    );
  }

  async function handleToggle(
    item: PublicProjectRow,
    field: 'is_published' | 'featured'
  ) {
    setBusyId(item.id);
    const nextValue = !item[field];
    const res = await togglePublicProjectFieldAction({
      id: item.id,
      field,
      value: nextValue,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update project.');
      return;
    }

    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, [field]: nextValue } : row))
    );
    toast.success(
      field === 'is_published'
        ? nextValue
          ? 'Published to website.'
          : 'Hidden from website.'
        : nextValue
          ? 'Featured on homepage.'
          : 'Removed featured flag.'
    );
  }

  function openEdit(item: PublicProjectRow) {
    setEditing(item);
    setEditTitle(item.title);
    setEditLocation(item.location);
    setEditCategory(item.category);
    setEditStatus(item.status);
    setEditClientLabel(item.client_label ?? '');
    setEditCoverUrl(item.cover_image_url ?? '');
    setEditStartDate(item.start_date ?? '');
    setEditCompletionDate(item.completion_date ?? '');
    setEditDescription(item.description);
    setEditSort(String(item.sort_order));
    setEditPublished(item.is_published);
    setEditFeatured(item.featured);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    const parsedSort = Number.parseInt(editSort, 10);
    const res = await updatePublicProjectAction({
      id: editing.id,
      title: editTitle.trim(),
      location: editLocation.trim(),
      category: editCategory.trim(),
      status: editStatus,
      clientLabel: editClientLabel.trim(),
      coverImageUrl: editCoverUrl.trim(),
      startDate: editStartDate,
      completionDate: editCompletionDate,
      description: editDescription.trim(),
      sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
      isPublished: editPublished,
      featured: editFeatured,
    });
    setSavingEdit(false);

    if (!res.ok || !res.data) {
      toast.error(res.error ?? 'Could not save project.');
      return;
    }

    setItems((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    setEditing(null);
    toast.success('Public project updated.');
  }

  async function handleDelete(item: PublicProjectRow) {
    if (
      !window.confirm(
        `Delete public showcase "${item.title}"? (Photos in Website Media are kept.)`
      )
    ) {
      return;
    }
    setBusyId(item.id);
    const res = await deletePublicProjectAction({ id: item.id });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete project.');
      return;
    }

    setItems((prev) => prev.filter((r) => r.id !== item.id));
    toast.success('Public project deleted.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-700 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Globe className="size-4 shrink-0 text-[#0f2342]" />
          <span>
            <strong>Manual Opt-In Only:</strong> Internal projects never auto-publish here. Pull one below only when you want to showcase it — budgets, private client names, staff, and reports always stay private.
          </span>
        </div>
        <Link
          href="/portal/website-media"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-100"
        >
          <Images className="size-3.5" />
          Open Website Media
        </Link>
      </div>

      {setupRequired ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="flex items-center gap-2 font-bold">
            <AlertTriangle className="size-4 shrink-0" />
            Database table `public.public_projects` is not created yet
          </p>
          <p className="mt-1 text-amber-900">
            Run <code>supabase/migrations/20261231000240_phase21_testimonials_and_public_projects.sql</code> in Supabase SQL Editor, then refresh.
            {setupError ? ` (${setupError})` : ''}
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-[#0f2342] p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Total Portfolio Items
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Live Completed (Last Work)
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {counts.completed}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Live Ongoing (Current)
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700">
            {counts.ongoing}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Plus className="size-4 text-[#0f2342]" />
            Add Public Showcase Project
          </h2>
          <Link
            href="/projects"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Preview /projects
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="ee-pull-internal-project"
              className="flex items-center gap-1.5 font-bold text-[#0f2342]"
            >
              <ArrowDownToLine className="size-3.5 text-[#9A7210]" />
              Pull from Internal Project (Optional)
            </label>
            {needsApproval ? (
              <button
                type="button"
                onClick={clearCreateForm}
                className="font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                Clear &amp; start blank
              </button>
            ) : null}
          </div>
          <select
            id="ee-pull-internal-project"
            value={selectedInternalId}
            onChange={(e) => handleSelectInternalProject(e.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
          >
            <option value="">
              -- Create manually (nothing pulled from Projects) --
            </option>
            {internalProjects.map((p) => {
              const alreadyAdded = existingSlugs.has(p.slug);
              return (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} - ` : ''}
                  {p.title}
                  {p.rawStatus ? ` (${p.rawStatus})` : ` (${p.status})`}
                  {alreadyAdded ? ' [Already in Portfolio]' : ''}
                </option>
              );
            })}
          </select>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Copies only title, location, category, status, and start date into this form as a hidden draft. Budgets, private clients, team lists, and reports are never copied.
            {internalProjectsError ? ` (Picker notice: ${internalProjectsError})` : ''}
          </p>
        </div>

        {duplicateRow ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
              <span>
                <strong>/{duplicateRow.slug}</strong> is already in Public Portfolio. Click{' '}
                <strong>Edit Existing</strong> to update it, or change the title and slug to save a separate showcase.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openEdit(duplicateRow)}
              className="rounded-lg bg-[#0f2342] px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
            >
              Edit Existing
            </button>
          </div>
        ) : null}

        <div className="grid gap-4 text-xs md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Project Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g. Lekki Phase 1 Contemporary Duplex"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              URL Slug * (links photos)
            </label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugifyProjectTitle(e.target.value));
              }}
              placeholder="lekki-phase-1-duplex"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[11px] text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Location *
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Lekki, Lagos"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Category *
            </label>
            <input
              type="text"
              list="ee-project-categories"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
            <datalist id="ee-project-categories">
              {PUBLIC_PROJECT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Status *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PublicProjectStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
            >
              {PUBLIC_PROJECT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Public Client Label (optional)
            </label>
            <input
              type="text"
              value={clientLabel}
              onChange={(e) => setClientLabel(e.target.value)}
              placeholder="e.g. Private Homeowner (blank by default)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Start Date (optional)
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Completion Date (optional)
            </label>
            <input
              type="date"
              value={completionDate}
              onChange={(e) => setCompletionDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">
                Cover URL (optional)
              </label>
              <input
                type="text"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="Auto from linked media"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div className="md:col-span-2 lg:col-span-3">
            <label className="mb-1 block font-semibold text-slate-700">
              Public Project Scope / Summary *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Public description of scope, structure, and finishes (no confidential pricing or private names)."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
        </div>

        {needsApproval ? (
          <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/75 p-3 text-xs text-amber-950">
            <input
              type="checkbox"
              checked={allowInternalPull}
              onChange={(e) => setAllowInternalPull(e.target.checked)}
              className="mt-0.5"
            />
            <span className="flex items-start gap-1.5">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-amber-800" />
              <span>
                <strong>Allow pulling into Public Portfolio:</strong> I confirm only public-safe details are included (no budget, private client name, staff assignments, or internal site reports).
              </span>
            </span>
          </label>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
          <div className="flex flex-wrap gap-5 font-medium text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              Publish live immediately
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
              />
              Feature first
            </label>
          </div>
          <button
            type="submit"
            disabled={saving || setupRequired || (needsApproval && !allowInternalPull)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f2342] px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Plus className="size-3.5" />
                {isPublished ? 'Save & Publish' : 'Save as Draft'}
              </>
            )}
          </button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center text-xs text-slate-500">
          No public portfolio projects yet. Pick an internal project above (or add one manually) to make it appear on the homepage and in the <strong>Website Media</strong> link dropdown.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const busy = busyId === item.id;
            const linkedPhotos = galleryMap[item.slug] ?? [];
            const linkedCount = Math.max(linkedPhotos.length, photoCounts[item.slug] ?? 0);
            const thumbs = linkedPhotos.slice(0, 4);
            const overflowCount = Math.max(0, linkedCount - thumbs.length);

            return (
              <div
                key={item.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE[item.status]}`}
                  >
                    {item.status}
                  </span>
                  <div className="flex gap-1.5">
                    {!item.is_published ? (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Hidden
                      </span>
                    ) : null}
                    {item.featured ? (
                      <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-[#0f2342]">
                        Featured
                      </span>
                    ) : null}
                  </div>
                </div>

                <h3 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="mt-0.5 text-[11px] font-semibold text-[#9A7210]">
                  {item.category}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <MapPin className="size-3 shrink-0" />
                  {item.location}
                </p>
                <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
                  {item.description}
                </p>

                {thumbs.length > 0 ? (
                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    {thumbs.map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                      >
                        {photo.media_type === 'video' ? (
                          <div className="flex size-full items-center justify-center bg-slate-900 text-amber-300">
                            <Film className="size-4" />
                          </div>
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={photo.public_url}
                            alt={photo.title}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        )}
                        {idx === 3 && overflowCount > 0 ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/65 text-xs font-bold text-white">
                            +{overflowCount}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="font-mono text-slate-500">/{item.slug}</span>
                  <Link
                    href={`/projects/${item.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-semibold text-[#0f2342] hover:underline"
                  >
                    <Images className="size-3" />
                    {linkedCount} photo{linkedCount === 1 ? '' : 's'}
                  </Link>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                  {canManageMedia ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPhotoModalItem(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#C59B27]/50 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-[#0f2342] hover:bg-amber-100 disabled:opacity-50"
                    >
                      <ImagePlus className="size-3 text-[#9A7210]" />
                      Add Photos
                    </button>
                  ) : null}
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
                    onClick={() => handleToggle(item, 'featured')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Star className="size-3" />
                    {item.featured ? 'Unfeature' : 'Feature'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Pencil className="size-3" /> Edit
                  </button>
                  {canDelete ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(item)}
                      className="ml-auto inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {photoModalItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#0f2342]">
                  Photos for {photoModalItem.title}
                </h3>
                <p className="font-mono text-[10px] text-slate-500">
                  /projects/{photoModalItem.slug}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalItem(null)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <QuickProjectPhotoUploader
              key={photoModalItem.slug}
              projectSlug={photoModalItem.slug}
              projectTitle={photoModalItem.title}
              currentUserId={currentUserId}
              existingPhotos={galleryMap[photoModalItem.slug] ?? []}
              onUploaded={(added) => {
                setGalleryMap((prev) => ({
                  ...prev,
                  [photoModalItem.slug]: [
                    ...added,
                    ...(prev[photoModalItem.slug] ?? []),
                  ],
                }));
              }}
            />

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <Link
                href="/portal/website-media"
                className="font-semibold text-slate-600 hover:text-[#0f2342] hover:underline"
              >
                Reorder or delete photos in Website Media
              </Link>
              <button
                type="button"
                onClick={() => setPhotoModalItem(null)}
                className="rounded-lg bg-[#0f2342] px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Public Project</h3>
                <p className="font-mono text-[10px] text-slate-500">
                  Slug locked: /{editing.slug} (keeps linked photos &amp; SEO URLs intact)
                </p>
              </div>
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
                  <label className="mb-1 block font-semibold text-slate-700">Location</label>
                  <input
                    type="text"
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Category</label>
                  <input
                    type="text"
                    required
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PublicProjectStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {PUBLIC_PROJECT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Start Date</label>
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Completion</label>
                  <input
                    type="date"
                    value={editCompletionDate}
                    onChange={(e) => setEditCompletionDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Public Client Label
                  </label>
                  <input
                    type="text"
                    value={editClientLabel}
                    onChange={(e) => setEditClientLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Order</label>
                  <input
                    type="number"
                    value={editSort}
                    onChange={(e) => setEditSort(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Cover Image URL (optional)
                </label>
                <input
                  type="text"
                  value={editCoverUrl}
                  onChange={(e) => setEditCoverUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Public Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="flex gap-5 pt-1 font-medium text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editPublished}
                    onChange={(e) => setEditPublished(e.target.checked)}
                  />
                  Published live
                </label>
                <label className="flex items-center gap-2">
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