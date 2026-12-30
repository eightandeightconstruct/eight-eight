import type {
  ComplianceAlertState,
  EquipmentAssetRow,
  EquipmentAssignmentStatus,
  EquipmentCondition,
  EquipmentMeterUnit,
  EquipmentStatus,
  MaintenanceStatus,
  MaintenanceType,
  ServiceAlertState,
} from '@/types/equipment';

const DAY_MS = 86_400_000;
const SERVICE_SOON_DAYS = 14;
const COMPLIANCE_SOON_DAYS = 30;
const SERVICE_SOON_HOURS = 50;
const SERVICE_SOON_KM = 1000;

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundMeter(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isMissingEquipmentTableError(code?: string | null): boolean {
  return code === 'PGRST205' || code === '42P01';
}

export function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function parseIsoDateUtcMs(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

export function daysUntilIsoDate(
  targetIso: string | null | undefined,
  referenceIso: string = todayWatIso()
): number | null {
  const targetMs = parseIsoDateUtcMs(targetIso);
  const refMs = parseIsoDateUtcMs(referenceIso);
  if (targetMs === null || refMs === null) return null;
  return Math.floor((targetMs - refMs) / DAY_MS);
}

export function getComplianceAlertState(
  expiryDate: string | null | undefined,
  referenceIso: string = todayWatIso()
): ComplianceAlertState {
  const days = daysUntilIsoDate(expiryDate, referenceIso);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days <= COMPLIANCE_SOON_DAYS) return 'expiring_soon';
  return 'valid';
}

function worstServiceState(a: ServiceAlertState, b: ServiceAlertState): ServiceAlertState {
  const rank: Record<ServiceAlertState, number> = {
    none: 0,
    ok: 1,
    due_soon: 2,
    overdue: 3,
  };
  return rank[a] >= rank[b] ? a : b;
}

export function getServiceAlertState(
  asset: Pick<
    EquipmentAssetRow,
    | 'status'
    | 'meter_unit'
    | 'meter_reading'
    | 'next_service_due_date'
    | 'next_service_due_meter'
  >,
  referenceIso: string = todayWatIso()
): ServiceAlertState {
  if (asset.status === 'retired' || asset.status === 'disposed') {
    return 'none';
  }

  let dateState: ServiceAlertState = 'none';
  const days = daysUntilIsoDate(asset.next_service_due_date, referenceIso);
  if (days !== null) {
    if (days < 0) dateState = 'overdue';
    else if (days <= SERVICE_SOON_DAYS) dateState = 'due_soon';
    else dateState = 'ok';
  }

  let meterState: ServiceAlertState = 'none';
  if (
    asset.meter_unit !== 'none' &&
    asset.next_service_due_meter !== null &&
    asset.next_service_due_meter !== ''
  ) {
    const due = Number(asset.next_service_due_meter);
    const current = Number(asset.meter_reading ?? 0);
    if (Number.isFinite(due) && due > 0 && Number.isFinite(current)) {
      const remaining = due - current;
      const threshold =
        asset.meter_unit === 'hours' ? SERVICE_SOON_HOURS : SERVICE_SOON_KM;
      if (remaining <= 0) meterState = 'overdue';
      else if (remaining <= threshold) meterState = 'due_soon';
      else meterState = 'ok';
    }
  }

  return worstServiceState(dateState, meterState);
}

export function isAssignmentOverdue(
  status: EquipmentAssignmentStatus,
  expectedReturnDate: string | null | undefined,
  referenceIso: string = todayWatIso()
): boolean {
  if (status !== 'active') return false;
  const days = daysUntilIsoDate(expectedReturnDate, referenceIso);
  return days !== null && days < 0;
}

export function formatMeterValue(
  value: number | string | null | undefined,
  unit: EquipmentMeterUnit
): string {
  if (unit === 'none' || value === null || value === undefined || value === '') {
    return '—';
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const formatted = new Intl.NumberFormat('en-NG', {
    maximumFractionDigits: 2,
  }).format(num);
  return `${formatted} ${unit === 'hours' ? 'hrs' : 'km'}`;
}

export function equipmentStatusBadgeClass(status: EquipmentStatus): string {
  switch (status) {
    case 'available':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'assigned':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'in_maintenance':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'out_of_service':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'retired':
    case 'disposed':
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export function equipmentConditionBadgeClass(condition: EquipmentCondition): string {
  switch (condition) {
    case 'excellent':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'good':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'fair':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'poor':
      return 'border-orange-200 bg-orange-50 text-orange-800';
    case 'damaged':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function assignmentStatusBadgeClass(status: EquipmentAssignmentStatus): string {
  switch (status) {
    case 'active':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'returned':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'cancelled':
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export function maintenanceStatusBadgeClass(status: MaintenanceStatus): string {
  switch (status) {
    case 'scheduled':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'in_progress':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'cancelled':
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export function maintenanceTypeBadgeClass(type: MaintenanceType): string {
  switch (type) {
    case 'preventive':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'corrective':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'inspection_certification':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'overhaul':
      return 'border-purple-200 bg-purple-50 text-purple-800';
    case 'calibration':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'breakdown':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function serviceAlertBadgeClass(state: ServiceAlertState): string {
  switch (state) {
    case 'overdue':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'due_soon':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'ok':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'none':
      return 'border-slate-200 bg-slate-100 text-slate-600';
  }
}

export function complianceAlertBadgeClass(state: ComplianceAlertState): string {
  switch (state) {
    case 'expired':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'expiring_soon':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'valid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'none':
      return 'border-slate-200 bg-slate-100 text-slate-600';
  }
}