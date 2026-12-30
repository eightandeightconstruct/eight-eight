'use client';

import { Banknote as EqBanknoteIcon } from 'lucide-react';
import EqLink from 'next/link';
import {
  EquipmentExpenseDialog,
  type EquipmentExpenseTarget,
} from '@/features/equipment/components/equipment-expense-dialog';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Gauge,
  History,
  Link2,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Truck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  cancelEquipmentAssignmentAction,
  cancelMaintenanceLogAction,
  checkinEquipmentAction,
  checkoutEquipmentAction,
  completeMaintenanceLogAction,
  createMaintenanceLogAction,
  linkTransactionToMaintenanceAction,
  saveEquipmentAssetAction,
  startMaintenanceLogAction,
  updateEquipmentMeterAction,
  updateEquipmentStatusAction,
} from '@/features/equipment/actions';
import {
  assignmentStatusBadgeClass,
  complianceAlertBadgeClass,
  equipmentConditionBadgeClass,
  equipmentStatusBadgeClass,
  formatMeterValue,
  maintenanceStatusBadgeClass,
  maintenanceTypeBadgeClass,
  serviceAlertBadgeClass,
} from '@/lib/equipment-utils';
import {
  EQUIPMENT_CATEGORY_VALUES,
  EQUIPMENT_CONDITION_VALUES,
  EQUIPMENT_METER_UNIT_VALUES,
  EQUIPMENT_STATUS_VALUES,
  MAINTENANCE_TYPE_VALUES,
  PAYMENT_METHOD_VALUES,
} from '@/lib/validations/equipment';
import {
  ASSIGNMENT_STATUS_LABELS,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_METER_UNIT_LABELS,
  EQUIPMENT_STATUS_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type ComplianceAlertState,
  type EquipmentAssetView,
  type EquipmentAssignmentView,
  type EquipmentCategory,
  type EquipmentCondition,
  type EquipmentMaintenanceLogView,
  type EquipmentMeterUnit,
  type EquipmentStatus,
  type MaintenanceStatus,
  type MaintenanceType,
  type ServiceAlertState,
} from '@/types/equipment';

export interface EquipmentHistoryItem {
  id: string;
  equipment_id: string;
  event_type: string;
  summary: string;
  actorName: string;
  created_at: string;
}

export interface EquipmentOptionProject {
  id: string;
  code: string;
  name: string;
}

export interface EquipmentOptionProfile {
  id: string;
  fullName: string;
  roleCode: string;
}

export interface EquipmentOptionVendor {
  id: string;
  name: string;
}

export interface LinkableExpenseOption {
  id: string;
  txCode: string;
  title: string;
  amountNgn: number;
  paidDate: string | null;
  counterparty: string | null;
}

interface EquipmentWorkbenchProps {
  assets: EquipmentAssetView[];
  assignments: EquipmentAssignmentView[];
  maintenanceLogs: EquipmentMaintenanceLogView[];
  history: EquipmentHistoryItem[];
  projects: EquipmentOptionProject[];
  profiles: EquipmentOptionProfile[];
  vendors: EquipmentOptionVendor[];
  linkableExpenses: LinkableExpenseOption[];
  isCeo: boolean;
  canRecordExpense: boolean;
  todayIso: string;
}

type WorkbenchTab = 'assets' | 'assignments' | 'maintenance';
type PaymentMethod = (typeof PAYMENT_METHOD_VALUES)[number];

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  pos: 'POS',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
};

const SERVICE_ALERT_LABELS: Record<ServiceAlertState, string> = {
  overdue: 'Service Overdue',
  due_soon: 'Service Due Soon',
  ok: 'Service OK',
  none: 'No Schedule',
};

const COMPLIANCE_ALERT_LABELS: Record<ComplianceAlertState, string> = {
  expired: 'Expired',
  expiring_soon: 'Expiring Soon',
  valid: 'Valid',
  none: 'None',
};

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-navy focus:outline-none focus:ring-1 focus:ring-brand-navy disabled:bg-slate-100 disabled:text-slate-500';
const LABEL_CLASS = 'block text-xs font-semibold uppercase tracking-wide text-slate-600';

function formatNgn(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₦0.00';
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDateDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatTimestampWat(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function parseNumberOrZero(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : 0;
}

function ModalShell({
  title,
  subtitle,
  onClose,
  maxWidthClass = 'max-w-2xl',
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`max-h-[92vh] w-full ${maxWidthClass} overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-brand-navy">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

interface AssetFormState {
  assetId: string;
  assetCode: string;
  name: string;
  category: EquipmentCategory;
  make: string;
  model: string;
  serialNumber: string;
  registrationNumber: string;
  yearManufactured: string;
  purchaseDate: string;
  purchaseCostNgn: string;
  vendorId: string;
  condition: EquipmentCondition;
  homeLocation: string;
  meterUnit: EquipmentMeterUnit;
  meterReading: string;
  nextServiceDueDate: string;
  nextServiceDueMeter: string;
  insuranceExpiryDate: string;
  certificationExpiryDate: string;
  notes: string;
}

const EMPTY_ASSET_FORM: AssetFormState = {
  assetId: '',
  assetCode: '',
  name: '',
  category: 'heavy_plant',
  make: '',
  model: '',
  serialNumber: '',
  registrationNumber: '',
  yearManufactured: '',
  purchaseDate: '',
  purchaseCostNgn: '0',
  vendorId: '',
  condition: 'good',
  homeLocation: '',
  meterUnit: 'hours',
  meterReading: '0',
  nextServiceDueDate: '',
  nextServiceDueMeter: '',
  insuranceExpiryDate: '',
  certificationExpiryDate: '',
  notes: '',
};

export function EquipmentWorkbench({
  assets,
  assignments,
  maintenanceLogs,
  history,
  projects,
  profiles,
  vendors,
  linkableExpenses,
  isCeo,
  canRecordExpense,
  todayIso,
}: EquipmentWorkbenchProps) {
  const router = useRouter();
  const [tab, setTab] = useState<WorkbenchTab>('assets');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [expenseTarget, setExpenseTarget] = useState<EquipmentExpenseTarget | null>(null);

  // Filters
  const [assetSearch, setAssetSearch] = useState('');
  const [assetStatusFilter, setAssetStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [assetCategoryFilter, setAssetCategoryFilter] = useState<'all' | EquipmentCategory>('all');
  const [assetAlertFilter, setAssetAlertFilter] = useState<'all' | 'attention'>('all');

  const [asnSearch, setAsnSearch] = useState('');
  const [asnStatusFilter, setAsnStatusFilter] = useState<'all' | 'active' | 'overdue' | 'returned' | 'cancelled'>('all');

  const [maintSearch, setMaintSearch] = useState('');
  const [maintStatusFilter, setMaintStatusFilter] = useState<'all' | MaintenanceStatus>('all');
  const [maintTypeFilter, setMaintTypeFilter] = useState<'all' | MaintenanceType>('all');

  // Modals
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [assetForm, setAssetForm] = useState<AssetFormState>(EMPTY_ASSET_FORM);

  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState({
    equipmentId: '',
    projectId: '',
    custodianProfileId: '',
    custodianName: '',
    siteLocation: '',
    checkedOutDate: todayIso,
    expectedReturnDate: '',
    checkoutCondition: 'good' as EquipmentCondition,
    checkoutMeter: '',
    purpose: '',
    checkoutNotes: '',
  });

  const [checkinTarget, setCheckinTarget] = useState<EquipmentAssignmentView | null>(null);
  const [checkinForm, setCheckinForm] = useState({
    returnedDate: todayIso,
    returnCondition: 'good' as EquipmentCondition,
    returnMeter: '',
    homeLocation: '',
    returnNotes: '',
    sendToMaintenance: false,
  });

  const [statusTarget, setStatusTarget] = useState<EquipmentAssetView | null>(null);
  const [statusForm, setStatusForm] = useState({
    status: 'available' as EquipmentStatus,
    condition: 'good' as EquipmentCondition,
    reason: '',
  });

  const [meterTarget, setMeterTarget] = useState<EquipmentAssetView | null>(null);
  const [meterForm, setMeterForm] = useState({ meterReading: '', note: '' });

  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [maintForm, setMaintForm] = useState({
    equipmentId: '',
    maintenanceType: 'preventive' as MaintenanceType,
    title: '',
    vendorId: '',
    technicianName: '',
    scheduledDate: todayIso,
    estimatedCostNgn: '0',
    startImmediately: false,
    description: '',
    notes: '',
  });

  const [startTarget, setStartTarget] = useState<EquipmentMaintenanceLogView | null>(null);
  const [startDate, setStartDate] = useState(todayIso);

  const [completeTarget, setCompleteTarget] = useState<EquipmentMaintenanceLogView | null>(null);
  const [completeForm, setCompleteForm] = useState({
    completedDate: todayIso,
    meterAtService: '',
    nextServiceDueDate: '',
    nextServiceDueMeter: '',
    actualCostNgn: '0',
    downtimeHours: '0',
    partsReplaced: '',
    invoiceReference: '',
    newCondition: 'good' as EquipmentCondition,
    restoreAvailable: true,
    notes: '',
    recordExpense: false,
    paymentMethod: 'bank_transfer' as PaymentMethod,
    paymentReference: '',
  });

  const [cancelTarget, setCancelTarget] = useState<{
    kind: 'assignment' | 'maintenance';
    id: string;
    code: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [linkTxTarget, setLinkTxTarget] = useState<EquipmentMaintenanceLogView | null>(null);
  const [linkTxForm, setLinkTxForm] = useState({ transactionId: '', note: '' });

  const [historyAsset, setHistoryAsset] = useState<EquipmentAssetView | null>(null);

  const anyModalOpen =
    assetModalOpen ||
    checkoutModalOpen ||
    Boolean(checkinTarget) ||
    Boolean(statusTarget) ||
    Boolean(meterTarget) ||
    maintModalOpen ||
    Boolean(startTarget) ||
    Boolean(completeTarget) ||
    Boolean(cancelTarget) ||
    Boolean(linkTxTarget) ||
    Boolean(historyAsset);

  useEffect(() => {
    if (!anyModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        setAssetModalOpen(false);
        setCheckoutModalOpen(false);
        setCheckinTarget(null);
        setStatusTarget(null);
        setMeterTarget(null);
        setMaintModalOpen(false);
        setStartTarget(null);
        setCompleteTarget(null);
        setCancelTarget(null);
        setLinkTxTarget(null);
        setHistoryAsset(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, busy]);

  function flashOk(text: string) {
    setToast({ kind: 'ok', text });
    router.refresh();
  }

  function flashErr(text: string) {
    setToast({ kind: 'err', text });
  }

  const assetById = useMemo(() => {
    const map = new Map<string, EquipmentAssetView>();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const assignmentById = useMemo(() => {
    const map = new Map<string, EquipmentAssignmentView>();
    for (const a of assignments) map.set(a.id, a);
    return map;
  }, [assignments]);

  const availableAssets = useMemo(
    () => assets.filter((a) => a.is_active && a.status === 'available'),
    [assets]
  );

  const serviceableAssets = useMemo(
    () => assets.filter((a) => a.status !== 'disposed'),
    [assets]
  );

  // KPI calculations
  const kpis = useMemo(() => {
    let available = 0;
    let assigned = 0;
    let inMaint = 0;
    let outOfService = 0;
    let alerts = 0;
    for (const a of assets) {
      if (a.status === 'available') available += 1;
      else if (a.status === 'assigned') assigned += 1;
      else if (a.status === 'in_maintenance') inMaint += 1;
      else if (a.status === 'out_of_service') outOfService += 1;

      if (
        a.serviceAlertState === 'overdue' ||
        a.serviceAlertState === 'due_soon' ||
        a.insuranceAlertState === 'expired' ||
        a.insuranceAlertState === 'expiring_soon' ||
        a.certificationAlertState === 'expired' ||
        a.certificationAlertState === 'expiring_soon'
      ) {
        alerts += 1;
      }
    }
    const overdueCheckouts = assignments.filter((a) => a.isOverdue).length;
    const openMaintenance = maintenanceLogs.filter(
      (l) => l.status === 'scheduled' || l.status === 'in_progress'
    ).length;
    const totalMaintSpend = maintenanceLogs
      .filter((l) => l.status === 'completed')
      .reduce((sum, l) => sum + Number(l.actual_cost_ngn ?? 0), 0);

    return {
      total: assets.length,
      available,
      assigned,
      inMaint,
      outOfService,
      alerts,
      overdueCheckouts,
      openMaintenance,
      totalMaintSpend,
    };
  }, [assets, assignments, maintenanceLogs]);

  // Filtered lists
  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return assets.filter((a) => {
      if (assetStatusFilter !== 'all' && a.status !== assetStatusFilter) return false;
      if (assetCategoryFilter !== 'all' && a.category !== assetCategoryFilter) return false;
      if (assetAlertFilter === 'attention') {
        const needsAttention =
          a.serviceAlertState === 'overdue' ||
          a.serviceAlertState === 'due_soon' ||
          a.insuranceAlertState === 'expired' ||
          a.insuranceAlertState === 'expiring_soon' ||
          a.certificationAlertState === 'expired' ||
          a.certificationAlertState === 'expiring_soon';
        if (!needsAttention) return false;
      }
      if (q) {
        const hay = [
          a.asset_code,
          a.name,
          a.make ?? '',
          a.model ?? '',
          a.serial_number ?? '',
          a.registration_number ?? '',
          a.currentProjectCode ?? '',
          a.currentProjectName ?? '',
          a.custodianName ?? '',
          a.home_location ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, assetSearch, assetStatusFilter, assetCategoryFilter, assetAlertFilter]);

  const filteredAssignments = useMemo(() => {
    const q = asnSearch.trim().toLowerCase();
    return assignments.filter((a) => {
      if (asnStatusFilter === 'overdue') {
        if (!a.isOverdue) return false;
      } else if (asnStatusFilter !== 'all' && a.status !== asnStatusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          a.assignment_code,
          a.assetCode ?? '',
          a.assetName ?? '',
          a.projectCode ?? '',
          a.projectName ?? '',
          a.custodian_name ?? '',
          a.site_location ?? '',
          a.purpose ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assignments, asnSearch, asnStatusFilter]);

  const filteredMaintenance = useMemo(() => {
    const q = maintSearch.trim().toLowerCase();
    return maintenanceLogs.filter((l) => {
      if (maintStatusFilter !== 'all' && l.status !== maintStatusFilter) return false;
      if (maintTypeFilter !== 'all' && l.maintenance_type !== maintTypeFilter) return false;
      if (q) {
        const hay = [
          l.maintenance_code,
          l.title,
          l.assetCode ?? '',
          l.assetName ?? '',
          l.vendorName ?? '',
          l.technician_name ?? '',
          l.invoice_reference ?? '',
          l.txCode ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [maintenanceLogs, maintSearch, maintStatusFilter, maintTypeFilter]);

  const historyForSelected = useMemo(() => {
    if (!historyAsset) return [];
    return history.filter((h) => h.equipment_id === historyAsset.id);
  }, [history, historyAsset]);

  // Modal openers
  function openNewAssetModal() {
    setAssetForm(EMPTY_ASSET_FORM);
    setAssetModalOpen(true);
  }

  function openEditAssetModal(asset: EquipmentAssetView) {
    setAssetForm({
      assetId: asset.id,
      assetCode: asset.asset_code,
      name: asset.name,
      category: asset.category,
      make: asset.make ?? '',
      model: asset.model ?? '',
      serialNumber: asset.serial_number ?? '',
      registrationNumber: asset.registration_number ?? '',
      yearManufactured: asset.year_manufactured ? String(asset.year_manufactured) : '',
      purchaseDate: asset.purchase_date ?? '',
      purchaseCostNgn: String(Number(asset.purchase_cost_ngn ?? 0)),
      vendorId: asset.vendor_id ?? '',
      condition: asset.condition,
      homeLocation: asset.home_location ?? '',
      meterUnit: asset.meter_unit,
      meterReading: String(Number(asset.meter_reading ?? 0)),
      nextServiceDueDate: asset.next_service_due_date ?? '',
      nextServiceDueMeter:
        asset.next_service_due_meter !== null && asset.next_service_due_meter !== ''
          ? String(Number(asset.next_service_due_meter))
          : '',
      insuranceExpiryDate: asset.insurance_expiry_date ?? '',
      certificationExpiryDate: asset.certification_expiry_date ?? '',
      notes: asset.notes ?? '',
    });
    setAssetModalOpen(true);
  }

  function openCheckoutModal(asset?: EquipmentAssetView) {
    const selected = asset ?? availableAssets[0];
    setCheckoutForm({
      equipmentId: selected?.id ?? '',
      projectId: '',
      custodianProfileId: '',
      custodianName: '',
      siteLocation: '',
      checkedOutDate: todayIso,
      expectedReturnDate: '',
      checkoutCondition: selected?.condition ?? 'good',
      checkoutMeter:
        selected && selected.meter_unit !== 'none'
          ? String(Number(selected.meter_reading ?? 0))
          : '',
      purpose: '',
      checkoutNotes: '',
    });
    setCheckoutModalOpen(true);
  }

  function openCheckinModal(asn: EquipmentAssignmentView) {
    const asset = assetById.get(asn.equipment_id);
    setCheckinTarget(asn);
    setCheckinForm({
      returnedDate: todayIso,
      returnCondition: asset?.condition ?? asn.checkout_condition,
      returnMeter:
        asset && asset.meter_unit !== 'none'
          ? String(Number(asset.meter_reading ?? 0))
          : '',
      homeLocation: asset?.home_location ?? '',
      returnNotes: '',
      sendToMaintenance: false,
    });
  }

  function openStatusModal(asset: EquipmentAssetView) {
    const initialStatus: EquipmentStatus =
      asset.status === 'assigned'
        ? 'available'
        : asset.status === 'retired' || asset.status === 'disposed'
          ? asset.status
          : asset.status;
    setStatusTarget(asset);
    setStatusForm({
      status: initialStatus,
      condition: asset.condition,
      reason: '',
    });
  }

  function openMeterModal(asset: EquipmentAssetView) {
    setMeterTarget(asset);
    setMeterForm({
      meterReading: String(Number(asset.meter_reading ?? 0)),
      note: '',
    });
  }

  function openMaintModal(asset?: EquipmentAssetView) {
    const selected = asset ?? serviceableAssets[0];
    setMaintForm({
      equipmentId: selected?.id ?? '',
      maintenanceType: 'preventive',
      title: '',
      vendorId: '',
      technicianName: '',
      scheduledDate: todayIso,
      estimatedCostNgn: '0',
      startImmediately: false,
      description: '',
      notes: '',
    });
    setMaintModalOpen(true);
  }

  function openStartMaintModal(log: EquipmentMaintenanceLogView) {
    setStartTarget(log);
    setStartDate(todayIso);
  }

  function openCompleteModal(log: EquipmentMaintenanceLogView) {
    const asset = assetById.get(log.equipment_id);
    setCompleteTarget(log);
    setCompleteForm({
      completedDate: todayIso,
      meterAtService:
        asset && asset.meter_unit !== 'none'
          ? String(Number(asset.meter_reading ?? 0))
          : '',
      nextServiceDueDate: log.next_service_due_date ?? '',
      nextServiceDueMeter:
        log.next_service_due_meter !== null && log.next_service_due_meter !== ''
          ? String(Number(log.next_service_due_meter))
          : '',
      actualCostNgn: String(Number(log.estimated_cost_ngn ?? 0)),
      downtimeHours: String(Number(log.downtime_hours ?? 0)),
      partsReplaced: log.parts_replaced ?? '',
      invoiceReference: log.invoice_reference ?? '',
      newCondition: asset?.condition ?? 'good',
      restoreAvailable:
        asset?.status === 'in_maintenance' || asset?.status === 'out_of_service',
      notes: '',
      recordExpense: false,
      paymentMethod: 'bank_transfer',
      paymentReference: '',
    });
  }

  function openCancelModal(kind: 'assignment' | 'maintenance', id: string, code: string) {
    setCancelTarget({ kind, id, code });
    setCancelReason('');
  }

  function openLinkTxModal(log: EquipmentMaintenanceLogView) {
    setLinkTxTarget(log);
    setLinkTxForm({ transactionId: linkableExpenses[0]?.id ?? '', note: '' });
  }

  // Submit handlers
  async function handleSaveAsset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await saveEquipmentAssetAction({
        assetId: assetForm.assetId,
        assetCode: assetForm.assetCode,
        name: assetForm.name,
        category: assetForm.category,
        make: assetForm.make,
        model: assetForm.model,
        serialNumber: assetForm.serialNumber,
        registrationNumber: assetForm.registrationNumber,
        yearManufactured: parseOptionalNumber(assetForm.yearManufactured),
        purchaseDate: assetForm.purchaseDate,
        purchaseCostNgn: parseNumberOrZero(assetForm.purchaseCostNgn),
        vendorId: assetForm.vendorId,
        condition: assetForm.condition,
        homeLocation: assetForm.homeLocation,
        meterUnit: assetForm.meterUnit,
        meterReading: parseNumberOrZero(assetForm.meterReading),
        nextServiceDueDate: assetForm.nextServiceDueDate,
        nextServiceDueMeter:
          assetForm.meterUnit === 'none'
            ? null
            : parseOptionalNumber(assetForm.nextServiceDueMeter),
        insuranceExpiryDate: assetForm.insuranceExpiryDate,
        certificationExpiryDate: assetForm.certificationExpiryDate,
        notes: assetForm.notes,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not save asset.');
        return;
      }
      setAssetModalOpen(false);
      flashOk(
        assetForm.assetId
          ? `Updated ${res.data?.code ?? 'equipment asset'}.`
          : `Registered ${res.data?.code ?? 'equipment asset'}.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    const asset = assetById.get(checkoutForm.equipmentId);
    setBusy(true);
    try {
      const res = await checkoutEquipmentAction({
        equipmentId: checkoutForm.equipmentId,
        projectId: checkoutForm.projectId,
        custodianProfileId: checkoutForm.custodianProfileId,
        custodianName: checkoutForm.custodianName,
        siteLocation: checkoutForm.siteLocation,
        checkedOutDate: checkoutForm.checkedOutDate,
        expectedReturnDate: checkoutForm.expectedReturnDate,
        checkoutCondition: checkoutForm.checkoutCondition,
        checkoutMeter:
          asset && asset.meter_unit !== 'none'
            ? parseOptionalNumber(checkoutForm.checkoutMeter)
            : null,
        purpose: checkoutForm.purpose,
        checkoutNotes: checkoutForm.checkoutNotes,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not check out equipment.');
        return;
      }
      setCheckoutModalOpen(false);
      flashOk(`Checked out (${res.data?.assignmentCode ?? 'ASN'}).`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!checkinTarget) return;
    const asset = assetById.get(checkinTarget.equipment_id);
    setBusy(true);
    try {
      const res = await checkinEquipmentAction({
        assignmentId: checkinTarget.id,
        returnedDate: checkinForm.returnedDate,
        returnCondition: checkinForm.returnCondition,
        returnMeter:
          asset && asset.meter_unit !== 'none'
            ? parseOptionalNumber(checkinForm.returnMeter)
            : null,
        homeLocation: checkinForm.homeLocation,
        returnNotes: checkinForm.returnNotes,
        sendToMaintenance: checkinForm.sendToMaintenance,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not check in equipment.');
        return;
      }
      setCheckinTarget(null);
      flashOk(`Checked in ${res.data?.assignmentCode ?? 'assignment'}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!statusTarget) return;
    setBusy(true);
    try {
      const res = await updateEquipmentStatusAction({
        equipmentId: statusTarget.id,
        status: statusForm.status,
        condition: statusForm.condition,
        reason: statusForm.reason,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not update equipment status.');
        return;
      }
      setStatusTarget(null);
      flashOk(
        `Updated ${statusTarget.asset_code} status to ${EQUIPMENT_STATUS_LABELS[statusForm.status]}.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateMeter(e: React.FormEvent) {
    e.preventDefault();
    if (!meterTarget) return;
    setBusy(true);
    try {
      const res = await updateEquipmentMeterAction({
        equipmentId: meterTarget.id,
        meterReading: parseNumberOrZero(meterForm.meterReading),
        note: meterForm.note,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not update meter reading.');
        return;
      }
      setMeterTarget(null);
      flashOk(`Updated meter reading for ${meterTarget.asset_code}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMaint(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createMaintenanceLogAction({
        equipmentId: maintForm.equipmentId,
        maintenanceType: maintForm.maintenanceType,
        title: maintForm.title,
        vendorId: maintForm.vendorId,
        technicianName: maintForm.technicianName,
        scheduledDate: maintForm.scheduledDate,
        estimatedCostNgn: parseNumberOrZero(maintForm.estimatedCostNgn),
        startImmediately: maintForm.startImmediately,
        description: maintForm.description,
        notes: maintForm.notes,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not log maintenance.');
        return;
      }
      setMaintModalOpen(false);
      flashOk(`Created maintenance log ${res.data?.maintenanceCode ?? 'MNT'}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleStartMaint(e: React.FormEvent) {
    e.preventDefault();
    if (!startTarget) return;
    setBusy(true);
    try {
      const res = await startMaintenanceLogAction({
        logId: startTarget.id,
        startedDate: startDate,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not start maintenance.');
        return;
      }
      setStartTarget(null);
      flashOk(`Started maintenance ${startTarget.maintenance_code}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteMaint(e: React.FormEvent) {
    e.preventDefault();
    if (!completeTarget) return;
    const asset = assetById.get(completeTarget.equipment_id);
    setBusy(true);
    try {
      const res = await completeMaintenanceLogAction({
        logId: completeTarget.id,
        completedDate: completeForm.completedDate,
        meterAtService:
          asset && asset.meter_unit !== 'none'
            ? parseOptionalNumber(completeForm.meterAtService)
            : null,
        nextServiceDueDate: completeForm.nextServiceDueDate,
        nextServiceDueMeter:
          asset && asset.meter_unit !== 'none'
            ? parseOptionalNumber(completeForm.nextServiceDueMeter)
            : null,
        actualCostNgn: parseNumberOrZero(completeForm.actualCostNgn),
        downtimeHours: parseNumberOrZero(completeForm.downtimeHours),
        partsReplaced: completeForm.partsReplaced,
        invoiceReference: completeForm.invoiceReference,
        newCondition: completeForm.newCondition,
        restoreAvailable: completeForm.restoreAvailable,
        notes: completeForm.notes,
        recordExpense: completeForm.recordExpense,
        paymentMethod: completeForm.recordExpense ? completeForm.paymentMethod : undefined,
        paymentReference: completeForm.recordExpense ? completeForm.paymentReference : '',
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not complete maintenance.');
        return;
      }
      setCompleteTarget(null);
      flashOk(
        res.data?.txCode
          ? `Completed ${res.data.maintenanceCode} & recorded expense ${res.data.txCode}.`
          : `Completed ${res.data?.maintenanceCode ?? 'maintenance log'}.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusy(true);
    try {
      const res =
        cancelTarget.kind === 'assignment'
          ? await cancelEquipmentAssignmentAction({
              id: cancelTarget.id,
              reason: cancelReason,
            })
          : await cancelMaintenanceLogAction({
              id: cancelTarget.id,
              reason: cancelReason,
            });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not cancel record.');
        return;
      }
      setCancelTarget(null);
      flashOk(`Cancelled ${cancelTarget.code}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkTx(e: React.FormEvent) {
    e.preventDefault();
    if (!linkTxTarget) return;
    setBusy(true);
    try {
      const res = await linkTransactionToMaintenanceAction({
        logId: linkTxTarget.id,
        transactionId: linkTxForm.transactionId,
        note: linkTxForm.note,
      });
      if (!res.ok) {
        flashErr(res.error ?? 'Could not link Finance expense.');
        return;
      }
      setLinkTxTarget(null);
      flashOk(`Linked ${res.data?.txCode ?? 'expense'} to ${res.data?.maintenanceCode ?? 'log'}.`);
    } finally {
      setBusy(false);
    }
  }

  const checkoutAsset = assetById.get(checkoutForm.equipmentId);
  const maintSelectedAsset = assetById.get(maintForm.equipmentId);
  const completeAsset = completeTarget ? assetById.get(completeTarget.equipment_id) : undefined;
  const checkinAsset = checkinTarget ? assetById.get(checkinTarget.equipment_id) : undefined;

  const statusOptionsForModal = useMemo(() => {
    return EQUIPMENT_STATUS_VALUES.filter((s) => {
      if (s === 'assigned') return false;
      if ((s === 'retired' || s === 'disposed') && !isCeo) return false;
      return true;
    });
  }, [isCeo]);

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {toast ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            toast.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.kind === 'ok' ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* KPI summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Truck className="size-4 text-brand-navy" aria-hidden="true" />
              Fleet &amp; Plant
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold text-brand-navy">{kpis.total}</p>
            <p className="text-xs text-muted-foreground">
              {kpis.available} available &middot; {kpis.inMaint} in maintenance &middot;{' '}
              {kpis.outOfService} out of service
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <ClipboardList className="size-4 text-brand-navy" aria-hidden="true" />
              Active Checkouts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold text-brand-navy">{kpis.assigned}</p>
            <p
              className={`text-xs ${
                kpis.overdueCheckouts > 0 ? 'font-semibold text-red-700' : 'text-muted-foreground'
              }`}
            >
              {kpis.overdueCheckouts > 0
                ? `${kpis.overdueCheckouts} overdue return${kpis.overdueCheckouts === 1 ? '' : 's'}`
                : 'All active returns on schedule'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />
              Service &amp; Compliance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p
              className={`text-2xl font-bold ${
                kpis.alerts > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {kpis.alerts}
            </p>
            <p className="text-xs text-muted-foreground">
              {kpis.alerts === 1 ? 'Asset needs attention' : 'Assets needing attention'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Wrench className="size-4 text-brand-navy" aria-hidden="true" />
              Maintenance Spend
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-xl font-bold text-brand-navy">{formatNgn(kpis.totalMaintSpend)}</p>
            <p className="text-xs text-muted-foreground">
              {kpis.openMaintenance} open log{kpis.openMaintenance === 1 ? '' : 's'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs + primary actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          {(
            [
              { id: 'assets', label: `Assets (${assets.length})` },
              {
                id: 'assignments',
                label: `Assignments (${assignments.filter((a) => a.status === 'active').length} active)`,
              },
              {
                id: 'maintenance',
                label: `Maintenance (${kpis.openMaintenance} open)`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                tab === item.id
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-slate-600 hover:text-brand-navy'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openCheckoutModal()}
            disabled={availableAssets.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-brand-navy transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            Check Out
          </button>
          <button
            type="button"
            onClick={() => openMaintModal()}
            disabled={serviceableAssets.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-brand-navy transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Wrench className="size-3.5" aria-hidden="true" />
            Log Maintenance
          </button>
          <button
            type="button"
            onClick={openNewAssetModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-navy/90"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add Equipment
          </button>
        </div>
      </div>

      {/* TAB 1: ASSETS */}
      {tab === 'assets' ? (
        <Card className="border-border">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                  placeholder="Search code, name, serial, reg no, project, custodian..."
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={assetStatusFilter}
                onChange={(e) => setAssetStatusFilter(e.target.value as 'all' | EquipmentStatus)}
                className={INPUT_CLASS}
                aria-label="Filter assets by status"
              >
                <option value="all">All Statuses</option>
                {EQUIPMENT_STATUS_VALUES.map((s) => (
                  <option key={s} value={s}>
                    {EQUIPMENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={assetCategoryFilter}
                  onChange={(e) =>
                    setAssetCategoryFilter(e.target.value as 'all' | EquipmentCategory)
                  }
                  className={INPUT_CLASS}
                  aria-label="Filter assets by category"
                >
                  <option value="all">All Categories</option>
                  {EQUIPMENT_CATEGORY_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setAssetAlertFilter((prev) => (prev === 'all' ? 'attention' : 'all'))
                  }
                  className={`shrink-0 rounded-md border px-2.5 text-xs font-semibold transition ${
                    assetAlertFilter === 'attention'
                      ? 'border-amber-400 bg-amber-100 text-amber-900'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Show only assets with due/overdue service or expiring compliance"
                >
                  Alerts
                </button>
              </div>
            </div>

            {filteredAssets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                No equipment assets match your current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 pr-3">Asset</th>
                      <th className="py-2.5 pr-3">Status &amp; Condition</th>
                      <th className="py-2.5 pr-3">Location / Assignment</th>
                      <th className="py-2.5 pr-3">Meter</th>
                      <th className="py-2.5 pr-3">Service &amp; Compliance</th>
                      <th className="py-2.5 pr-3 text-right">Maint. Spend</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssets.map((asset) => {
                      const activeAsn = asset.activeAssignmentId
                        ? assignmentById.get(asset.activeAssignmentId)
                        : undefined;
                      const showCompliance =
                        asset.insuranceAlertState === 'expired' ||
                        asset.insuranceAlertState === 'expiring_soon' ||
                        asset.certificationAlertState === 'expired' ||
                        asset.certificationAlertState === 'expiring_soon';
                      return (
                        <tr key={asset.id} className="align-top hover:bg-slate-50/70">
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-brand-navy">
                              {asset.asset_code} &mdash; {asset.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {EQUIPMENT_CATEGORY_LABELS[asset.category]}
                              {asset.make || asset.model
                                ? ` · ${[asset.make, asset.model].filter(Boolean).join(' ')}`
                                : ''}
                            </p>
                            {asset.serial_number || asset.registration_number ? (
                              <p className="text-[11px] text-slate-400">
                                {asset.serial_number ? `S/N: ${asset.serial_number}` : ''}
                                {asset.serial_number && asset.registration_number ? ' · ' : ''}
                                {asset.registration_number ? `Reg: ${asset.registration_number}` : ''}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${equipmentStatusBadgeClass(
                                  asset.status
                                )}`}
                              >
                                {EQUIPMENT_STATUS_LABELS[asset.status]}
                              </span>
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${equipmentConditionBadgeClass(
                                  asset.condition
                                )}`}
                              >
                                {EQUIPMENT_CONDITION_LABELS[asset.condition]}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-xs">
                            {asset.status === 'assigned' ? (
                              <div className="space-y-0.5">
                                <p className="font-medium text-slate-800">
                                  {asset.currentProjectCode
                                    ? `${asset.currentProjectCode} · ${asset.currentProjectName ?? ''}`
                                    : asset.custodianName ?? 'Assigned'}
                                </p>
                                {asset.custodianName && asset.currentProjectCode ? (
                                  <p className="text-slate-500">Custodian: {asset.custodianName}</p>
                                ) : null}
                                {asset.expectedReturnDate ? (
                                  <p
                                    className={
                                      activeAsn?.isOverdue
                                        ? 'font-semibold text-red-700'
                                        : 'text-slate-500'
                                    }
                                  >
                                    Due: {formatDateDisplay(asset.expectedReturnDate)}
                                    {activeAsn?.isOverdue ? ' (Overdue)' : ''}
                                  </p>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-slate-600">{asset.home_location || '—'}</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-xs font-medium text-slate-700">
                            {formatMeterValue(asset.meter_reading, asset.meter_unit)}
                          </td>
                          <td className="py-3 pr-3 text-xs">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${serviceAlertBadgeClass(
                                  asset.serviceAlertState
                                )}`}
                              >
                                {SERVICE_ALERT_LABELS[asset.serviceAlertState]}
                              </span>
                              {asset.next_service_due_date ? (
                                <span className="text-[11px] text-slate-500">
                                  Next: {formatDateDisplay(asset.next_service_due_date)}
                                </span>
                              ) : null}
                              {showCompliance ? (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {asset.insuranceAlertState === 'expired' ||
                                  asset.insuranceAlertState === 'expiring_soon' ? (
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${complianceAlertBadgeClass(
                                        asset.insuranceAlertState
                                      )}`}
                                    >
                                      Ins: {COMPLIANCE_ALERT_LABELS[asset.insuranceAlertState]}
                                    </span>
                                  ) : null}
                                  {asset.certificationAlertState === 'expired' ||
                                  asset.certificationAlertState === 'expiring_soon' ? (
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${complianceAlertBadgeClass(
                                        asset.certificationAlertState
                                      )}`}
                                    >
                                      Cert: {COMPLIANCE_ALERT_LABELS[asset.certificationAlertState]}
                                    </span>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-right text-xs">
                            <p className="font-semibold text-slate-800">
                              {formatNgn(asset.totalMaintenanceCostNgn)}
                            </p>
                            {asset.openMaintenanceCount > 0 ? (
                              <p className="text-amber-700">
                                {asset.openMaintenanceCount} open
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex flex-wrap justify-end gap-1">
                              {asset.is_active && asset.status === 'available' ? (
                                <button
                                  type="button"
                                  onClick={() => openCheckoutModal(asset)}
                                  title="Check out to site"
                                  className="rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                                >
                                  Out
                                </button>
                              ) : null}
                              {activeAsn ? (
                                <button
                                  type="button"
                                  onClick={() => openCheckinModal(activeAsn)}
                                  title="Check in from site"
                                  className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  In
                                </button>
                              ) : null}
                              {asset.meter_unit !== 'none' ? (
                                <button
                                  type="button"
                                  onClick={() => openMeterModal(asset)}
                                  title="Update meter reading"
                                  className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                >
                                  <Gauge className="size-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                              {!asset.purchase_transaction_id ||
                              asset.purchaseTxStatus === 'voided' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpenseTarget({
                                      kind: 'purchase',
                                      mode: 'create',
                                      asset,
                                    })
                                  }
                                  title="Post purchase cost to Finance"
                                  className="inline-flex items-center gap-1 rounded border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-800 hover:bg-purple-100"
                                >
                                  <EqBanknoteIcon className="size-3" aria-hidden="true" />
                                  Post
                                </button>
                              ) : asset.purchaseTxStatus &&
                                asset.purchaseTxStatus !== 'paid' &&
                                canRecordExpense ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpenseTarget({
                                      kind: 'purchase',
                                      mode: 'settle',
                                      asset,
                                    })
                                  }
                                  title={`Settle ${asset.purchaseTxCode ?? 'purchase transaction'} as paid`}
                                  className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                >
                                  <EqBanknoteIcon className="size-3" aria-hidden="true" />
                                  Pay
                                </button>
                              ) : asset.purchaseTxCode ? (
                                <EqLink
                                  href={`/portal/finance?tab=ledger&q=${encodeURIComponent(asset.purchaseTxCode)}`}
                                  title={`View ${asset.purchaseTxCode} in Finance`}
                                  className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  {asset.purchaseTxCode}
                                </EqLink>
                              ) : asset.purchase_transaction_id ? (
                                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold text-slate-700">
                                  Posted
                                </span>
                              ) : null}
                              {asset.status !== 'disposed' ? (
                                <button
                                  type="button"
                                  onClick={() => openMaintModal(asset)}
                                  title="Log maintenance"
                                  className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                >
                                  <Wrench className="size-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                              {asset.status !== 'assigned' &&
                              ((asset.status !== 'retired' && asset.status !== 'disposed') ||
                                isCeo) ? (
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(asset)}
                                  title="Update status"
                                  className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                >
                                  <RotateCcw className="size-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => openEditAssetModal(asset)}
                                title="Edit asset metadata"
                                className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <Edit2 className="size-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryAsset(asset)}
                                title="View asset history"
                                className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <History className="size-3.5" aria-hidden="true" />
                              </button>
                              <Link
                                href={`/portal/equipment/${asset.id}/print`}
                                title="Printable A4 Asset Sheet"
                                className="rounded border border-slate-200 bg-white p-1.5 text-brand-navy hover:bg-slate-100"
                              >
                                <Printer className="size-3.5" aria-hidden="true" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 2: ASSIGNMENTS */}
      {tab === 'assignments' ? (
        <Card className="border-border">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="relative md:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={asnSearch}
                  onChange={(e) => setAsnSearch(e.target.value)}
                  placeholder="Search assignment code, asset, project, custodian, site..."
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={asnStatusFilter}
                onChange={(e) =>
                  setAsnStatusFilter(
                    e.target.value as 'all' | 'active' | 'overdue' | 'returned' | 'cancelled'
                  )
                }
                className={INPUT_CLASS}
                aria-label="Filter assignments by status"
              >
                <option value="all">All Assignments</option>
                <option value="active">Checked Out (Active)</option>
                <option value="overdue">Overdue Returns Only</option>
                <option value="returned">Returned</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filteredAssignments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                No equipment assignments match your current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 pr-3">Code &amp; Asset</th>
                      <th className="py-2.5 pr-3">Project / Custodian</th>
                      <th className="py-2.5 pr-3">Dates</th>
                      <th className="py-2.5 pr-3">Meter (Out / In)</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssignments.map((asn) => (
                      <tr key={asn.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-brand-navy">{asn.assignment_code}</p>
                          <p className="text-xs text-slate-600">
                            {asn.assetCode ?? '—'} &mdash; {asn.assetName ?? 'Asset'}
                          </p>
                          {asn.purpose ? (
                            <p className="mt-0.5 text-[11px] text-slate-400">{asn.purpose}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs">
                          <p className="font-medium text-slate-800">
                            {asn.projectCode
                              ? `${asn.projectCode} · ${asn.projectName ?? ''}`
                              : 'No project linked'}
                          </p>
                          {asn.custodian_name ? (
                            <p className="text-slate-600">Custodian: {asn.custodian_name}</p>
                          ) : null}
                          {asn.site_location ? (
                            <p className="text-slate-500">Site: {asn.site_location}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600">
                          <p>Out: {formatDateDisplay(asn.checked_out_date)}</p>
                          <p
                            className={
                              asn.isOverdue ? 'font-semibold text-red-700' : 'text-slate-500'
                            }
                          >
                            Expected: {formatDateDisplay(asn.expected_return_date)}
                            {asn.isOverdue ? ' (Overdue)' : ''}
                          </p>
                          {asn.returned_date ? (
                            <p className="text-emerald-700">
                              Returned: {formatDateDisplay(asn.returned_date)}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-700">
                          <p>Out: {formatMeterValue(asn.checkout_meter, asn.assetMeterUnit)}</p>
                          <p className="text-slate-500">
                            In: {formatMeterValue(asn.return_meter, asn.assetMeterUnit)}
                          </p>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${assignmentStatusBadgeClass(
                              asn.status
                            )}`}
                          >
                            {ASSIGNMENT_STATUS_LABELS[asn.status]}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Cond: {EQUIPMENT_CONDITION_LABELS[asn.checkout_condition]}
                            {asn.return_condition
                              ? ` → ${EQUIPMENT_CONDITION_LABELS[asn.return_condition]}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 text-right">
                          {asn.status === 'active' ? (
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openCheckinModal(asn)}
                                className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                              >
                                Check In
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openCancelModal('assignment', asn.id, asn.assignment_code)
                                }
                                title="Cancel assignment"
                                className="rounded border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                              >
                                <XCircle className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Closed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 3: MAINTENANCE LOGS */}
      {tab === 'maintenance' ? (
        <Card className="border-border">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={maintSearch}
                  onChange={(e) => setMaintSearch(e.target.value)}
                  placeholder="Search log code, title, asset, vendor, technician, TX code..."
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={maintStatusFilter}
                onChange={(e) =>
                  setMaintStatusFilter(e.target.value as 'all' | MaintenanceStatus)
                }
                className={INPUT_CLASS}
                aria-label="Filter maintenance by status"
              >
                <option value="all">All Statuses</option>
                <option value="scheduled">Scheduled</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={maintTypeFilter}
                onChange={(e) => setMaintTypeFilter(e.target.value as 'all' | MaintenanceType)}
                className={INPUT_CLASS}
                aria-label="Filter maintenance by type"
              >
                <option value="all">All Types</option>
                {MAINTENANCE_TYPE_VALUES.map((t) => (
                  <option key={t} value={t}>
                    {MAINTENANCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            {filteredMaintenance.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                No maintenance logs match your current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 pr-3">Log &amp; Asset</th>
                      <th className="py-2.5 pr-3">Type &amp; Status</th>
                      <th className="py-2.5 pr-3">Vendor / Tech</th>
                      <th className="py-2.5 pr-3">Dates</th>
                      <th className="py-2.5 pr-3 text-right">Est. / Actual Cost</th>
                      <th className="py-2.5 pr-3">Finance Link</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMaintenance.map((log) => (
                      <tr key={log.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-brand-navy">
                            {log.maintenance_code} &mdash; {log.title}
                          </p>
                          <p className="text-xs text-slate-600">
                            {log.assetCode ?? '—'} &mdash; {log.assetName ?? 'Asset'}
                          </p>
                          {log.parts_replaced ? (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Parts: {log.parts_replaced}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${maintenanceTypeBadgeClass(
                                log.maintenance_type
                              )}`}
                            >
                              {MAINTENANCE_TYPE_LABELS[log.maintenance_type]}
                            </span>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${maintenanceStatusBadgeClass(
                                log.status
                              )}`}
                            >
                              {MAINTENANCE_STATUS_LABELS[log.status]}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600">
                          <p>{log.vendorName || '—'}</p>
                          {log.technician_name ? (
                            <p className="text-slate-500">Tech: {log.technician_name}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600">
                          <p>Sched: {formatDateDisplay(log.scheduled_date)}</p>
                          {log.started_date ? (
                            <p className="text-amber-700">
                              Started: {formatDateDisplay(log.started_date)}
                            </p>
                          ) : null}
                          {log.completed_date ? (
                            <p className="text-emerald-700">
                              Done: {formatDateDisplay(log.completed_date)}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-right text-xs">
                          <p className="text-slate-500">
                            Est: {formatNgn(log.estimated_cost_ngn)}
                          </p>
                          <p className="font-semibold text-slate-900">
                            Act: {formatNgn(log.actual_cost_ngn)}
                          </p>
                          {Number(log.downtime_hours ?? 0) > 0 ? (
                            <p className="text-[11px] text-slate-400">
                              {Number(log.downtime_hours)} hrs down
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-xs">
                          {log.transaction_id && log.txStatus !== 'voided' ? (
                            <div className="space-y-1">
                              {log.txCode ? (
                                <EqLink
                                  href={`/portal/finance?tab=ledger&q=${encodeURIComponent(log.txCode)}`}
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold hover:opacity-80 ${
                                    log.txStatus === 'paid'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-amber-200 bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {log.txCode}
                                </EqLink>
                              ) : (
                                <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  Posted
                                </span>
                              )}
                              {log.txPaidDate ? (
                                <p className="text-[11px] text-slate-500">
                                  Paid {formatDateDisplay(log.txPaidDate)}
                                </p>
                              ) : log.txStatus ? (
                                <p className="text-[11px] capitalize text-amber-700">
                                  {log.txStatus.replaceAll('_', ' ')}
                                </p>
                              ) : null}
                              {log.txStatus && log.txStatus !== 'paid' && canRecordExpense ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpenseTarget({
                                      kind: 'maintenance',
                                      mode: 'settle',
                                      log,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  <EqBanknoteIcon className="size-3" aria-hidden="true" />
                                  Mark Paid
                                </button>
                              ) : null}
                            </div>
                          ) : log.status !== 'cancelled' ? (
                            <div className="flex flex-col items-start gap-1">
                              {log.txStatus === 'voided' && log.txCode ? (
                                <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 line-through">
                                  {log.txCode}
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  setExpenseTarget({
                                    kind: 'maintenance',
                                    mode: 'create',
                                    log,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                <EqBanknoteIcon className="size-3" aria-hidden="true" />
                                {log.txStatus === 'voided'
                                  ? 'Re-record Expense'
                                  : 'Record Expense'}
                              </button>
                              {isCeo && !log.transaction_id ? (
                                <button
                                  type="button"
                                  onClick={() => openLinkTxModal(log)}
                                  disabled={linkableExpenses.length === 0}
                                  title={
                                    linkableExpenses.length === 0
                                      ? 'No unlinked paid expenses available'
                                      : 'Link an existing paid Finance expense'
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-brand-navy hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Link2 className="size-3" aria-hidden="true" />
                                  Link Expense
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            {log.status === 'scheduled' ? (
                              <button
                                type="button"
                                onClick={() => openStartMaintModal(log)}
                                title="Start maintenance"
                                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <Play className="size-3" aria-hidden="true" />
                                Start
                              </button>
                            ) : null}
                            {log.status === 'scheduled' || log.status === 'in_progress' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openCompleteModal(log)}
                                  className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  Complete
                                </button>
                                {!log.transaction_id ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCancelModal('maintenance', log.id, log.maintenance_code)
                                    }
                                    title="Cancel maintenance log"
                                    className="rounded border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                                  >
                                    <XCircle className="size-3.5" aria-hidden="true" />
                                  </button>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* MODAL: ADD / EDIT ASSET */}
      {assetModalOpen ? (
        <ModalShell
          title={assetForm.assetId ? `Edit Equipment — ${assetForm.assetCode}` : 'Register Equipment Asset'}
          subtitle={
            assetForm.assetId
              ? 'Lifecycle status, assignment, and meter readings are managed through dedicated actions.'
              : 'New equipment assets start in Available status.'
          }
          onClose={() => setAssetModalOpen(false)}
          maxWidthClass="max-w-3xl"
        >
          <form onSubmit={handleSaveAsset} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS} htmlFor="eq-name">
                  Asset Name *
                </label>
                <input
                  id="eq-name"
                  required
                  value={assetForm.name}
                  onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                  placeholder="e.g., Caterpillar 320D Excavator"
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-code">
                  Asset Code (optional)
                </label>
                <input
                  id="eq-code"
                  value={assetForm.assetCode}
                  onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })}
                  placeholder="Auto e.g. EQP-A1B2C3"
                  className={`${INPUT_CLASS} mt-1 uppercase`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-cat">
                  Category *
                </label>
                <select
                  id="eq-cat"
                  value={assetForm.category}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, category: e.target.value as EquipmentCategory })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CATEGORY_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-cond">
                  Condition
                </label>
                <select
                  id="eq-cond"
                  value={assetForm.condition}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, condition: e.target.value as EquipmentCondition })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CONDITION_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-year">
                  Year Manufactured
                </label>
                <input
                  id="eq-year"
                  type="number"
                  min={1950}
                  max={2100}
                  value={assetForm.yearManufactured}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, yearManufactured: e.target.value })
                  }
                  placeholder="e.g., 2023"
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-make">
                  Make
                </label>
                <input
                  id="eq-make"
                  value={assetForm.make}
                  onChange={(e) => setAssetForm({ ...assetForm, make: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-model">
                  Model
                </label>
                <input
                  id="eq-model"
                  value={assetForm.model}
                  onChange={(e) => setAssetForm({ ...assetForm, model: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-sn">
                  Serial Number
                </label>
                <input
                  id="eq-sn"
                  value={assetForm.serialNumber}
                  onChange={(e) => setAssetForm({ ...assetForm, serialNumber: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-reg">
                  Reg. / Plate No.
                </label>
                <input
                  id="eq-reg"
                  value={assetForm.registrationNumber}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, registrationNumber: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-pdate">
                  Purchase Date
                </label>
                <input
                  id="eq-pdate"
                  type="date"
                  value={assetForm.purchaseDate}
                  onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-pcost">
                  Purchase Cost (NGN)
                </label>
                <input
                  id="eq-pcost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={assetForm.purchaseCostNgn}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, purchaseCostNgn: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-vendor">
                  Supplier / Vendor
                </label>
                <select
                  id="eq-vendor"
                  value={assetForm.vendorId}
                  onChange={(e) => setAssetForm({ ...assetForm, vendorId: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">None</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-home">
                  Home Yard / Location
                </label>
                <input
                  id="eq-home"
                  value={assetForm.homeLocation}
                  onChange={(e) => setAssetForm({ ...assetForm, homeLocation: e.target.value })}
                  placeholder="e.g., Lagos Main Yard"
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4">
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-munit">
                  Usage Meter
                </label>
                <select
                  id="eq-munit"
                  value={assetForm.meterUnit}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, meterUnit: e.target.value as EquipmentMeterUnit })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_METER_UNIT_VALUES.map((u) => (
                    <option key={u} value={u}>
                      {EQUIPMENT_METER_UNIT_LABELS[u]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-mread">
                  {assetForm.assetId ? 'Current Meter (locked)' : 'Opening Meter'}
                </label>
                <input
                  id="eq-mread"
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={Boolean(assetForm.assetId) || assetForm.meterUnit === 'none'}
                  value={assetForm.meterReading}
                  onChange={(e) => setAssetForm({ ...assetForm, meterReading: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-sdate">
                  Next Service Due Date
                </label>
                <input
                  id="eq-sdate"
                  type="date"
                  value={assetForm.nextServiceDueDate}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, nextServiceDueDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-smeter">
                  Next Service Due Meter
                </label>
                <input
                  id="eq-smeter"
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={assetForm.meterUnit === 'none'}
                  value={assetForm.nextServiceDueMeter}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, nextServiceDueMeter: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-ins">
                  Insurance Expiry Date
                </label>
                <input
                  id="eq-ins"
                  type="date"
                  value={assetForm.insuranceExpiryDate}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, insuranceExpiryDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="eq-cert">
                  Certification / Inspection Expiry Date
                </label>
                <input
                  id="eq-cert"
                  type="date"
                  value={assetForm.certificationExpiryDate}
                  onChange={(e) =>
                    setAssetForm({ ...assetForm, certificationExpiryDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="eq-notes">
                Notes
              </label>
              <textarea
                id="eq-notes"
                rows={3}
                value={assetForm.notes}
                onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setAssetModalOpen(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Saving...' : assetForm.assetId ? 'Save Changes' : 'Register Asset'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {expenseTarget ? (
        <EquipmentExpenseDialog
          target={expenseTarget}
          projects={projects}
          canRecordExpense={canRecordExpense}
          todayIso={todayIso}
          onClose={() => setExpenseTarget(null)}
          onSuccess={(message) => {
            setExpenseTarget(null);
            flashOk(message);
          }}
          onError={(message) => flashErr(message)}
        />
      ) : null}

      {/* MODAL: CHECKOUT EQUIPMENT */}
      {checkoutModalOpen ? (
        <ModalShell
          title="Check Out Equipment to Site"
          subtitle="Select a project and/or custodian. Double-checkout is blocked by the database."
          onClose={() => setCheckoutModalOpen(false)}
        >
          <form onSubmit={handleCheckout} className="space-y-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="co-eq">
                Equipment Asset *
              </label>
              <select
                id="co-eq"
                required
                value={checkoutForm.equipmentId}
                onChange={(e) => {
                  const chosen = assetById.get(e.target.value);
                  setCheckoutForm({
                    ...checkoutForm,
                    equipmentId: e.target.value,
                    checkoutCondition: chosen?.condition ?? 'good',
                    checkoutMeter:
                      chosen && chosen.meter_unit !== 'none'
                        ? String(Number(chosen.meter_reading ?? 0))
                        : '',
                  });
                }}
                className={`${INPUT_CLASS} mt-1`}
              >
                <option value="">Select available asset...</option>
                {availableAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.asset_code} — {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="co-proj">
                  Project
                </label>
                <select
                  id="co-proj"
                  value={checkoutForm.projectId}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, projectId: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">No project (custodian only)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} — ` : ''}
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="co-prof">
                  Staff Custodian (optional)
                </label>
                <select
                  id="co-prof"
                  value={checkoutForm.custodianProfileId}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, custodianProfileId: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">Select staff profile...</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.roleCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="co-cname">
                  Custodian / Operator Name
                </label>
                <input
                  id="co-cname"
                  value={checkoutForm.custodianName}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, custodianName: e.target.value })
                  }
                  placeholder="Optional override or external operator"
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="co-loc">
                  Site Location
                </label>
                <input
                  id="co-loc"
                  value={checkoutForm.siteLocation}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, siteLocation: e.target.value })
                  }
                  placeholder="e.g., Bonny Terminal Jetty B"
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="co-date">
                  Checkout Date *
                </label>
                <input
                  id="co-date"
                  type="date"
                  required
                  value={checkoutForm.checkedOutDate}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, checkedOutDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="co-ret">
                  Expected Return Date
                </label>
                <input
                  id="co-ret"
                  type="date"
                  value={checkoutForm.expectedReturnDate}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, expectedReturnDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="co-cond">
                  Checkout Condition
                </label>
                <select
                  id="co-cond"
                  value={checkoutForm.checkoutCondition}
                  onChange={(e) =>
                    setCheckoutForm({
                      ...checkoutForm,
                      checkoutCondition: e.target.value as EquipmentCondition,
                    })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CONDITION_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              {checkoutAsset && checkoutAsset.meter_unit !== 'none' ? (
                <div>
                  <label className={LABEL_CLASS} htmlFor="co-meter">
                    Checkout Meter ({checkoutAsset.meter_unit})
                  </label>
                  <input
                    id="co-meter"
                    type="number"
                    step="0.01"
                    min={Number(checkoutAsset.meter_reading ?? 0)}
                    value={checkoutForm.checkoutMeter}
                    onChange={(e) =>
                      setCheckoutForm({ ...checkoutForm, checkoutMeter: e.target.value })
                    }
                    className={`${INPUT_CLASS} mt-1`}
                  />
                </div>
              ) : null}
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="co-purpose">
                Purpose
              </label>
              <input
                id="co-purpose"
                value={checkoutForm.purpose}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, purpose: e.target.value })}
                placeholder="e.g., Dredging trench excavation"
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="co-notes">
                Notes
              </label>
              <textarea
                id="co-notes"
                rows={2}
                value={checkoutForm.checkoutNotes}
                onChange={(e) =>
                  setCheckoutForm({ ...checkoutForm, checkoutNotes: e.target.value })
                }
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setCheckoutModalOpen(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Checking out...' : 'Confirm Checkout'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: CHECK IN EQUIPMENT */}
      {checkinTarget ? (
        <ModalShell
          title={`Check In — ${checkinTarget.assignment_code}`}
          subtitle={`${checkinTarget.assetCode ?? ''} ${checkinTarget.assetName ?? ''} · Checked out ${formatDateDisplay(
            checkinTarget.checked_out_date
          )}`}
          onClose={() => setCheckinTarget(null)}
        >
          <form onSubmit={handleCheckin} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="ci-date">
                  Return Date *
                </label>
                <input
                  id="ci-date"
                  type="date"
                  required
                  min={checkinTarget.checked_out_date}
                  value={checkinForm.returnedDate}
                  onChange={(e) => setCheckinForm({ ...checkinForm, returnedDate: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="ci-cond">
                  Return Condition *
                </label>
                <select
                  id="ci-cond"
                  value={checkinForm.returnCondition}
                  onChange={(e) =>
                    setCheckinForm({
                      ...checkinForm,
                      returnCondition: e.target.value as EquipmentCondition,
                    })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CONDITION_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {checkinAsset && checkinAsset.meter_unit !== 'none' ? (
                <div>
                  <label className={LABEL_CLASS} htmlFor="ci-meter">
                    Return Meter ({checkinAsset.meter_unit})
                  </label>
                  <input
                    id="ci-meter"
                    type="number"
                    step="0.01"
                    min={Math.max(
                      Number(checkinTarget.checkout_meter ?? 0),
                      Number(checkinAsset.meter_reading ?? 0)
                    )}
                    value={checkinForm.returnMeter}
                    onChange={(e) =>
                      setCheckinForm({ ...checkinForm, returnMeter: e.target.value })
                    }
                    className={`${INPUT_CLASS} mt-1`}
                  />
                </div>
              ) : null}
              <div>
                <label className={LABEL_CLASS} htmlFor="ci-home">
                  Return Yard / Location
                </label>
                <input
                  id="ci-home"
                  value={checkinForm.homeLocation}
                  onChange={(e) =>
                    setCheckinForm({ ...checkinForm, homeLocation: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={checkinForm.sendToMaintenance}
                onChange={(e) =>
                  setCheckinForm({ ...checkinForm, sendToMaintenance: e.target.checked })
                }
                className="size-4 accent-brand-navy"
              />
              Route straight to Maintenance status on return
            </label>
            {checkinForm.returnCondition === 'damaged' && !checkinForm.sendToMaintenance ? (
              <p className="text-xs text-red-700">
                Returned condition is Damaged — asset will automatically move to Out of Service.
              </p>
            ) : null}

            <div>
              <label className={LABEL_CLASS} htmlFor="ci-notes">
                Return Inspection Notes
              </label>
              <textarea
                id="ci-notes"
                rows={2}
                value={checkinForm.returnNotes}
                onChange={(e) => setCheckinForm({ ...checkinForm, returnNotes: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setCheckinTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {busy ? 'Checking in...' : 'Confirm Return'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: UPDATE STATUS */}
      {statusTarget ? (
        <ModalShell
          title={`Update Status — ${statusTarget.asset_code}`}
          subtitle={
            isCeo
              ? 'Retiring or disposing marks the asset inactive.'
              : 'Retiring, disposing, or reactivating retired assets requires CEO approval.'
          }
          onClose={() => setStatusTarget(null)}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleUpdateStatus} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="st-status">
                  New Status *
                </label>
                <select
                  id="st-status"
                  value={statusForm.status}
                  onChange={(e) =>
                    setStatusForm({ ...statusForm, status: e.target.value as EquipmentStatus })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {statusOptionsForModal.map((s) => (
                    <option key={s} value={s}>
                      {EQUIPMENT_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="st-cond">
                  Condition
                </label>
                <select
                  id="st-cond"
                  value={statusForm.condition}
                  onChange={(e) =>
                    setStatusForm({
                      ...statusForm,
                      condition: e.target.value as EquipmentCondition,
                    })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CONDITION_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="st-reason">
                Reason / Note
              </label>
              <textarea
                id="st-reason"
                rows={2}
                value={statusForm.reason}
                onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: UPDATE METER */}
      {meterTarget ? (
        <ModalShell
          title={`Update Meter — ${meterTarget.asset_code}`}
          subtitle={`Current reading: ${formatMeterValue(
            meterTarget.meter_reading,
            meterTarget.meter_unit
          )} (cannot roll back)`}
          onClose={() => setMeterTarget(null)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleUpdateMeter} className="space-y-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="mt-val">
                New Reading ({meterTarget.meter_unit}) *
              </label>
              <input
                id="mt-val"
                type="number"
                required
                step="0.01"
                min={Number(meterTarget.meter_reading ?? 0)}
                value={meterForm.meterReading}
                onChange={(e) => setMeterForm({ ...meterForm, meterReading: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="mt-note">
                Note (optional)
              </label>
              <input
                id="mt-note"
                value={meterForm.note}
                onChange={(e) => setMeterForm({ ...meterForm, note: e.target.value })}
                placeholder="e.g., Weekly yard inspection"
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setMeterTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Meter'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: CREATE MAINTENANCE LOG */}
      {maintModalOpen ? (
        <ModalShell
          title="Log Maintenance Work"
          subtitle="Schedule upcoming service or start immediately if the equipment is not currently on site."
          onClose={() => setMaintModalOpen(false)}
        >
          <form onSubmit={handleCreateMaint} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-eq">
                  Equipment Asset *
                </label>
                <select
                  id="ml-eq"
                  required
                  value={maintForm.equipmentId}
                  onChange={(e) => {
                    const nextAsset = assetById.get(e.target.value);
                    setMaintForm({
                      ...maintForm,
                      equipmentId: e.target.value,
                      startImmediately:
                        nextAsset?.status === 'assigned' ? false : maintForm.startImmediately,
                    });
                  }}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">Select asset...</option>
                  {serviceableAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.asset_code} — {a.name} ({EQUIPMENT_STATUS_LABELS[a.status]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-type">
                  Maintenance Type *
                </label>
                <select
                  id="ml-type"
                  value={maintForm.maintenanceType}
                  onChange={(e) =>
                    setMaintForm({
                      ...maintForm,
                      maintenanceType: e.target.value as MaintenanceType,
                    })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {MAINTENANCE_TYPE_VALUES.map((t) => (
                    <option key={t} value={t}>
                      {MAINTENANCE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="ml-title">
                Title / Summary *
              </label>
              <input
                id="ml-title"
                required
                minLength={3}
                value={maintForm.title}
                onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
                placeholder="e.g., 500-hour oil & hydraulic filter service"
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-vendor">
                  Service Vendor / Workshop
                </label>
                <select
                  id="ml-vendor"
                  value={maintForm.vendorId}
                  onChange={(e) => setMaintForm({ ...maintForm, vendorId: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">In-house / Unspecified</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-tech">
                  Technician Name
                </label>
                <input
                  id="ml-tech"
                  value={maintForm.technicianName}
                  onChange={(e) => setMaintForm({ ...maintForm, technicianName: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-date">
                  Scheduled Date
                </label>
                <input
                  id="ml-date"
                  type="date"
                  value={maintForm.scheduledDate}
                  onChange={(e) => setMaintForm({ ...maintForm, scheduledDate: e.target.value })}
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="ml-cost">
                  Estimated Cost (NGN)
                </label>
                <input
                  id="ml-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={maintForm.estimatedCostNgn}
                  onChange={(e) =>
                    setMaintForm({ ...maintForm, estimatedCostNgn: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <label
              className={`flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium ${
                maintSelectedAsset?.status === 'assigned'
                  ? 'text-slate-400'
                  : 'text-slate-700'
              }`}
            >
              <input
                type="checkbox"
                disabled={maintSelectedAsset?.status === 'assigned'}
                checked={maintForm.startImmediately}
                onChange={(e) =>
                  setMaintForm({ ...maintForm, startImmediately: e.target.checked })
                }
                className="size-4 accent-brand-navy"
              />
              Start immediately (moves asset to In Maintenance)
            </label>
            {maintSelectedAsset?.status === 'assigned' ? (
              <p className="text-xs text-amber-700">
                Asset is currently checked out to site. You can schedule maintenance now, or check
                it in before starting work.
              </p>
            ) : null}

            <div>
              <label className={LABEL_CLASS} htmlFor="ml-desc">
                Description
              </label>
              <textarea
                id="ml-desc"
                rows={2}
                value={maintForm.description}
                onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="ml-notes">
                Notes
              </label>
              <textarea
                id="ml-notes"
                rows={2}
                value={maintForm.notes}
                onChange={(e) => setMaintForm({ ...maintForm, notes: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setMaintModalOpen(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Logging...' : 'Create Maintenance Log'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: START MAINTENANCE */}
      {startTarget ? (
        <ModalShell
          title={`Start Maintenance — ${startTarget.maintenance_code}`}
          subtitle={`${startTarget.assetCode ?? ''} · ${startTarget.title}`}
          onClose={() => setStartTarget(null)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleStartMaint} className="space-y-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="sm-date">
                Start Date *
              </label>
              <input
                id="sm-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <p className="text-xs text-slate-500">
              Starting moves the asset to <strong>In Maintenance</strong> status (asset must not be
              checked out to site).
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStartTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {busy ? 'Starting...' : 'Start Maintenance'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: COMPLETE MAINTENANCE */}
      {completeTarget ? (
        <ModalShell
          title={`Complete Maintenance — ${completeTarget.maintenance_code}`}
          subtitle={`${completeTarget.assetCode ?? ''} · ${completeTarget.title}`}
          onClose={() => setCompleteTarget(null)}
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={handleCompleteMaint} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-date">
                  Completed Date *
                </label>
                <input
                  id="cm-date"
                  type="date"
                  required
                  value={completeForm.completedDate}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, completedDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-cost">
                  Actual Cost (NGN)
                </label>
                <input
                  id="cm-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={completeForm.actualCostNgn}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, actualCostNgn: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-down">
                  Downtime (hrs)
                </label>
                <input
                  id="cm-down"
                  type="number"
                  min={0}
                  step="0.1"
                  value={completeForm.downtimeHours}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, downtimeHours: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {completeAsset && completeAsset.meter_unit !== 'none' ? (
                <div>
                  <label className={LABEL_CLASS} htmlFor="cm-meter">
                    Meter at Service ({completeAsset.meter_unit})
                  </label>
                  <input
                    id="cm-meter"
                    type="number"
                    step="0.01"
                    min={Number(completeAsset.meter_reading ?? 0)}
                    value={completeForm.meterAtService}
                    onChange={(e) =>
                      setCompleteForm({ ...completeForm, meterAtService: e.target.value })
                    }
                    className={`${INPUT_CLASS} mt-1`}
                  />
                </div>
              ) : null}
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-nsdate">
                  Next Service Due Date
                </label>
                <input
                  id="cm-nsdate"
                  type="date"
                  value={completeForm.nextServiceDueDate}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, nextServiceDueDate: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              {completeAsset && completeAsset.meter_unit !== 'none' ? (
                <div>
                  <label className={LABEL_CLASS} htmlFor="cm-nsmeter">
                    Next Service Meter
                  </label>
                  <input
                    id="cm-nsmeter"
                    type="number"
                    min={0}
                    step="0.01"
                    value={completeForm.nextServiceDueMeter}
                    onChange={(e) =>
                      setCompleteForm({ ...completeForm, nextServiceDueMeter: e.target.value })
                    }
                    className={`${INPUT_CLASS} mt-1`}
                  />
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-inv">
                  Invoice / Job Card Ref.
                </label>
                <input
                  id="cm-inv"
                  value={completeForm.invoiceReference}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, invoiceReference: e.target.value })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="cm-cond">
                  Asset Condition After Work
                </label>
                <select
                  id="cm-cond"
                  value={completeForm.newCondition}
                  onChange={(e) =>
                    setCompleteForm({
                      ...completeForm,
                      newCondition: e.target.value as EquipmentCondition,
                    })
                  }
                  className={`${INPUT_CLASS} mt-1`}
                >
                  {EQUIPMENT_CONDITION_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {EQUIPMENT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="cm-parts">
                Parts Replaced
              </label>
              <input
                id="cm-parts"
                value={completeForm.partsReplaced}
                onChange={(e) =>
                  setCompleteForm({ ...completeForm, partsReplaced: e.target.value })
                }
                placeholder="e.g., Fuel filter, oil filter, V-belt"
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            {completeAsset &&
            (completeAsset.status === 'in_maintenance' ||
              completeAsset.status === 'out_of_service') ? (
              <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={completeForm.restoreAvailable}
                  onChange={(e) =>
                    setCompleteForm({ ...completeForm, restoreAvailable: e.target.checked })
                  }
                  className="size-4 accent-brand-navy"
                />
                Restore asset to Available (if no other maintenance is in progress)
              </label>
            ) : null}

            {canRecordExpense && !completeTarget.transaction_id ? (
              <div className="space-y-3 rounded-lg border border-brand-gold/50 bg-brand-gold-soft/30 p-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-brand-navy">
                  <input
                    type="checkbox"
                    checked={completeForm.recordExpense}
                    onChange={(e) =>
                      setCompleteForm({ ...completeForm, recordExpense: e.target.checked })
                    }
                    className="size-4 accent-brand-navy"
                  />
                  Record as paid expense in Finance (Equipment &amp; Fuel)
                </label>
                {completeForm.recordExpense ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLASS} htmlFor="cm-pm">
                        Payment Method *
                      </label>
                      <select
                        id="cm-pm"
                        value={completeForm.paymentMethod}
                        onChange={(e) =>
                          setCompleteForm({
                            ...completeForm,
                            paymentMethod: e.target.value as PaymentMethod,
                          })
                        }
                        className={`${INPUT_CLASS} mt-1`}
                      >
                        {PAYMENT_METHOD_VALUES.map((m) => (
                          <option key={m} value={m}>
                            {PAYMENT_METHOD_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS} htmlFor="cm-pref">
                        Payment Reference
                      </label>
                      <input
                        id="cm-pref"
                        value={completeForm.paymentReference}
                        onChange={(e) =>
                          setCompleteForm({ ...completeForm, paymentReference: e.target.value })
                        }
                        placeholder="Bank transfer / receipt ref"
                        className={`${INPUT_CLASS} mt-1`}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <label className={LABEL_CLASS} htmlFor="cm-notes">
                Completion Notes
              </label>
              <textarea
                id="cm-notes"
                rows={2}
                value={completeForm.notes}
                onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {busy ? 'Completing...' : 'Complete Maintenance'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: CANCEL ASSIGNMENT / MAINTENANCE */}
      {cancelTarget ? (
        <ModalShell
          title={`Cancel ${cancelTarget.kind === 'assignment' ? 'Assignment' : 'Maintenance'} — ${cancelTarget.code}`}
          subtitle="Provide a clear reason (recorded permanently in the asset audit trail)."
          onClose={() => setCancelTarget(null)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="cx-reason">
                Reason *
              </label>
              <textarea
                id="cx-reason"
                required
                minLength={3}
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep Record
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busy ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: LINK EXISTING FINANCE EXPENSE (CEO ONLY) */}
      {linkTxTarget ? (
        <ModalShell
          title={`Link Finance Expense — ${linkTxTarget.maintenance_code}`}
          subtitle="Only unallocated, settled (paid) expense transactions can be linked."
          onClose={() => setLinkTxTarget(null)}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleLinkTx} className="space-y-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="lk-tx">
                Settled Expense Transaction *
              </label>
              <select
                id="lk-tx"
                required
                value={linkTxForm.transactionId}
                onChange={(e) => setLinkTxForm({ ...linkTxForm, transactionId: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              >
                <option value="">Select transaction...</option>
                {linkableExpenses.map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {tx.txCode} — {formatNgn(tx.amountNgn)} — {tx.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="lk-note">
                Audit Note (optional)
              </label>
              <input
                id="lk-note"
                value={linkTxForm.note}
                onChange={(e) => setLinkTxForm({ ...linkTxForm, note: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setLinkTxTarget(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90 disabled:opacity-50"
              >
                {busy ? 'Linking...' : 'Link Expense'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {/* MODAL: ASSET HISTORY */}
      {historyAsset ? (
        <ModalShell
          title={`Audit History — ${historyAsset.asset_code}`}
          subtitle={historyAsset.name}
          onClose={() => setHistoryAsset(null)}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">
                Status:{' '}
                <strong className="text-slate-900">
                  {EQUIPMENT_STATUS_LABELS[historyAsset.status]}
                </strong>{' '}
                &middot; Meter:{' '}
                <strong className="text-slate-900">
                  {formatMeterValue(historyAsset.meter_reading, historyAsset.meter_unit)}
                </strong>
              </span>
              <Link
                href={`/portal/equipment/${historyAsset.id}/print`}
                className="inline-flex items-center gap-1 font-semibold text-brand-navy hover:underline"
              >
                <Printer className="size-3.5" aria-hidden="true" />
                Printable A4 Sheet
              </Link>
            </div>

            {historyForSelected.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No history events recorded yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {historyForSelected.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs"
                  >
                    <p className="font-medium text-slate-800">{item.summary}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {item.actorName} &middot; {formatTimestampWat(item.created_at)} &middot;{' '}
                      <span className="uppercase tracking-wide text-slate-400">
                        {item.event_type.replaceAll('_', ' ')}
                      </span>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </ModalShell>
      ) : null}
    </div>
  );
}