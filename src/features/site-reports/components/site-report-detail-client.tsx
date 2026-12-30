'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  approveSiteReportAction,
  deleteSiteReportAction,
  returnSiteReportAction,
  submitSiteReportAction,
  toggleReportRequireEvidenceAction,
  updateSiteReportAction,
  verifySiteReportAction,
} from '@/features/site-reports/actions';
import { SiteReportEvidenceSection } from '@/features/site-reports/components/site-report-evidence-section';
import { formatNigeriaDate, formatNigeriaDateTime } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import {
  ASSIGNMENT_STATUS_LABELS,
  type AssignmentStatus,
} from '@/types/assignments';
import type { UserRole } from '@/types/roles';
import {
  SITE_REPORT_SHIFTS,
  SITE_REPORT_STATUS_LABELS,
  type SiteReportEvidenceView,
  type SiteReportHistoryView,
  type SiteReportRow,
  type SiteReportShift,
  type SiteReportStatus,
} from '@/types/site-reports';
import type { DepartmentRow } from '@/types/staff';

interface AssignmentOption {
  id: string;
  title: string;
  site_location: string;
  status?: AssignmentStatus;
  target_date?: string;
}

function statusBadgeClass(status: SiteReportStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'submitted_for_review':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'admin_verified':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'approved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'returned':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

function roleLabel(role: UserRole | null): string {
  if (role === 'CEO') return 'CEO';
  if (role === 'ADMIN') return 'Admin';
  if (role === 'SITE_SUPERVISOR') return 'Site Supervisor';
  return 'System';
}

export function SiteReportDetailClient({
  viewerId,
  viewerRole,
  report,
  evidence,
  history,
  supervisorName,
  verifierName,
  approverName,
  reviewerName,
  departmentName,
  linkedAssignment,
  linkedProject = null,
  departments,
  assignments,
  projects = [],
}: {
  viewerId: string;
  viewerRole: UserRole;
  report: SiteReportRow;
  evidence: SiteReportEvidenceView[];
  history: SiteReportHistoryView[];
  supervisorName: string;
  verifierName: string | null;
  approverName: string | null;
  reviewerName: string | null;
  departmentName: string | null;
  linkedAssignment: AssignmentOption | null;
  linkedProject?: {
    id: string;
    project_code: string;
    name: string;
    site_location?: string;
    status?: string;
  } | null;
  departments: DepartmentRow[];
  assignments: AssignmentOption[];
  projects?: {
    id: string;
    project_code: string;
    name: string;
    site_location?: string;
    status?: string;
  }[];
}) {
  const router = useRouter();
  const isSupervisor = viewerRole === 'SITE_SUPERVISOR';
  const isAdmin = viewerRole === 'ADMIN';
  const isCeo = viewerRole === 'CEO';
  const isOwner = report.submitted_by === viewerId;

  const isEditableStatus =
    report.status === 'draft' || report.status === 'returned';
  const canEdit = isSupervisor && isOwner && isEditableStatus;
  const canDeleteDraft = isSupervisor && isOwner && report.status === 'draft';
  const missingRequiredProof = report.require_evidence && evidence.length === 0;

  const [title, setTitle] = useState(report.title);
  const [siteLocation, setSiteLocation] = useState(report.site_location);
  const [reportDate, setReportDate] = useState(report.report_date);
  const [shiftLabel, setShiftLabel] = useState<SiteReportShift>(report.shift_label);
  const [weatherCondition, setWeatherCondition] = useState(
    report.weather_condition ?? ''
  );
  const [headcount, setHeadcount] = useState(String(report.headcount));
  const [assignmentId, setAssignmentId] = useState(report.assignment_id ?? '');
  const [projectId, setProjectId] = useState(report.project_id ?? '');
  const [departmentId, setDepartmentId] = useState(report.department_id ?? '');
  const [workCompletedSummary, setWorkCompletedSummary] = useState(
    report.work_completed_summary
  );
  const [materialsUsed, setMaterialsUsed] = useState(report.materials_used ?? '');
  const [equipmentNotes, setEquipmentNotes] = useState(report.equipment_notes ?? '');
  const [safetyIncidents, setSafetyIncidents] = useState(
    report.safety_incidents ?? ''
  );
  const [blockersOrRisks, setBlockersOrRisks] = useState(
    report.blockers_or_risks ?? ''
  );
  const [nextDayPlan, setNextDayPlan] = useState(report.next_day_plan ?? '');

  const [actionNote, setActionNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function saveChanges(): Promise<boolean> {
    const parsedHeadcount = Number(headcount || '0');
    if (
      !Number.isInteger(parsedHeadcount) ||
      parsedHeadcount < 0 ||
      parsedHeadcount > 5000
    ) {
      toast.error('Enter a valid whole-number headcount (0–5000).');
      return false;
    }

    const res = await updateSiteReportAction({
      reportId: report.id,
      title,
      siteLocation,
      reportDate,
      shiftLabel,
      weatherCondition,
      headcount: parsedHeadcount,
      assignmentId,
      projectId,
      departmentId,
      workCompletedSummary,
      materialsUsed,
      equipmentNotes,
      safetyIncidents,
      blockersOrRisks,
      nextDayPlan,
    });

    if (!res.ok) {
      toast.error(res.error ?? 'Could not save report changes.');
      return false;
    }
    return true;
  }

  async function handleSaveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('save');
    const saved = await saveChanges();
    setBusy(null);
    if (saved) {
      toast.success('Report changes saved.');
      router.refresh();
    }
  }

  async function handleSubmitToAdmin() {
    if (missingRequiredProof) {
      toast.error('Attach at least one photo or video proof before submitting.');
      return;
    }
    setBusy('submit');
    const saved = await saveChanges();
    if (!saved) {
      setBusy(null);
      return;
    }
    const res = await submitSiteReportAction({ reportId: report.id });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not submit report.');
      return;
    }
    toast.success('Report submitted to Admin for verification.');
    router.refresh();
  }

  async function handleAdminVerify() {
    setBusy('verify');
    const res = await verifySiteReportAction({
      reportId: report.id,
      verifyNote: actionNote,
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Verification failed.');
      return;
    }
    toast.success('Verified and sent to CEO for final approval.');
    setActionNote('');
    router.refresh();
  }

  async function handleReturn() {
    if (actionNote.trim().length < 3) {
      toast.error('Enter a note explaining what needs to be corrected.');
      return;
    }
    setBusy('return');
    const res = await returnSiteReportAction({
      reportId: report.id,
      reviewNote: actionNote,
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not return report.');
      return;
    }
    toast.success('Report returned to Site Supervisor for correction.');
    setActionNote('');
    router.refresh();
  }

  async function handleCeoApprove() {
    setBusy('approve');
    const res = await approveSiteReportAction({
      reportId: report.id,
      approvalNote: actionNote,
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Final approval failed.');
      return;
    }
    toast.success('Site report approved and closed.');
    setActionNote('');
    router.refresh();
  }

  async function handleToggleRequireEvidence() {
    setBusy('toggle-proof');
    const res = await toggleReportRequireEvidenceAction({
      reportId: report.id,
      requireEvidence: !report.require_evidence,
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not update proof requirement.');
      return;
    }
    toast.success(
      !report.require_evidence
        ? 'Photo/video proof is now required.'
        : 'Photo/video proof is now optional.'
    );
    router.refresh();
  }

  async function handleDeleteReport() {
    const promptText = isCeo
      ? 'Permanently delete this site report, all attached proof, and its history?'
      : 'Permanently delete this draft report and any attached proof?';
    if (!window.confirm(promptText)) return;

    setBusy('delete');
    const res = await deleteSiteReportAction({ reportId: report.id });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete report.');
      return;
    }
    toast.success('Site report deleted.');
    router.push('/portal/field-reports');
  }

  const step1Done =
    report.status === 'submitted_for_review' ||
    report.status === 'admin_verified' ||
    report.status === 'approved';
  const step2Done =
    report.status === 'admin_verified' || report.status === 'approved';
  const step3Done = report.status === 'approved';

  return (
    <div className="space-y-6">
      <Link
        href="/portal/field-reports"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-brand-navy"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to Field Reports
      </Link>

      {/* Header Card */}
      <Card className="border-border">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-navy">
                  {report.report_code}
                </span>
                <h1 className="font-heading text-2xl font-extrabold tracking-tight text-brand-navy">
                  {report.title}
                </h1>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-semibold',
                    statusBadgeClass(report.status)
                  )}
                >
                  {SITE_REPORT_STATUS_LABELS[report.status]}
                </Badge>
                {report.require_evidence ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      'inline-flex items-center gap-1 text-[11px] font-semibold',
                      evidence.length > 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-300 bg-amber-50 text-amber-800'
                    )}
                  >
                    <Camera className="size-3" aria-hidden="true" />
                    {evidence.length > 0 ? 'Proof Attached' : 'Proof Required'}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                  {report.site_location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" aria-hidden="true" />
                  {formatNigeriaDate(report.report_date)} · {report.shift_label}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5" aria-hidden="true" />
                  {report.headcount} worker{report.headcount === 1 ? '' : 's'}
                </span>
                <span>
                  By: <strong className="text-brand-navy">{supervisorName}</strong>
                </span>
                {departmentName ? <span>{departmentName}</span> : null}
                {linkedAssignment ? (
                  <Link
                    href={`/portal/assignments/${linkedAssignment.id}`}
                    className="inline-flex flex-wrap items-center gap-1.5 rounded border border-brand-navy/20 bg-secondary/60 px-2 py-0.5 text-[11px] font-semibold text-brand-navy hover:bg-secondary"
                  >
                    <span className="font-mono text-[10px] text-muted-foreground">
                      ASN-{linkedAssignment.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span>{linkedAssignment.title}</span>
                    {linkedAssignment.status ? (
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-brand-charcoal">
                        {ASSIGNMENT_STATUS_LABELS[linkedAssignment.status]}
                      </span>
                    ) : null}
                  </Link>
                ) : null}
                {linkedProject ? (
                  <Link
                    href={`/portal/projects/${linkedProject.id}`}
                    className="inline-flex flex-wrap items-center gap-1.5 rounded border border-brand-navy/20 bg-secondary/60 px-2 py-0.5 text-[11px] font-semibold text-brand-navy hover:bg-secondary"
                  >
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {linkedProject.project_code}
                    </span>
                    <span>{linkedProject.name}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          </div>

          {/* Mandatory 3-Stage Approval Stepper */}
          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
            <div
              className={cn(
                'rounded-md border p-3 text-xs',
                step1Done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-border bg-secondary/40 text-brand-charcoal'
              )}
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <Send className="size-3.5" aria-hidden="true" />
                1. Site Supervisor Submitted
              </p>
              <p className="mt-1 text-[11px] opacity-80">
                {report.submitted_at
                  ? `${supervisorName} · ${formatNigeriaDateTime(report.submitted_at)}`
                  : 'Pending submission'}
              </p>
            </div>

            <div
              className={cn(
                'rounded-md border p-3 text-xs',
                step2Done
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
                  : report.status === 'submitted_for_review'
                    ? 'border-brand-gold/60 bg-brand-gold-soft/60 text-brand-navy'
                    : 'border-border bg-secondary/40 text-muted-foreground'
              )}
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                2. Admin Verified
              </p>
              <p className="mt-1 text-[11px] opacity-80">
                {report.verified_at && verifierName
                  ? `${verifierName} · ${formatNigeriaDateTime(report.verified_at)}`
                  : report.status === 'submitted_for_review'
                    ? 'Awaiting Admin review'
                    : 'Not yet reached'}
              </p>
            </div>

            <div
              className={cn(
                'rounded-md border p-3 text-xs',
                step3Done
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : report.status === 'admin_verified'
                    ? 'border-brand-gold/60 bg-brand-gold-soft/60 text-brand-navy'
                    : 'border-border bg-secondary/40 text-muted-foreground'
              )}
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                3. CEO Final Approved
              </p>
              <p className="mt-1 text-[11px] opacity-80">
                {report.approved_at && approverName
                  ? `${approverName} · ${formatNigeriaDateTime(report.approved_at)}`
                  : report.status === 'admin_verified'
                    ? 'Awaiting CEO approval'
                    : 'Locked until Admin verifies'}
              </p>
            </div>
          </div>

          {report.status === 'returned' && report.review_note ? (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Returned for Correction
                  {reviewerName ? ` by ${reviewerName}` : ''}
                  {report.reviewed_at
                    ? ` · ${formatNigeriaDateTime(report.reviewed_at)}`
                    : ''}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap">{report.review_note}</p>
              </div>
            </div>
          ) : null}

          {report.verify_note && step2Done ? (
            <div className="rounded-md border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
              <span className="font-semibold">
                Admin Verification Note{verifierName ? ` (${verifierName})` : ''}:{' '}
              </span>
              {report.verify_note}
            </div>
          ) : null}

          {report.approval_note && step3Done ? (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <span className="font-semibold">
                CEO Approval Note{approverName ? ` (${approverName})` : ''}:{' '}
              </span>
              {report.approval_note}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Report Body + Photo/Video Proof */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>Site Progress Details</span>
                {!canEdit ? (
                  <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                    <Lock className="size-3" aria-hidden="true" />
                    Read-only
                  </span>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <form onSubmit={handleSaveForm} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="edit-title"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Report Title
                      </label>
                      <input
                        id="edit-title"
                        type="text"
                        required
                        minLength={3}
                        maxLength={160}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-location"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Site Location
                      </label>
                      <input
                        id="edit-location"
                        type="text"
                        required
                        minLength={2}
                        maxLength={160}
                        value={siteLocation}
                        onChange={(e) => setSiteLocation(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-date"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Report Date (WAT)
                      </label>
                      <input
                        id="edit-date"
                        type="date"
                        required
                        value={reportDate}
                        onChange={(e) => setReportDate(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-shift"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Shift
                      </label>
                      <select
                        id="edit-shift"
                        value={shiftLabel}
                        onChange={(e) =>
                          setShiftLabel(e.target.value as SiteReportShift)
                        }
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      >
                        {SITE_REPORT_SHIFTS.map((shift) => (
                          <option key={shift} value={shift}>
                            {shift}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-headcount"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Workers On Site
                      </label>
                      <input
                        id="edit-headcount"
                        type="number"
                        min={0}
                        max={5000}
                        step={1}
                        value={headcount}
                        onChange={(e) => setHeadcount(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-weather"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Weather
                      </label>
                      <input
                        id="edit-weather"
                        type="text"
                        maxLength={80}
                        value={weatherCondition}
                        onChange={(e) => setWeatherCondition(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-assignment"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Linked Assignment
                      </label>
                      <select
                        id="edit-assignment"
                        value={assignmentId}
                        onChange={(e) => setAssignmentId(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      >
                        <option value="">None</option>
                        {assignments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {`ASN-${a.id.slice(0, 8).toUpperCase()} - ${a.title}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="edit-project"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Linked Project
                      </label>
                      <select
                        id="edit-project"
                        value={projectId}
                        onChange={(e) => setProjectId(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      >
                        <option value="">None</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {`${p.project_code} - ${p.name}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="edit-dept"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Department
                      </label>
                      <select
                        id="edit-dept"
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      >
                        <option value="">Unassigned</option>
                        {departments
                          .filter((d) => d.is_active !== false)
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-summary"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Work Completed Summary *
                    </label>
                    <textarea
                      id="edit-summary"
                      required
                      minLength={5}
                      maxLength={4000}
                      rows={4}
                      value={workCompletedSummary}
                      onChange={(e) => setWorkCompletedSummary(e.target.value)}
                      className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-materials"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Materials Used
                      </label>
                      <textarea
                        id="edit-materials"
                        rows={2}
                        maxLength={2500}
                        value={materialsUsed}
                        onChange={(e) => setMaterialsUsed(e.target.value)}
                        className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-equipment"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Equipment Notes
                      </label>
                      <textarea
                        id="edit-equipment"
                        rows={2}
                        maxLength={2000}
                        value={equipmentNotes}
                        onChange={(e) => setEquipmentNotes(e.target.value)}
                        className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-safety"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Safety / Incidents
                      </label>
                      <textarea
                        id="edit-safety"
                        rows={2}
                        maxLength={2000}
                        value={safetyIncidents}
                        onChange={(e) => setSafetyIncidents(e.target.value)}
                        className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-blockers"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Blockers / Risks
                      </label>
                      <textarea
                        id="edit-blockers"
                        rows={2}
                        maxLength={2000}
                        value={blockersOrRisks}
                        onChange={(e) => setBlockersOrRisks(e.target.value)}
                        className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-next"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Next Day Plan
                    </label>
                    <textarea
                      id="edit-next"
                      rows={2}
                      maxLength={2000}
                      value={nextDayPlan}
                      onChange={(e) => setNextDayPlan(e.target.value)}
                      className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-navy bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                    >
                      {busy === 'save' ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="size-3.5" aria-hidden="true" />
                      )}
                      Save Draft Changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Work Completed Summary
                    </p>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-brand-charcoal">
                      {report.work_completed_summary}
                    </p>
                  </div>

                  {report.weather_condition ? (
                    <div className="border-t border-border pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Weather
                      </p>
                      <p className="mt-1 text-brand-charcoal">
                        {report.weather_condition}
                      </p>
                    </div>
                  ) : null}

                  <div className="grid gap-4 border-t border-border pt-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Materials Used
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                        {report.materials_used || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Equipment Notes
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                        {report.equipment_notes || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Safety / Incidents
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                        {report.safety_incidents || 'None reported'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Blockers / Risks
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                        {report.blockers_or_risks || 'None reported'}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Next Day Plan
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                      {report.next_day_plan || '—'}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div id="report-evidence" className="scroll-mt-20">
            <SiteReportEvidenceSection
              reportId={report.id}
              reportStatus={report.status}
              viewerId={viewerId}
              viewerRole={viewerRole}
              canUpload={canEdit}
              requireEvidence={report.require_evidence}
              evidence={evidence}
            />
          </div>
        </div>

        {/* Right Column: Role Action Panel + Immutable WAT History */}
        <div className="space-y-4">
          {isSupervisor ? (
            <Card className="border-brand-navy/25">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Send className="size-4 text-brand-navy" aria-hidden="true" />
                  Supervisor Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {canEdit ? (
                  <>
                    {missingRequiredProof ? (
                      <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-900">
                        Upload at least 1 photo or video proof before submitting.{' '}
                        <a href="#report-evidence" className="font-semibold underline">
                          Jump to upload
                        </a>
                      </p>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy !== null || missingRequiredProof}
                      onClick={() => void handleSubmitToAdmin()}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                    >
                      {busy === 'submit' ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="size-4" aria-hidden="true" />
                      )}
                      {report.status === 'returned'
                        ? 'Resubmit to Admin for Verification'
                        : 'Submit to Admin for Verification'}
                    </button>
                    {canDeleteDraft ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleDeleteReport()}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete Draft
                      </button>
                    ) : null}
                  </>
                ) : (
                  <p className="rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
                    Status is{' '}
                    <strong>{SITE_REPORT_STATUS_LABELS[report.status]}</strong>.
                    Editing and proof uploads are locked unless returned for
                    correction.
                  </p>
                )}
              </CardContent>
            </Card>
          ) : isAdmin ? (
            <Card className="border-brand-gold/40 bg-brand-gold-soft/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4 text-brand-navy" aria-hidden="true" />
                  Admin Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.status === 'submitted_for_review' ? (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-sr-note"
                        className="text-xs font-semibold text-brand-navy"
                      >
                        Verification Note (required to return)
                      </label>
                      <textarea
                        id="admin-sr-note"
                        rows={3}
                        maxLength={2000}
                        value={actionNote}
                        onChange={(e) => setActionNote(e.target.value)}
                        placeholder="Confirm photos/videos checked or list corrections..."
                        className="w-full rounded-md border border-input bg-white p-3 text-xs text-brand-navy"
                      />
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleAdminVerify()}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                      >
                        {busy === 'verify' ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="size-4" aria-hidden="true" />
                        )}
                        Verify &amp; Send to CEO
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleReturn()}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Return for Correction
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-md border border-border bg-white p-3 text-xs text-muted-foreground">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold text-brand-navy">
                      <Lock className="size-3.5" aria-hidden="true" />
                      Read-Only View
                    </p>
                    {report.status === 'admin_verified'
                      ? 'Verified and forwarded to the CEO for final approval.'
                      : report.status === 'approved'
                        ? 'Final CEO approval is complete. This report is permanently closed.'
                        : 'Returned to the Site Supervisor for revisions.'}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-brand-gold/40 bg-brand-gold-soft/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardCheck
                    className="size-4 text-brand-navy"
                    aria-hidden="true"
                  />
                  CEO Final Approval
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.status === 'submitted_for_review' ? (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <Clock className="size-3.5" aria-hidden="true" />
                      Admin Verification Required First
                    </p>
                    <p className="mt-1">
                      Under the mandatory reporting chain, Admin must verify and send
                      this report before CEO Final Approval unlocks.
                    </p>
                  </div>
                ) : null}

                {report.status !== 'approved' ? (
                  <>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleToggleRequireEvidence()}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-brand-navy/30 bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                    >
                      <Camera className="size-3.5 text-brand-gold" aria-hidden="true" />
                      {report.require_evidence
                        ? 'Proof Required (Switch to Optional)'
                        : 'Require Photo / Video Proof'}
                    </button>

                    {(report.status === 'admin_verified' ||
                      report.status === 'submitted_for_review') ? (
                      <>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="ceo-sr-note"
                            className="text-xs font-semibold text-brand-navy"
                          >
                            Approval / Return Note (required to return)
                          </label>
                          <textarea
                            id="ceo-sr-note"
                            rows={3}
                            maxLength={2000}
                            value={actionNote}
                            onChange={(e) => setActionNote(e.target.value)}
                            placeholder="Final remarks or correction instructions..."
                            className="w-full rounded-md border border-input bg-white p-3 text-xs text-brand-navy"
                          />
                        </div>

                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={
                              busy !== null || report.status !== 'admin_verified'
                            }
                            onClick={() => void handleCeoApprove()}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            {busy === 'approve' ? (
                              <Loader2
                                className="size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <CheckCircle2 className="size-4" aria-hidden="true" />
                            )}
                            Final Approve Report
                          </button>

                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void handleReturn()}
                            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                          >
                            <RotateCcw className="size-3.5" aria-hidden="true" />
                            Return for Correction
                          </button>
                        </div>
                      </>
                    ) : null}
                  </>
                ) : (
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      Approved &amp; Permanently Locked
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleDeleteReport()}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete Report (CEO)
                </button>
              </CardContent>
            </Card>
          )}

          {/* Immutable WAT Audit Timeline */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="size-4 text-brand-gold" aria-hidden="true" />
                Approval Timeline (WAT)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground">No history yet.</p>
              ) : (
                <div className="space-y-3">
                  {history.map((entry) => (
                    <div
                      key={entry.id}
                      className="border-l-2 border-brand-gold/50 pl-3 text-xs"
                    >
                      <p className="font-semibold text-brand-navy">
                        {SITE_REPORT_STATUS_LABELS[entry.to_status]}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {entry.actorName} ({roleLabel(entry.actor_role)}) ·{' '}
                        {formatNigeriaDateTime(entry.created_at)}
                      </p>
                      {entry.note ? (
                        <p className="mt-1 whitespace-pre-wrap text-brand-charcoal">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}