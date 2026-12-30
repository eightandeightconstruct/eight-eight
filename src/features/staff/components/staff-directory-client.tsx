'use client';
import { formatNigeriaTime } from '@/lib/datetime';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Clock,
  HardHat,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  createDepartmentAction,
  createStaffMemberAction,
  updateDepartmentAction,
} from '@/features/staff/actions';
import { cn } from '@/lib/utils';
import type { FieldCheckInRow } from '@/types/field-ops';
import { ROLE_LABELS, type UserRole } from '@/types/roles';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

type TabKey = 'directory' | 'departments' | 'attendance';

function formatDuration(startIso: string, endIso: string | null): string {
  if (!endIso) return 'On site';
  const mins = Math.max(
    0,
    Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  );
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return hours > 0 ? `${hours}h ${rem}m` : `${rem}m`;
}

export function StaffDirectoryClient({
  viewerRole,
  staff,
  departments,
  checkIns,
  setupRequired,
  attendanceReady,
  canProvisionUsers,
}: {
  viewerRole: UserRole;
  staff: StaffProfileRow[];
  departments: DepartmentRow[];
  checkIns: FieldCheckInRow[];
  setupRequired: boolean;
  attendanceReady: boolean;
  canProvisionUsers: boolean;
}) {
  const router = useRouter();
  const isCeo = viewerRole === 'CEO';

  const [tab, setTab] = useState<TabKey>('directory');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'active' | 'suspended'>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [attendanceDateFilter, setAttendanceDateFilter] = useState('');

  // Create Staff state (CEO only)
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [roleCode, setRoleCode] = useState<'ADMIN' | 'SITE_SUPERVISOR'>('SITE_SUPERVISOR');
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Departments state
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editingDeptActive, setEditingDeptActive] = useState(true);
  const [savingDept, setSavingDept] = useState(false);

  const deptMap = new Map<string, string>();
  for (const d of departments) {
    deptMap.set(d.id, d.name);
  }

  const staffNameMap = new Map<string, string>();
  for (const s of staff) {
    staffNameMap.set(s.id, s.full_name);
  }

  const filteredStaff = staff.filter((person) => {
    if (roleFilter !== 'ALL' && person.role_code !== roleFilter) return false;
    if (statusFilter !== 'ALL' && person.account_status !== statusFilter) return false;
    if (deptFilter !== 'ALL') {
      if (deptFilter === 'UNASSIGNED') {
        if (person.department_id) return false;
      } else if (person.department_id !== deptFilter) {
        return false;
      }
    }
    if (search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      const match =
        person.full_name.toLowerCase().includes(q) ||
        person.email.toLowerCase().includes(q) ||
        (person.employee_code ?? '').toLowerCase().includes(q) ||
        (person.job_title ?? '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const filteredCheckIns = checkIns.filter((row) =>
    attendanceDateFilter ? row.work_date === attendanceDateFilter : true
  );

  const activeSupervisors = staff.filter(
    (s) => s.role_code === 'SITE_SUPERVISOR' && s.account_status === 'active'
  ).length;
  const adminCount = staff.filter((s) => s.role_code === 'ADMIN').length;
  const suspendedCount = staff.filter((s) => s.account_status !== 'active').length;

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingStaff(true);
    const result = await createStaffMemberAction({
      fullName,
      email,
      temporaryPassword,
      roleCode,
      jobTitle,
      phone,
      departmentId,
      employeeCode,
      employmentType,
      hireDate,
    });
    setCreatingStaff(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not create staff account.');
      return;
    }

    toast.success(`Created account for ${fullName}.`);
    setFullName('');
    setEmail('');
    setTemporaryPassword('');
    setJobTitle('');
    setPhone('');
    setDepartmentId('');
    setEmployeeCode('');
    setEmploymentType('');
    setHireDate('');
    setCreateOpen(false);
    router.refresh();
  }

  function startEditDept(dept: DepartmentRow) {
    setEditingDeptId(dept.id);
    setDeptName(dept.name);
    setDeptDesc(dept.description ?? '');
    setEditingDeptActive(dept.is_active ?? true);
  }

  function resetDeptForm() {
    setEditingDeptId(null);
    setDeptName('');
    setDeptDesc('');
    setEditingDeptActive(true);
  }

  async function handleSaveDept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDept(true);
    const result = editingDeptId
      ? await updateDepartmentAction({
          departmentId: editingDeptId,
          name: deptName,
          description: deptDesc,
          isActive: editingDeptActive,
        })
      : await createDepartmentAction({
          name: deptName,
          description: deptDesc,
        });
    setSavingDept(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not save department.');
      return;
    }

    toast.success(editingDeptId ? 'Department updated.' : 'Department created.');
    resetDeptForm();
    router.refresh();
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 06 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/20261229000004_phase06_staff_management.sql
          </code>{' '}
          in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Total Staff"
          value={staff.length}
          note={`${departments.length} department${departments.length === 1 ? '' : 's'}`}
          icon={Users}
          tone="navy"
          badge="Live"
        />
        <KpiCard
          label="Active Supervisors"
          value={activeSupervisors}
          note="Field reporting enabled"
          icon={HardHat}
          badge="Live"
        />
        <KpiCard
          label="Admin Accounts"
          value={adminCount}
          note="Manager + Secretary"
          icon={ShieldCheck}
          badge="Live"
        />
        <KpiCard
          label="Suspended"
          value={suspendedCount}
          note="Blocked from sign-in"
          icon={UserX}
          tone={suspendedCount > 0 ? 'gold' : 'default'}
          badge="Live"
        />
      </div>

      {/* Tabs + CEO Add Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['directory', 'Staff Directory', Users],
              ['departments', 'Departments', Building2],
              ['attendance', 'Attendance History', Clock],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'inline-flex h-10 items-center gap-1.5 rounded-md border px-3.5 text-sm font-semibold transition-colors',
                tab === key
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {isCeo && tab === 'directory' ? (
          <button
            type="button"
            onClick={() => setCreateOpen((prev) => !prev)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
          >
            {createOpen ? (
              <>
                <X className="size-4" aria-hidden="true" />
                Close Form
              </>
            ) : (
              <>
                <UserPlus className="size-4" aria-hidden="true" />
                Add Staff Member
              </>
            )}
          </button>
        ) : null}
      </div>

      {/* CEO Add Staff Form */}
      {isCeo && tab === 'directory' && createOpen ? (
        <Card className="border-brand-navy/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Provision New Staff Account</CardTitle>
            <p className="text-xs text-muted-foreground">
              Creates a live Supabase login and staff profile immediately. Share the
              temporary password securely and ask the staff member to update their
              profile in Settings.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {!canProvisionUsers ? (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                Missing <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code>{' '}
                (or <code className="font-mono">SUPABASE_SECRET_KEY</code>) in{' '}
                <code className="font-mono">.env.local</code>. Add the key from{' '}
                <strong>Supabase &rarr; Project Settings &rarr; API Keys</strong> and
                restart <code className="font-mono">pnpm dev</code> before creating
                accounts.
              </div>
            ) : null}

            <form onSubmit={handleCreateStaff} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="staff-full-name" className="text-xs font-medium text-muted-foreground">
                    Full Name
                  </label>
                  <input
                    id="staff-full-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Real full name"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-email" className="text-xs font-medium text-muted-foreground">
                    Work Email
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@eightandeight.com"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-password" className="text-xs font-medium text-muted-foreground">
                    Temporary Password (min 10 chars)
                  </label>
                  <input
                    id="staff-password"
                    type="password"
                    required
                    minLength={10}
                    value={temporaryPassword}
                    onChange={(e) => setTemporaryPassword(e.target.value)}
                    placeholder="Minimum 10 characters"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-role" className="text-xs font-medium text-muted-foreground">
                    Official Role
                  </label>
                  <select
                    id="staff-role"
                    value={roleCode}
                    onChange={(e) =>
                      setRoleCode(e.target.value as 'ADMIN' | 'SITE_SUPERVISOR')
                    }
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="SITE_SUPERVISOR">Site Supervisor</option>
                    <option value="ADMIN">Admin (Manager + Secretary)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-job-title" className="text-xs font-medium text-muted-foreground">
                    Job Title (optional)
                  </label>
                  <input
                    id="staff-job-title"
                    type="text"
                    maxLength={120}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Lead Site Engineer"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-phone" className="text-xs font-medium text-muted-foreground">
                    Phone (optional)
                  </label>
                  <input
                    id="staff-phone"
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone number"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-dept" className="text-xs font-medium text-muted-foreground">
                    Department (optional)
                  </label>
                  <select
                    id="staff-dept"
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
                <div className="space-y-1.5">
                  <label htmlFor="staff-code" className="text-xs font-medium text-muted-foreground">
                    Employee Code (optional)
                  </label>
                  <input
                    id="staff-code"
                    type="text"
                    maxLength={40}
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="Company ID if used"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-type" className="text-xs font-medium text-muted-foreground">
                    Employment Type (optional)
                  </label>
                  <select
                    id="staff-type"
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">Not specified</option>
                    <option value="full_time">Full-Time</option>
                    <option value="part_time">Part-Time</option>
                    <option value="contract">Contract</option>
                    <option value="casual">Casual / Daily</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="staff-hire-date" className="text-xs font-medium text-muted-foreground">
                    Hire Date (optional)
                  </label>
                  <input
                    id="staff-hire-date"
                    type="date"
                    value={hireDate}
                    onChange={(e) => setHireDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="inline-flex h-10 items-center rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy hover:bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingStaff || !canProvisionUsers}
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingStaff ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus className="size-4" aria-hidden="true" />
                  )}
                  Create Account
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 1: DIRECTORY */}
      {tab === 'directory' ? (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, code..."
                className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-sm text-brand-navy"
              />
            </div>
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
            >
              <option value="ALL">All Roles</option>
              <option value="CEO">CEO</option>
              <option value="ADMIN">Admin</option>
              <option value="SITE_SUPERVISOR">Site Supervisor</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'active' | 'suspended')
              }
              className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
            >
              <option value="ALL">All Departments</option>
              <option value="UNASSIGNED">Unassigned</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {filteredStaff.length === 0 ? (
            <EmptyState
              icon={<Users className="size-5" aria-hidden="true" />}
              title="No matching staff profiles"
              description="Adjust your filters or add a new staff member."
            />
          ) : (
            <Card className="overflow-hidden border-border">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-secondary/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="hidden px-4 py-3 md:table-cell">Department</th>
                      <th className="hidden px-4 py-3 lg:table-cell">Code</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-white">
                    {filteredStaff.map((person) => (
                      <tr key={person.id} className="hover:bg-secondary/30">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-brand-navy">
                            {person.full_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {person.email}
                            {person.job_title ? ` · ${person.job_title}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className="border-brand-gold/50 bg-brand-gold-soft text-[11px] font-semibold text-brand-navy"
                          >
                            {ROLE_LABELS[person.role_code]}
                          </Badge>
                        </td>
                        <td className="hidden px-4 py-3 text-xs text-brand-charcoal md:table-cell">
                          {person.department_id
                            ? (deptMap.get(person.department_id) ?? 'Unknown')
                            : 'Unassigned'}
                        </td>
                        <td className="hidden px-4 py-3 font-mono text-xs text-muted-foreground lg:table-cell">
                          {person.employee_code || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {person.account_status === 'active' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <UserCheck className="size-3" aria-hidden="true" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                              <UserX className="size-3" aria-hidden="true" />
                              Suspended
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/portal/staff/${person.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-navy hover:text-brand-gold"
                          >
                            Manage
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 2: DEPARTMENTS */}
      {tab === 'departments' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="h-fit border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {editingDeptId ? 'Edit Department' : 'Create Department'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveDept} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="dept-name" className="text-xs font-medium text-muted-foreground">
                    Department Name
                  </label>
                  <input
                    id="dept-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g. Civil Engineering"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="dept-desc" className="text-xs font-medium text-muted-foreground">
                    Description (optional)
                  </label>
                  <textarea
                    id="dept-desc"
                    rows={3}
                    maxLength={300}
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    placeholder="Scope of work for this department..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
                {editingDeptId ? (
                  <label className="flex items-center gap-2 text-xs font-medium text-brand-navy">
                    <input
                      type="checkbox"
                      checked={editingDeptActive}
                      onChange={(e) => setEditingDeptActive(e.target.checked)}
                      className="size-4 accent-brand-navy"
                    />
                    Active department
                  </label>
                ) : null}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingDept}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                  >
                    {savingDept ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="size-4" aria-hidden="true" />
                    )}
                    {editingDeptId ? 'Update' : 'Add Department'}
                  </button>
                  {editingDeptId ? (
                    <button
                      type="button"
                      onClick={resetDeptForm}
                      className="inline-flex h-10 items-center rounded-md border border-border bg-white px-3 text-sm font-medium text-brand-navy"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3 lg:col-span-2">
            {departments.length === 0 ? (
              <EmptyState
                icon={<Building2 className="size-5" aria-hidden="true" />}
                title="No departments configured yet"
                description="Add real company departments to organize staff and Site Supervisors."
              />
            ) : (
              departments.map((dept) => {
                const headcount = staff.filter((s) => s.department_id === dept.id).length;
                return (
                  <Card key={dept.id} className="border-border">
                    <CardContent className="flex items-start justify-between gap-4 p-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-brand-navy">{dept.name}</p>
                          <Badge
                            variant="outline"
                            className={
                              dept.is_active === false
                                ? 'border-slate-300 bg-slate-100 text-[10px] text-slate-600'
                                : 'border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700'
                            }
                          >
                            {dept.is_active === false ? 'Inactive' : 'Active'}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {headcount} staff
                          </span>
                        </div>
                        {dept.description ? (
                          <p className="text-xs text-muted-foreground">{dept.description}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditDept(dept)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary"
                      >
                        <Pencil className="size-3" aria-hidden="true" />
                        Edit
                      </button>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: ATTENDANCE HISTORY (live field_check_ins) */}
      {tab === 'attendance' ? (
        <div className="space-y-4">
          {!attendanceReady ? (
            <Card className="border-amber-300 bg-amber-50">
              <CardContent className="p-4 text-sm text-amber-900">
                Run Phase 05&apos;s migration (
                <code className="font-mono text-xs">
                  20261229000003_phase05_site_supervisor.sql
                </code>
                ) to enable live attendance check-in records.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4">
                <p className="text-sm font-medium text-brand-navy">
                  Live Site Supervisor Check-Ins ({filteredCheckIns.length})
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    aria-label="Filter attendance by date"
                    value={attendanceDateFilter}
                    onChange={(e) => setAttendanceDateFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-white px-3 text-xs text-brand-navy"
                  />
                  {attendanceDateFilter ? (
                    <button
                      type="button"
                      onClick={() => setAttendanceDateFilter('')}
                      className="text-xs font-semibold text-muted-foreground hover:text-brand-navy"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              {filteredCheckIns.length === 0 ? (
                <EmptyState
                  icon={<Clock className="size-5" aria-hidden="true" />}
                  title="No attendance check-ins recorded"
                  description="Check-ins logged by Site Supervisors on their dashboard appear here live."
                />
              ) : (
                <Card className="overflow-hidden border-border">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-border bg-secondary/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Supervisor</th>
                          <th className="px-4 py-3">Site Location</th>
                          <th className="px-4 py-3">In / Out</th>
                          <th className="px-4 py-3">Duration</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border bg-white">
                        {filteredCheckIns.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-3 font-mono text-xs text-brand-navy">
                              {row.work_date}
                            </td>
                            <td className="px-4 py-3 font-medium text-brand-navy">
                              {staffNameMap.get(row.supervisor_id) ?? 'Site Supervisor'}
                            </td>
                            <td className="px-4 py-3 text-xs text-brand-charcoal">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                                {row.site_location}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {formatNigeriaTime(row.checked_in_at)}{' '}
                              &ndash;{' '}
                              {row.checked_out_at
                                ? formatNigeriaTime(row.checked_out_at)
                                : 'Active'}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-brand-navy">
                              {formatDuration(row.checked_in_at, row.checked_out_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}