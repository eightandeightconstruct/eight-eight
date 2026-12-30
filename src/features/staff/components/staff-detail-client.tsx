'use client';
import { getNigeriaTodayIso, formatNigeriaTime, formatNigeriaDateTime } from '@/lib/datetime';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Clock,
  HardHat,
  History,
  KeyRound,
  Loader2,
  MapPin,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  addStaffHistoryNoteAction,
  changeStaffRoleAction,
  changeStaffStatusAction,
  resetStaffPasswordAction,
  updateStaffProfileAction,
} from '@/features/staff/actions';
import type { FieldCheckInRow } from '@/types/field-ops';
import { ROLE_LABELS, type UserRole } from '@/types/roles';
import {
  EMPLOYMENT_TYPE_LABELS,
  STAFF_HISTORY_EVENT_LABELS,
  type DepartmentRow,
  type StaffHistoryLogRow,
  type StaffProfileRow,
} from '@/types/staff';

export function StaffDetailClient({
  viewerId,
  viewerRole,
  staff,
  departments,
  history,
  actorNames,
  checkIns,
  fieldReportsCount,
  canResetPassword,
}: {
  viewerId: string;
  viewerRole: UserRole;
  staff: StaffProfileRow;
  departments: DepartmentRow[];
  history: StaffHistoryLogRow[];
  actorNames: Record<string, string>;
  checkIns: FieldCheckInRow[];
  fieldReportsCount: number;
  canResetPassword: boolean;
}) {
  const router = useRouter();
  const isCeo = viewerRole === 'CEO';
  const canEditHr = isCeo || (viewerRole === 'ADMIN' && staff.role_code === 'SITE_SUPERVISOR');
  const isSelf = staff.id === viewerId;

  const [fullName, setFullName] = useState(staff.full_name);
  const [phone, setPhone] = useState(staff.phone ?? '');
  const [jobTitle, setJobTitle] = useState(staff.job_title ?? '');
  const [departmentId, setDepartmentId] = useState(staff.department_id ?? '');
  const [employeeCode, setEmployeeCode] = useState(staff.employee_code ?? '');
  const [employmentType, setEmploymentType] = useState<string>(staff.employment_type ?? '');
  const [hireDate, setHireDate] = useState(staff.hire_date ?? '');
  const [emergencyContactName, setEmergencyContactName] = useState(
    staff.emergency_contact_name ?? ''
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    staff.emergency_contact_phone ?? ''
  );
  const [address, setAddress] = useState(staff.address ?? '');
  const [staffNotes, setStaffNotes] = useState(staff.staff_notes ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [selectedRole, setSelectedRole] = useState<'ADMIN' | 'SITE_SUPERVISOR'>(
    staff.role_code === 'ADMIN' ? 'ADMIN' : 'SITE_SUPERVISOR'
  );
  const [busyAccess, setBusyAccess] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

  const [noteDate, setNoteDate] = useState(() => getNigeriaTodayIso());
  const [noteSummary, setNoteSummary] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    const result = await updateStaffProfileAction({
      staffId: staff.id,
      fullName,
      phone,
      jobTitle,
      departmentId,
      employeeCode,
      employmentType,
      hireDate,
      emergencyContactName,
      emergencyContactPhone,
      address,
      staffNotes,
    });
    setSavingProfile(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not save HR profile.');
      return;
    }
    toast.success('Staff profile saved.');
    router.refresh();
  }

  async function handleToggleStatus() {
    const nextStatus = staff.account_status === 'active' ? 'suspended' : 'active';
    setBusyAccess(true);
    const result = await changeStaffStatusAction({
      staffId: staff.id,
      status: nextStatus,
    });
    setBusyAccess(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not update status.');
      return;
    }
    toast.success(
      nextStatus === 'active' ? 'Account reactivated.' : 'Account suspended.'
    );
    router.refresh();
  }

  async function handleRoleChange() {
    setBusyAccess(true);
    const result = await changeStaffRoleAction({
      staffId: staff.id,
      roleCode: selectedRole,
    });
    setBusyAccess(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not update role.');
      return;
    }
    toast.success(`Role updated to ${ROLE_LABELS[selectedRole]}.`);
    router.refresh();
  }

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResettingPassword(true);
    const result = await resetStaffPasswordAction({
      staffId: staff.id,
      newPassword,
    });
    setResettingPassword(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not reset password.');
      return;
    }
    toast.success('Temporary password updated.');
    setNewPassword('');
  }

  async function handleAddNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingNote(true);
    const result = await addStaffHistoryNoteAction({
      staffId: staff.id,
      effectiveDate: noteDate,
      summary: noteSummary,
    });
    setSavingNote(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not log HR note.');
      return;
    }
    toast.success('HR history note recorded.');
    setNoteSummary('');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Link
        href="/portal/staff"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-brand-navy"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to Staff Directory
      </Link>

      {/* Summary Banner */}
      <Card className="border-border">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-extrabold tracking-tight text-brand-navy">
                {staff.full_name}
              </h1>
              <Badge
                variant="outline"
                className="border-brand-gold/50 bg-brand-gold-soft text-xs font-semibold text-brand-navy"
              >
                {ROLE_LABELS[staff.role_code]}
              </Badge>
              {staff.account_status === 'active' ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  <UserCheck className="size-3.5" aria-hidden="true" />
                  Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                  <UserX className="size-3.5" aria-hidden="true" />
                  Suspended
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {staff.email}
              {staff.employee_code ? ` · ID: ${staff.employee_code}` : ''}
              {staff.employment_type
                ? ` · ${EMPLOYMENT_TYPE_LABELS[staff.employment_type]}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isCeo && staff.role_code === 'ADMIN' ? (
              <Link
                href="/portal/settings/permissions"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-gold/60 bg-brand-gold-soft px-3.5 text-xs font-semibold text-brand-navy hover:bg-brand-gold/25"
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Manage Admin Permissions
              </Link>
            ) : null}
            {staff.role_code === 'SITE_SUPERVISOR' ? (
              <Link
                href="/portal/field-reports"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3.5 text-xs font-semibold text-brand-navy hover:bg-secondary"
              >
                <HardHat className="size-3.5" aria-hidden="true" />
                Field Reports ({fieldReportsCount})
              </Link>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* HR Details Form */}
        <Card className="border-border lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Employment &amp; HR Record</CardTitle>
            {!canEditHr ? (
              <p className="text-xs text-muted-foreground">
                Read-only view. Only the CEO can edit CEO or Admin HR records.
              </p>
            ) : null}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="detail-name" className="text-xs font-medium text-muted-foreground">
                    Full Name
                  </label>
                  <input
                    id="detail-name"
                    type="text"
                    required
                    disabled={!canEditHr}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-phone" className="text-xs font-medium text-muted-foreground">
                    Phone Number
                  </label>
                  <input
                    id="detail-phone"
                    type="tel"
                    disabled={!canEditHr}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Optional"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-title" className="text-xs font-medium text-muted-foreground">
                    Job Title
                  </label>
                  <input
                    id="detail-title"
                    type="text"
                    disabled={!canEditHr}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Site Supervisor"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-dept" className="text-xs font-medium text-muted-foreground">
                    Department
                  </label>
                  <select
                    id="detail-dept"
                    disabled={!canEditHr}
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  >
                    <option value="">Unassigned</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-code" className="text-xs font-medium text-muted-foreground">
                    Employee Code
                  </label>
                  <input
                    id="detail-code"
                    type="text"
                    disabled={!canEditHr}
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="Optional company ID"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-type" className="text-xs font-medium text-muted-foreground">
                    Employment Type
                  </label>
                  <select
                    id="detail-type"
                    disabled={!canEditHr}
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  >
                    <option value="">Not specified</option>
                    <option value="full_time">Full-Time</option>
                    <option value="part_time">Part-Time</option>
                    <option value="contract">Contract</option>
                    <option value="casual">Casual / Daily</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-hire-date" className="text-xs font-medium text-muted-foreground">
                    Hire Date
                  </label>
                  <input
                    id="detail-hire-date"
                    type="date"
                    disabled={!canEditHr}
                    value={hireDate}
                    onChange={(e) => setHireDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-em-name" className="text-xs font-medium text-muted-foreground">
                    Emergency Contact Name
                  </label>
                  <input
                    id="detail-em-name"
                    type="text"
                    disabled={!canEditHr}
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    placeholder="Optional"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="detail-em-phone" className="text-xs font-medium text-muted-foreground">
                    Emergency Contact Phone
                  </label>
                  <input
                    id="detail-em-phone"
                    type="tel"
                    disabled={!canEditHr}
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    placeholder="Optional"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="detail-address" className="text-xs font-medium text-muted-foreground">
                    Residential Address
                  </label>
                  <input
                    id="detail-address"
                    type="text"
                    disabled={!canEditHr}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Optional"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="detail-notes" className="text-xs font-medium text-muted-foreground">
                    Internal Management Notes
                  </label>
                  <textarea
                    id="detail-notes"
                    rows={3}
                    disabled={!canEditHr}
                    value={staffNotes}
                    onChange={(e) => setStaffNotes(e.target.value)}
                    placeholder="Visible to CEO and Admin only..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
              </div>

              {canEditHr ? (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                  >
                    {savingProfile ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="size-4" aria-hidden="true" />
                    )}
                    Save HR Record
                  </button>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {/* CEO-Only Access Controls */}
        <div className="space-y-4">
          {isCeo ? (
            <Card className="border-brand-gold/40 bg-brand-gold-soft/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="size-4 text-brand-navy" aria-hidden="true" />
                  CEO Access Controls
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {staff.role_code !== 'CEO' ? (
                  <div className="space-y-2">
                    <label htmlFor="access-role" className="text-xs font-semibold text-brand-navy">
                      Official Role
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="access-role"
                        value={selectedRole}
                        onChange={(e) =>
                          setSelectedRole(e.target.value as 'ADMIN' | 'SITE_SUPERVISOR')
                        }
                        className="h-9 flex-1 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                      >
                        <option value="SITE_SUPERVISOR">Site Supervisor</option>
                        <option value="ADMIN">Admin</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyAccess || selectedRole === staff.role_code}
                        onClick={() => void handleRoleChange()}
                        className="inline-flex h-9 items-center rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    The CEO role is protected and cannot be reassigned here.
                  </p>
                )}

                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-xs font-semibold text-brand-navy">Account Status</p>
                  <button
                    type="button"
                    disabled={busyAccess || isSelf}
                    onClick={() => void handleToggleStatus()}
                    className={
                      staff.account_status === 'active'
                        ? 'inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-red-300 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50'
                        : 'inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50'
                    }
                  >
                    {staff.account_status === 'active' ? (
                      <>
                        <UserX className="size-3.5" aria-hidden="true" />
                        {isSelf ? 'Cannot Suspend Own Account' : 'Suspend Account'}
                      </>
                    ) : (
                      <>
                        <UserCheck className="size-3.5" aria-hidden="true" />
                        Reactivate Account
                      </>
                    )}
                  </button>
                </div>

                <form
                  onSubmit={handlePasswordReset}
                  className="space-y-2 border-t border-border pt-4"
                >
                  <label
                    htmlFor="reset-password-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-brand-navy"
                  >
                    <KeyRound className="size-3.5" aria-hidden="true" />
                    Set Temporary Password
                  </label>
                  <input
                    id="reset-password-input"
                    type="password"
                    minLength={10}
                    required
                    disabled={!canResetPassword}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={
                      canResetPassword
                        ? 'Min 10 characters'
                        : 'Requires service role key'
                    }
                    className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy disabled:bg-secondary/60"
                  />
                  <button
                    type="submit"
                    disabled={resettingPassword || !canResetPassword}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-brand-navy bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {resettingPassword ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : null}
                    Update Password
                  </button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {/* Recent Attendance Check-Ins */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-brand-navy" aria-hidden="true" />
                Recent Attendance
              </CardTitle>
            </CardHeader>
            <CardContent>
              {checkIns.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No site check-ins logged for this staff member.
                </p>
              ) : (
                <div className="divide-y divide-border text-xs">
                  {checkIns.map((row) => (
                    <div key={row.id} className="space-y-0.5 py-2.5">
                      <p className="flex items-center gap-1 font-semibold text-brand-navy">
                        <MapPin className="size-3 text-brand-gold" aria-hidden="true" />
                        {row.site_location}
                      </p>
                      <p className="text-muted-foreground">
                        {row.work_date} &middot; In{' '}
                        {formatNigeriaTime(row.checked_in_at)}
                        {row.checked_out_at
                          ? ` · Out ${formatNigeriaTime(row.checked_out_at)}`
                          : ' · On site'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Immutable HR History Timeline */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-brand-navy" aria-hidden="true" />
            Employment &amp; HR History
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleAddNote} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="date"
              required
              aria-label="Effective date"
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
            />
            <input
              type="text"
              required
              minLength={3}
              maxLength={1000}
              value={noteSummary}
              onChange={(e) => setNoteSummary(e.target.value)}
              placeholder="Log a verified HR event or note (e.g. completed safety induction)..."
              className="h-10 flex-1 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
            />
            <button
              type="submit"
              disabled={savingNote}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
            >
              {savingNote ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Add Note
            </button>
          </form>

          {history.length === 0 ? (
            <EmptyState
              icon={<History className="size-5" aria-hidden="true" />}
              title="No history records yet"
              description="Role changes, department transfers, status updates, and HR notes log here automatically."
            />
          ) : (
            <div className="divide-y divide-border text-sm">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {STAFF_HISTORY_EVENT_LABELS[entry.event_type]}
                      </Badge>
                      <span className="font-medium text-brand-navy">
                        {entry.summary}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Effective {entry.effective_date} &middot; Logged by{' '}
                      {entry.actor_id ? (actorNames[entry.actor_id] ?? 'System') : 'System'}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatNigeriaDateTime(entry.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}