'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Quote,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  createTestimonialAction,
  deleteTestimonialAction,
  toggleTestimonialFieldAction,
  updateTestimonialAction,
} from '@/features/testimonials/actions';
import type { TestimonialItem } from '@/types/testimonials';

interface Props {
  initialItems: TestimonialItem[];
  projectOptions: Array<{ slug: string; title: string }>;
  setupRequired: boolean;
  setupError: string | null;
}

export function TestimonialsWorkbench({
  initialItems,
  projectOptions,
  setupRequired,
  setupError,
}: Props) {
  const [items, setItems] = useState<TestimonialItem[]>(initialItems);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create form state
  const [clientName, setClientName] = useState('');
  const [clientRole, setClientRole] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [location, setLocation] = useState('');
  const [quote, setQuote] = useState('');
  const [rating, setRating] = useState(5);
  const [projectSlug, setProjectSlug] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<TestimonialItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editQuote, setEditQuote] = useState('');
  const [editRating, setEditRating] = useState(5);
  const [editProjectSlug, setEditProjectSlug] = useState('');
  const [editSort, setEditSort] = useState('0');
  const [editPublished, setEditPublished] = useState(true);
  const [editFeatured, setEditFeatured] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projectOptions) {
      map.set(p.slug, p.title);
    }
    return map;
  }, [projectOptions]);

  const counts = useMemo(
    () => ({
      total: items.length,
      published: items.filter((i) => i.is_published).length,
      featured: items.filter((i) => i.is_featured).length,
    }),
    [items]
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const parsedSort = Number.parseInt(sortOrder, 10);
    const res = await createTestimonialAction({
      clientName: clientName.trim(),
      clientRole: clientRole.trim(),
      companyName: companyName.trim(),
      location: location.trim(),
      quote: quote.trim(),
      rating,
      projectSlug: projectSlug || '',
      sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
      isPublished,
      isFeatured,
    });
    setSaving(false);

    if (!res.ok || !res.data) {
      toast.error(res.error ?? 'Could not add testimonial.');
      return;
    }

    setItems((prev) => [res.data!, ...prev]);
    setClientName('');
    setClientRole('');
    setCompanyName('');
    setLocation('');
    setQuote('');
    setRating(5);
    setProjectSlug('');
    setSortOrder('0');
    setIsFeatured(false);
    setIsPublished(true);
    toast.success('Testimonial added.');
  }

  async function handleToggle(
    item: TestimonialItem,
    field: 'is_published' | 'is_featured'
  ) {
    setBusyId(item.id);
    const nextValue = !item[field];
    const res = await toggleTestimonialFieldAction({
      id: item.id,
      field,
      value: nextValue,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update testimonial.');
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
          ? 'Marked as featured.'
          : 'Removed featured flag.'
    );
  }

  function openEdit(item: TestimonialItem) {
    setEditing(item);
    setEditName(item.client_name);
    setEditRole(item.client_role ?? '');
    setEditCompany(item.company_name ?? '');
    setEditLocation(item.location ?? '');
    setEditQuote(item.quote);
    setEditRating(item.rating || 5);
    setEditProjectSlug(item.project_slug ?? '');
    setEditSort(String(item.sort_order));
    setEditPublished(item.is_published);
    setEditFeatured(item.is_featured);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    const parsedSort = Number.parseInt(editSort, 10);
    const res = await updateTestimonialAction({
      id: editing.id,
      clientName: editName.trim(),
      clientRole: editRole.trim(),
      companyName: editCompany.trim(),
      location: editLocation.trim(),
      quote: editQuote.trim(),
      rating: editRating,
      projectSlug: editProjectSlug || '',
      sortOrder: Number.isFinite(parsedSort) ? parsedSort : 0,
      isPublished: editPublished,
      isFeatured: editFeatured,
    });
    setSavingEdit(false);

    if (!res.ok || !res.data) {
      toast.error(res.error ?? 'Could not save changes.');
      return;
    }

    setItems((prev) => prev.map((r) => (r.id === res.data!.id ? res.data! : r)));
    setEditing(null);
    toast.success('Testimonial updated.');
  }

  async function handleDelete(item: TestimonialItem) {
    if (!window.confirm(`Delete testimonial from "${item.client_name}" permanently?`)) {
      return;
    }
    setBusyId(item.id);
    const res = await deleteTestimonialAction({ id: item.id });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete testimonial.');
      return;
    }

    setItems((prev) => prev.filter((r) => r.id !== item.id));
    toast.success('Testimonial deleted.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="size-4 shrink-0 text-[#0f2342]" />
          <span>
            <strong>CEO-Only Module:</strong> Only the CEO can create, edit, publish, or delete client testimonials shown on the public website.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700">
          <Lock className="size-3 text-amber-600" />
          CEO Protected
        </span>
      </div>

      {setupRequired ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="flex items-center gap-2 font-bold">
            <AlertTriangle className="size-4 shrink-0" />
            Database table `public.testimonials` is not created yet
          </p>
          <p className="mt-1 text-amber-900">
            Paste the clipboard bundle from the script so we can generate the exact CEO-locked Supabase SQL migration for your schema.
            {setupError ? ` (${setupError})` : ''}
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-[#0f2342] p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Total Testimonials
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
            Featured
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#9A7210]">
            {counts.featured}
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
            Add Client Testimonial
          </h2>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Preview Main Site
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Client Name *
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Eng. Adewale O."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Role / Title (optional)
            </label>
            <input
              type="text"
              value={clientRole}
              onChange={(e) => setClientRole(e.target.value)}
              placeholder="e.g. Property Owner"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Company / Organization (optional)
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Location (optional)
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Lekki, Lagos"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Linked Project (optional)
            </label>
            <select
              value={projectSlug}
              onChange={(e) => setProjectSlug(e.target.value)}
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Rating</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Star{n === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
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
              Testimonial Quote *
            </label>
            <textarea
              required
              rows={3}
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="Write the client's feedback verbatim..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
        </div>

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
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
              />
              Feature first
            </label>
          </div>
          <button
            type="submit"
            disabled={saving || setupRequired}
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
                Save Testimonial
              </>
            )}
          </button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center text-xs text-slate-500">
          No testimonials added yet. The Testimonials section on the homepage stays hidden until you publish at least one real client review.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const busy = busyId === item.id;
            const subtitle = [item.client_role, item.company_name, item.location]
              .filter((p): p is string => Boolean(p && p.trim()))
              .join(' · ');
            const projTitle = item.project_slug
              ? projectMap.get(item.project_slug) ?? item.project_slug
              : null;

            return (
              <div
                key={item.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`size-3.5 ${
                          idx < item.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    {!item.is_published ? (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Hidden
                      </span>
                    ) : null}
                    {item.is_featured ? (
                      <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-[#0f2342]">
                        Featured
                      </span>
                    ) : null}
                  </div>
                </div>

                <p className="mt-3 flex-1 text-xs leading-relaxed text-slate-700">
                  <Quote className="mr-1 inline size-3 text-slate-400" />
                  {item.quote}
                </p>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-sm font-bold text-slate-900">{item.client_name}</p>
                  {subtitle ? <p className="text-[11px] text-slate-500">{subtitle}</p> : null}
                  {projTitle ? (
                    <p className="mt-0.5 text-[11px] font-semibold text-[#9A7210]">
                      Project: {projTitle}
                    </p>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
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
            );
          })}
        </div>
      )}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Edit Testimonial</h3>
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
                <label className="mb-1 block font-semibold text-slate-700">Client Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Role</label>
                  <input
                    type="text"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Company</label>
                  <input
                    type="text"
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Location</label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Rating</label>
                  <select
                    value={editRating}
                    onChange={(e) => setEditRating(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n === 1 ? '' : 's'}
                      </option>
                    ))}
                  </select>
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
                <label className="mb-1 block font-semibold text-slate-700">Project Link</label>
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
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Quote</label>
                <textarea
                  required
                  rows={3}
                  value={editQuote}
                  onChange={(e) => setEditQuote(e.target.value)}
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