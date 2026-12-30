'use client';
import { getNigeriaTodayIso, formatNigeriaDateTime } from '@/lib/datetime';

import {
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  CloudSun,
  HardHat,
  ImagePlus,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import {
  attachSitePhotoAction,
  createSitePhotoUploadUrlAction,
  deleteDraftReportAction,
  deleteSitePhotoAction,
  saveFieldReportAction,
  submitFieldReportAction,
} from '@/features/field-ops/actions';
import {
  ALLOWED_SITE_PHOTO_TYPES,
  MAX_SITE_PHOTO_BYTES,
} from '@/lib/validations/field-ops';
import {
  FIELD_REPORT_STATUS_LABELS,
  WEATHER_OPTIONS,
  type FieldReportStatus,
  type SiteFieldReportView,
} from '@/types/field-ops';
import type { UserRole } from '@/types/roles';
import { cn } from '@/lib/utils';

const noopSubscribe = () => () => {};

function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

type FilterKey = 'all' | 'draft' | 'submitted' | 'returned' | 'approved';

function statusBadgeClass(status: FieldReportStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'submitted_to_admin':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'admin_approved':
    case 'ceo_approved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'admin_rejected':
    case 'ceo_rejected':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

function matchesFilter(status: FieldReportStatus, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'draft') return status === 'draft';
  if (filter === 'submitted') return status === 'submitted_to_admin';
  if (filter === 'returned') {
    return status === 'admin_rejected' || status === 'ceo_rejected';
  }
  return status === 'admin_approved' || status === 'ceo_approved';
}

export function FieldReportsWorkbench({
  role,
  reports,
  defaultOpenNew = false,
  setupRequired = false,
}: {
  role: UserRole;
  reports: SiteFieldReportView[];
  defaultOpenNew?: boolean;
  setupRequired?: boolean;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const isSupervisor = role === 'SITE_SUPERVISOR';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [editorOpen, setEditorOpen] = useState(isSupervisor && defaultOpenNew);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reportDate, setReportDate] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [workCompleted, setWorkCompleted] = useState('');
  const [workforceCount, setWorkforceCount] = useState('0');
  const [weatherCondition, setWeatherCondition] = useState('');
  const [materialsUsed, setMaterialsUsed] = useState('');
  const [issuesOrBlockers, setIssuesOrBlockers] = useState('');
  const [safetyIncident, setSafetyIncident] = useState(false);
  const [safetyNotes, setSafetyNotes] = useState('');
  const [savingIntent, setSavingIntent] = useState<'draft' | 'submit' | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [uploadingReportId, setUploadingReportId] = useState<string | null>(null);
  const [targetPhotoReportId, setTargetPhotoReportId] = useState<string | null>(null);

  function resetEditor() {
    setEditingId(null);
    setReportDate(getNigeriaTodayIso());
    setSiteLocation('');
    setWorkCompleted('');
    setWorkforceCount('0');
    setWeatherCondition('');
    setMaterialsUsed('');
    setIssuesOrBlockers('');
    setSafetyIncident(false);
    setSafetyNotes('');
  }

  function openNewReport() {
    resetEditor();
    setEditorOpen(true);
  }

  function openEditReport(report: SiteFieldReportView) {
    setEditingId(report.id);
    setReportDate(report.report_date);
    setSiteLocation(report.site_location);
    setWorkCompleted(report.work_completed);
    setWorkforceCount(String(report.workforce_count));
    setWeatherCondition(report.weather_condition ?? '');
    setMaterialsUsed(report.materials_used ?? '');
    setIssuesOrBlockers(report.issues_or_blockers ?? '');
    setSafetyIncident(report.safety_incident);
    setSafetyNotes(report.safety_notes ?? '');
    setEditorOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveWithIntent(intent: 'draft' | 'submit') {
    const effectiveDate = reportDate || todayIso;
    if (!effectiveDate) {
      toast.error('Please pick a report date.');
      return;
    }

    const parsedWorkers = Number.parseInt(workforceCount || '0', 10);
    if (Number.isNaN(parsedWorkers) || parsedWorkers < 0) {
      toast.error('Enter a valid non-negative workforce count.');
      return;
    }

    setSavingIntent(intent);
    const result = await saveFieldReportAction({
      reportId: editingId ?? undefined,
      reportDate: effectiveDate,
      siteLocation,
      workCompleted,
      workforceCount: parsedWorkers,
      weatherCondition,
      materialsUsed,
      issuesOrBlockers,
      safetyIncident,
      safetyNotes,
      intent,
    });
    setSavingIntent(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not save report.');
      return;
    }

    toast.success(
      intent === 'submit'
        ? 'Report submitted for Admin review.'
        : editingId
          ? 'Draft report updated.'
          : 'Draft saved. You can attach site photos now.'
    );
    setEditorOpen(false);
    resetEditor();
    router.refresh();
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveWithIntent('draft');
  }

  async function handleQuickSubmit(reportId: string) {
    setBusyReportId(reportId);
    const result = await submitFieldReportAction({ reportId });
    setBusyReportId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not submit report.');
      return;
    }
    toast.success('Report submitted to Admin.');
    router.refresh();
  }

  async function handleDeleteDraft(reportId: string) {
    setBusyReportId(reportId);
    const result = await deleteDraftReportAction({ reportId });
    setBusyReportId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not delete draft.');
      return;
    }
    toast.success('Draft deleted.');
    router.refresh();
  }

  function triggerPhotoPicker(reportId: string) {
    setTargetPhotoReportId(reportId);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const reportId = targetPhotoReportId;
    if (!file || !reportId) return;

    if (
      !ALLOWED_SITE_PHOTO_TYPES.includes(
        file.type as (typeof ALLOWED_SITE_PHOTO_TYPES)[number]
      )
    ) {
      toast.error('Please upload a JPEG, PNG, or WebP photo.');
      return;
    }

    if (file.size > MAX_SITE_PHOTO_BYTES) {
      toast.error('Photo must be 5 MB or smaller.');
      return;
    }

    setUploadingReportId(reportId);

    const prep = await createSitePhotoUploadUrlAction({
      reportId,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    if (!prep.ok || !prep.data) {
      setUploadingReportId(null);
      toast.error(prep.error ?? 'Could not prepare upload.');
      return;
    }

    try {
      const uploadResponse = await fetch(prep.data.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });

      if (!uploadResponse.ok) {
        setUploadingReportId(null);
        toast.error(`Photo upload failed (HTTP ${uploadResponse.status}).`);
        return;
      }
    } catch {
      setUploadingReportId(null);
      toast.error('Network error while uploading photo.');
      return;
    }

    const attached = await attachSitePhotoAction({
      reportId,
      storagePath: prep.data.path,
      originalFilename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    setUploadingReportId(null);
    if (!attached.ok) {
      toast.error(attached.error ?? 'Upload saved, but linking photo failed.');
      return;
    }

    toast.success('Site photo attached.');
    router.refresh();
  }

  async function handleDeletePhoto(photoId: string) {
    setBusyReportId(photoId);
    const result = await deleteSitePhotoAction({ photoId });
    setBusyReportId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not delete photo.');
      return;
    }
    toast.success('Photo removed.');
    router.refresh();
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 05 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/20261229000003_phase05_site_supervisor.sql
          </code>{' '}
          in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  const filtered = reports.filter((row) => matchesFilter(row.status, filter));

  return (
    <div className="space-y-6">
      {/* Hidden mobile-camera-friendly file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        onChange={handlePhotoSelected}
      />

      {!isSupervisor ? (
        <div className="rounded-lg border border-border bg-white px-4 py-3 text-xs text-muted-foreground">
          Read-only preview of real Site Supervisor submissions. The full Admin
          review and CEO final-approval decision controls arrive in{' '}
          <span className="font-semibold text-brand-navy">Phase 08</span>.
        </div>
      ) : null}

      {/* Actions & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'All'],
              ['draft', 'Draft'],
              ['submitted', 'Submitted'],
              ['returned', 'Returned'],
              ['approved', 'Approved'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                'inline-flex h-9 items-center rounded-md border px-3 text-xs font-semibold transition-colors',
                filter === key
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {isSupervisor ? (
          <button
            type="button"
            onClick={() => (editorOpen ? setEditorOpen(false) : openNewReport())}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
          >
            {editorOpen ? (
              <>
                <X className="size-4" aria-hidden="true" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                New Site Report
              </>
            )}
          </button>
        ) : null}
      </div>

      {/* Create / Edit Report Form (Site Supervisor only) */}
      {isSupervisor && editorOpen ? (
        <Card className="border-brand-navy/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {editingId ? 'Edit Field Report' : 'New Daily Site Report'}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Save as Draft to attach site photos before submitting, or submit
              directly for Admin review.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="report-date"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Report Date
                  </label>
                  <input
                    id="report-date"
                    type="date"
                    required
                    value={reportDate || todayIso}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="report-location"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Site Name / Location
                  </label>
                  <input
                    id="report-location"
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={siteLocation}
                    onChange={(e) => setSiteLocation(e.target.value)}
                    placeholder="e.g. Plot 14 Site, Lekki Phase 1"
                    className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="report-workers"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Workers on Site
                  </label>
                  <input
                    id="report-workers"
                    type="number"
                    min={0}
                    max={5000}
                    value={workforceCount}
                    onChange={(e) => setWorkforceCount(e.target.value)}
                    className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="report-weather"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Weather Condition (optional)
                  </label>
                  <select
                    id="report-weather"
                    value={weatherCondition}
                    onChange={(e) => setWeatherCondition(e.target.value)}
                    className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">Select weather</option>
                    {WEATHER_OPTIONS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-work"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Work Completed Today
                </label>
                <textarea
                  id="report-work"
                  required
                  minLength={10}
                  maxLength={4000}
                  rows={4}
                  value={workCompleted}
                  onChange={(e) => setWorkCompleted(e.target.value)}
                  placeholder="Detail concrete pours, blockwork, trenching, inspections, or tasks completed today..."
                  className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="report-materials"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Materials Used (optional)
                  </label>
                  <textarea
                    id="report-materials"
                    rows={2}
                    maxLength={2000}
                    value={materialsUsed}
                    onChange={(e) => setMaterialsUsed(e.target.value)}
                    placeholder="e.g. 25 bags cement, 100 blocks..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="report-issues"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Issues / Blockers (optional)
                  </label>
                  <textarea
                    id="report-issues"
                    rows={2}
                    maxLength={2000}
                    value={issuesOrBlockers}
                    onChange={(e) => setIssuesOrBlockers(e.target.value)}
                    placeholder="Material delays, weather stops, equipment faults..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-border bg-secondary/40 p-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-brand-navy">
                  <input
                    type="checkbox"
                    checked={safetyIncident}
                    onChange={(e) => setSafetyIncident(e.target.checked)}
                    className="size-4 accent-brand-navy"
                  />
                  Report a safety incident or near-miss
                </label>
                {safetyIncident ? (
                  <textarea
                    rows={2}
                    required
                    maxLength={1500}
                    value={safetyNotes}
                    onChange={(e) => setSafetyNotes(e.target.value)}
                    placeholder="Describe what happened, injuries (if any), and immediate action taken."
                    className="w-full rounded-md border border-red-300 bg-white p-3 text-sm text-brand-navy"
                  />
                ) : null}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button
                  type="submit"
                  disabled={savingIntent !== null}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-brand-navy bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                >
                  {savingIntent === 'draft' ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={savingIntent !== null}
                  onClick={() => void saveWithIntent('submit')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                >
                  {savingIntent === 'submit' ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                  Submit to Admin
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Report List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<HardHat className="size-5" aria-hidden="true" />}
          title="No field reports match this view"
          description={
            isSupervisor
              ? 'Create your first daily site report to document progress and attach photos.'
              : 'Submitted Site Supervisor reports will appear here automatically.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((report) => {
            const canEdit =
              isSupervisor &&
              (report.status === 'draft' || report.status === 'admin_rejected');
            const canDeleteDraft = isSupervisor && report.status === 'draft';

            return (
              <Card key={report.id} className="border-border">
                <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="flex items-center gap-1.5 text-base">
                        <MapPin
                          className="size-4 text-brand-gold"
                          aria-hidden="true"
                        />
                        {report.site_location}
                      </CardTitle>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[11px] font-semibold',
                          statusBadgeClass(report.status)
                        )}
                      >
                        {FIELD_REPORT_STATUS_LABELS[report.status]}
                      </Badge>
                      {report.safety_incident ? (
                        <Badge
                          variant="outline"
                          className="border-red-300 bg-red-50 text-[11px] font-semibold text-red-700"
                        >
                          Safety Incident
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {report.report_date} &middot; {report.supervisorName}
                      {report.submitted_at
                        ? ` · Submitted ${formatNigeriaDateTime(
                            report.submitted_at
                          )}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-1 font-medium text-brand-navy">
                      <Users className="size-3.5" aria-hidden="true" />
                      {report.workforce_count} workers
                    </span>
                    {report.weather_condition ? (
                      <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-1">
                        <CloudSun className="size-3.5" aria-hidden="true" />
                        {report.weather_condition}
                      </span>
                    ) : null}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Work Completed
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed text-brand-charcoal">
                      {report.work_completed}
                    </p>
                  </div>

                  {report.materials_used || report.issues_or_blockers ? (
                    <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                      {report.materials_used ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Materials Used
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-brand-charcoal">
                            {report.materials_used}
                          </p>
                        </div>
                      ) : null}
                      {report.issues_or_blockers ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Issues / Blockers
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-brand-charcoal">
                            {report.issues_or_blockers}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {report.safety_incident && report.safety_notes ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <span className="font-semibold">Safety Notes: </span>
                      {report.safety_notes}
                    </div>
                  ) : null}

                  {/* Site Photos Gallery */}
                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <Camera className="size-3.5" aria-hidden="true" />
                        Site Photos ({report.photos.length})
                      </p>
                      {canEdit ? (
                        <button
                          type="button"
                          disabled={uploadingReportId === report.id}
                          onClick={() => triggerPhotoPicker(report.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                        >
                          {uploadingReportId === report.id ? (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <ImagePlus className="size-3.5" aria-hidden="true" />
                          )}
                          {uploadingReportId === report.id
                            ? 'Uploading...'
                            : 'Add Photo'}
                        </button>
                      ) : null}
                    </div>

                    {report.photos.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {report.photos.map((photo) => (
                          <div
                            key={photo.id}
                            className="group relative overflow-hidden rounded-md border border-border bg-secondary"
                          >
                            {photo.signedUrl ? (
                              <a
                                href={photo.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block aspect-square"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photo.signedUrl}
                                  alt={photo.original_filename}
                                  className="size-full object-cover"
                                />
                              </a>
                            ) : (
                              <div className="flex aspect-square items-center justify-center p-2 text-center text-[11px] text-muted-foreground">
                                Preview unavailable
                              </div>
                            )}
                            {canEdit ? (
                              <button
                                type="button"
                                aria-label={`Remove ${photo.original_filename}`}
                                disabled={busyReportId === photo.id}
                                onClick={() => void handleDeletePhoto(photo.id)}
                                className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-red-700"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No photos attached.
                      </p>
                    )}
                  </div>

                  {/* Supervisor Actions */}
                  {canEdit ? (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                      {canDeleteDraft ? (
                        <button
                          type="button"
                          disabled={busyReportId === report.id}
                          onClick={() => void handleDeleteDraft(report.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete Draft
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openEditReport(report)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyReportId === report.id}
                        onClick={() => void handleQuickSubmit(report.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3.5 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                      >
                        {busyReportId === report.id ? (
                          <Loader2
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Send className="size-3.5" aria-hidden="true" />
                        )}
                        Submit to Admin
                      </button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}