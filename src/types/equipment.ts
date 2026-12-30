export type EquipmentCategory =
  | 'heavy_plant'
  | 'marine_vessel'
  | 'lifting_crane'
  | 'earthmoving'
  | 'power_generator'
  | 'pumping_dewatering'
  | 'welding_fabrication'
  | 'compaction_concrete'
  | 'vehicles_transport'
  | 'survey_testing'
  | 'tools_handheld'
  | 'other';

export type EquipmentStatus =
  | 'available'
  | 'assigned'
  | 'in_maintenance'
  | 'out_of_service'
  | 'retired'
  | 'disposed';

export type EquipmentCondition =
  | 'excellent'
  | 'good'
  | 'fair'
  | 'poor'
  | 'damaged';

export type EquipmentMeterUnit = 'hours' | 'km' | 'none';

export type EquipmentAssignmentStatus = 'active' | 'returned' | 'cancelled';

export type MaintenanceType =
  | 'preventive'
  | 'corrective'
  | 'inspection_certification'
  | 'overhaul'
  | 'calibration'
  | 'breakdown';

export type MaintenanceStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type ServiceAlertState = 'overdue' | 'due_soon' | 'ok' | 'none';

export type ComplianceAlertState = 'expired' | 'expiring_soon' | 'valid' | 'none';

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  heavy_plant: 'Heavy Plant & Machinery',
  marine_vessel: 'Marine Vessel / Barge',
  lifting_crane: 'Lifting & Crane',
  earthmoving: 'Earthmoving',
  power_generator: 'Power Generator',
  pumping_dewatering: 'Pumping & Dewatering',
  welding_fabrication: 'Welding & Fabrication',
  compaction_concrete: 'Compaction & Concrete',
  vehicles_transport: 'Vehicles & Transport',
  survey_testing: 'Survey & Testing',
  tools_handheld: 'Handheld Tools',
  other: 'Other',
};

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  available: 'Available',
  assigned: 'Assigned to Site',
  in_maintenance: 'In Maintenance',
  out_of_service: 'Out of Service',
  retired: 'Retired',
  disposed: 'Disposed',
};

export const EQUIPMENT_CONDITION_LABELS: Record<EquipmentCondition, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
  damaged: 'Damaged',
};

export const EQUIPMENT_METER_UNIT_LABELS: Record<EquipmentMeterUnit, string> = {
  hours: 'Engine Hours (hrs)',
  km: 'Odometer (km)',
  none: 'No Meter',
};

export const ASSIGNMENT_STATUS_LABELS: Record<EquipmentAssignmentStatus, string> = {
  active: 'Checked Out',
  returned: 'Returned',
  cancelled: 'Cancelled',
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  preventive: 'Preventive Service',
  corrective: 'Corrective Repair',
  inspection_certification: 'Inspection / Certification',
  overhaul: 'Major Overhaul',
  calibration: 'Calibration',
  breakdown: 'Emergency Breakdown',
};

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export interface EquipmentAssetRow {
  id: string;
  asset_code: string;
  name: string;
  category: EquipmentCategory;
  make: string | null;
  model: string | null;
  serial_number: string | null;
  registration_number: string | null;
  year_manufactured: number | null;
  purchase_date: string | null;
  purchase_cost_ngn: number | string;
  purchase_transaction_id?: string | null;
  vendor_id: string | null;
  status: EquipmentStatus;
  condition: EquipmentCondition;
  home_location: string | null;
  current_project_id: string | null;
  assigned_to_profile_id: string | null;
  meter_unit: EquipmentMeterUnit;
  meter_reading: number | string;
  last_service_date: string | null;
  last_service_meter: number | string | null;
  next_service_due_date: string | null;
  next_service_due_meter: number | string | null;
  insurance_expiry_date: string | null;
  certification_expiry_date: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface EquipmentAssignmentRow {
  id: string;
  assignment_code: string;
  equipment_id: string;
  project_id: string | null;
  custodian_profile_id: string | null;
  custodian_name: string | null;
  site_location: string | null;
  checked_out_date: string;
  expected_return_date: string | null;
  returned_date: string | null;
  checkout_condition: EquipmentCondition;
  return_condition: EquipmentCondition | null;
  checkout_meter: number | string | null;
  return_meter: number | string | null;
  purpose: string | null;
  checkout_notes: string | null;
  return_notes: string | null;
  mobilization_cost_ngn?: number | string;
  transaction_id?: string | null;
  status: EquipmentAssignmentStatus;
  checked_out_by: string;
  checked_in_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EquipmentMaintenanceLogRow {
  id: string;
  maintenance_code: string;
  equipment_id: string;
  maintenance_type: MaintenanceType;
  status: MaintenanceStatus;
  title: string;
  description: string | null;
  vendor_id: string | null;
  technician_name: string | null;
  scheduled_date: string | null;
  started_date: string | null;
  completed_date: string | null;
  meter_at_service: number | string | null;
  next_service_due_date: string | null;
  next_service_due_meter: number | string | null;
  estimated_cost_ngn: number | string;
  actual_cost_ngn: number | string;
  downtime_hours: number | string;
  parts_replaced: string | null;
  transaction_id: string | null;
  invoice_reference: string | null;
  notes: string | null;
  created_by: string;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EquipmentHistoryRow {
  id: string;
  equipment_id: string;
  event_type: string;
  summary: string;
  metadata: Record<string, unknown>;
  actor_id: string;
  created_at: string;
}

export interface EquipmentAssetView extends EquipmentAssetRow {
  currentProjectCode: string | null;
  currentProjectName: string | null;
  custodianName: string | null;
  vendorName: string | null;
  activeAssignmentId: string | null;
  activeAssignmentCode: string | null;
  expectedReturnDate: string | null;
  serviceAlertState: ServiceAlertState;
  insuranceAlertState: ComplianceAlertState;
  certificationAlertState: ComplianceAlertState;
  openMaintenanceCount: number;
  totalMaintenanceCostNgn: number;
  purchaseTxCode?: string | null;
  purchaseTxStatus?: string | null;
  purchaseTxPaidDate?: string | null;
}

export interface EquipmentAssignmentView extends EquipmentAssignmentRow {
  assetCode: string | null;
  assetName: string | null;
  assetMeterUnit: EquipmentMeterUnit;
  projectCode: string | null;
  projectName: string | null;
  checkedOutByName: string;
  checkedInByName: string | null;
  isOverdue: boolean;
  txCode?: string | null;
  txStatus?: string | null;
}

export interface EquipmentMaintenanceLogView extends EquipmentMaintenanceLogRow {
  assetCode: string | null;
  assetName: string | null;
  assetMeterUnit: EquipmentMeterUnit;
  vendorName: string | null;
  txCode: string | null;
  txStatus?: string | null;
  txPaidDate: string | null;
  creatorName: string;
  completedByName: string | null;
}