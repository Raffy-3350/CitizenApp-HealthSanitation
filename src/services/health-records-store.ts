import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';

export type HealthTransactionIcon = keyof typeof Ionicons.glyphMap;

export type HealthCategory =
  | 'APPOINTMENT'
  | 'SANITATION PERMIT'
  | 'WASTEWATER SERVICE'
  | 'IMMUNIZATION RECORD'
  | 'FILED REPORT';

export interface HealthTransaction {
  id: string;
  category: HealthCategory | string;
  title: string;
  status: string;
  statusColor: string;
  qrId: string;
  description: string;
  address: string;
  fee: string;
  color: string;
  icon: HealthTransactionIcon;
  actionLabel: string;
  certificateTitle: string;
  certificateLabel: string;
  certificateSubject: string;
  certificateType: string;
  certificateHint: string;
  certificateStatusLabel: string;
  certificateDateLabel: string;
  certificateDate: string;
}

export const INITIAL_HEALTH_RECORDS: HealthTransaction[] = [
  {
    id: 'TXN-78210',
    category: 'SANITATION PERMIT',
    title: 'Barangay Sanitary Permit',
    status: 'Under Review',
    statusColor: '#D97706',
    qrId: 'QR-8031-94',
    description: 'Application submitted for food stall renewal',
    address: 'Unit 12, Caloocan Market Stall',
    fee: '₱1,200.00',
    color: '#3B82F6',
    icon: 'document-text-outline',
    actionLabel: 'View Permit Certificate',
    certificateTitle: 'Sanitation Permit Certificate',
    certificateLabel: 'CITY HEALTH OFFICE OFFICIAL PERMIT',
    certificateSubject: "Pedro's Fresh Eatery",
    certificateType: 'Food Establishment (Eatery)',
    certificateHint: 'Present this QR code to City Health Inspection officers for digital verification',
    certificateStatusLabel: 'Permit Status',
    certificateDateLabel: 'Issued Date',
    certificateDate: 'July 15, 2026',
  },
  {
    id: 'TXN-78211',
    category: 'APPOINTMENT',
    title: 'Health Consultation',
    status: 'Verified',
    statusColor: '#059669',
    qrId: 'QR-8032-17',
    description: 'Medical consultation approved by health center',
    address: 'Barangay 171 Health Center',
    fee: '₱0.00',
    color: '#10B981',
    icon: 'calendar-outline',
    actionLabel: 'View Appointment Details',
    certificateTitle: 'Health Appointment Record',
    certificateLabel: 'CITY HEALTH OFFICE APPOINTMENT',
    certificateSubject: 'Health Consultation',
    certificateType: 'Barangay 171 Health Center',
    certificateHint: 'Present this appointment QR code when checking in at the health center',
    certificateStatusLabel: 'Appointment Status',
    certificateDateLabel: 'Location',
    certificateDate: 'Barangay 171 Health Center',
  },
  {
    id: 'TXN-78212',
    category: 'WASTEWATER SERVICE',
    title: 'Sewer Line Inspection',
    status: 'Verified',
    statusColor: '#059669',
    qrId: 'QR-8033-58',
    description: 'Inspection passed and service scheduled',
    address: '202 P. Dela Cruz St.',
    fee: '₱980.00',
    color: '#8B5CF6',
    icon: 'water-outline',
    actionLabel: 'View Service Receipt',
    certificateTitle: 'Wastewater Service Receipt',
    certificateLabel: 'CITY SANITATION SERVICE RECORD',
    certificateSubject: 'Sewer Line Inspection',
    certificateType: 'Wastewater Service',
    certificateHint: 'Present this QR code to the sanitation service team for verification',
    certificateStatusLabel: 'Service Status',
    certificateDateLabel: 'Service Address',
    certificateDate: '202 P. Dela Cruz St.',
  },
  {
    id: 'TXN-78213',
    category: 'IMMUNIZATION RECORD',
    title: 'Child Vaccination Record',
    status: 'Expired',
    statusColor: '#D97706',
    qrId: 'QR-8034-66',
    description: 'Vaccination certificate needs renewal',
    address: 'Caloocan Health Unit 3',
    fee: '₱0.00',
    color: '#F59E0B',
    icon: 'medkit-outline',
    actionLabel: 'View Immunization Record',
    certificateTitle: 'Immunization Record',
    certificateLabel: 'CITY HEALTH OFFICE VACCINE RECORD',
    certificateSubject: 'Child Vaccination Record',
    certificateType: 'Caloocan Health Unit 3',
    certificateHint: 'Present this QR code to the health unit to verify the immunization record',
    certificateStatusLabel: 'Record Status',
    certificateDateLabel: 'Health Unit',
    certificateDate: 'Caloocan Health Unit 3',
  },
  {
    id: 'TXN-78214',
    category: 'FILED REPORT',
    title: 'Drainage Complaint Report',
    status: 'Under Review',
    statusColor: '#D97706',
    qrId: 'QR-8035-81',
    description: 'Submitted to public works and sanitation team',
    address: 'R. Mapa Avenue, Zone 8',
    fee: '₱0.00',
    color: '#EF4444',
    icon: 'flag-outline',
    actionLabel: 'View Filed Report',
    certificateTitle: 'Filed Report Details',
    certificateLabel: 'CIVENTRAL COMMUNITY REPORT',
    certificateSubject: 'Drainage Complaint Report',
    certificateType: 'Public Works and Sanitation Team',
    certificateHint: 'Present this QR code when following up with the assigned response team',
    certificateStatusLabel: 'Report Status',
    certificateDateLabel: 'Report Location',
    certificateDate: 'R. Mapa Avenue, Zone 8',
  },
  {
    id: 'TXN-78215',
    category: 'SANITATION PERMIT',
    title: 'Food Stall Permit',
    status: 'Verified',
    statusColor: '#059669',
    qrId: 'QR-8036-92',
    description: 'Permit validated and QR certificate issued',
    address: 'Caloocan Public Market',
    fee: '₱1,500.00',
    color: '#2563EB',
    icon: 'document-text-outline',
    actionLabel: 'View Permit Certificate',
    certificateTitle: 'Sanitation Permit Certificate',
    certificateLabel: 'CITY HEALTH OFFICE OFFICIAL PERMIT',
    certificateSubject: 'Food Stall Permit',
    certificateType: 'Caloocan Public Market',
    certificateHint: 'Present this QR code to City Health Inspection officers for digital verification',
    certificateStatusLabel: 'Permit Status',
    certificateDateLabel: 'Issued Date',
    certificateDate: 'July 20, 2026',
  },
];

let recordsState: HealthTransaction[] = [...INITIAL_HEALTH_RECORDS];
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export interface NewHealthRecordInput {
  category: HealthCategory;
  title: string;
  description: string;
  address: string;
  fee?: string;
  status?: string;
  certificateSubject?: string;
  certificateType?: string;
  certificateDate?: string;
}

const CATEGORY_DEFAULTS: Record<
  HealthCategory,
  {
    color: string;
    icon: HealthTransactionIcon;
    actionLabel: string;
    certificateTitle: string;
    certificateLabel: string;
    certificateHint: string;
    certificateStatusLabel: string;
    certificateDateLabel: string;
  }
> = {
  APPOINTMENT: {
    color: '#10B981',
    icon: 'calendar-outline',
    actionLabel: 'View Appointment Details',
    certificateTitle: 'Health Appointment Record',
    certificateLabel: 'CALOOCAN CITY HEALTH APPOINTMENT',
    certificateHint: 'Present this appointment QR code when checking in at the health center',
    certificateStatusLabel: 'Appointment Status',
    certificateDateLabel: 'Scheduled Date',
  },
  'SANITATION PERMIT': {
    color: '#3B82F6',
    icon: 'document-text-outline',
    actionLabel: 'View Permit Certificate',
    certificateTitle: 'Sanitation Permit Certificate',
    certificateLabel: 'CALOOCAN CITY HEALTH OFFICE PERMIT',
    certificateHint: 'Present this QR code to City Health Inspection officers for digital verification',
    certificateStatusLabel: 'Permit Status',
    certificateDateLabel: 'Submitted Date',
  },
  'WASTEWATER SERVICE': {
    color: '#8B5CF6',
    icon: 'water-outline',
    actionLabel: 'View Service Receipt',
    certificateTitle: 'Wastewater Service Receipt',
    certificateLabel: 'CALOOCAN SANITATION SERVICE RECORD',
    certificateHint: 'Present this QR code to the sanitation service team for verification',
    certificateStatusLabel: 'Service Status',
    certificateDateLabel: 'Service Address',
  },
  'IMMUNIZATION RECORD': {
    color: '#F59E0B',
    icon: 'medkit-outline',
    actionLabel: 'View Immunization Record',
    certificateTitle: 'Immunization Record',
    certificateLabel: 'CALOOCAN CITY HEALTH VACCINE RECORD',
    certificateHint: 'Present this QR code to the health unit to verify the immunization record',
    certificateStatusLabel: 'Record Status',
    certificateDateLabel: 'Health Unit',
  },
  'FILED REPORT': {
    color: '#EF4444',
    icon: 'flag-outline',
    actionLabel: 'View Filed Report',
    certificateTitle: 'Filed Report Details',
    certificateLabel: 'CALOOCAN COMMUNITY HEALTH REPORT',
    certificateHint: 'Present this QR code when following up with the assigned response team',
    certificateStatusLabel: 'Report Status',
    certificateDateLabel: 'Report Location',
  },
};

export function addHealthRecord(input: NewHealthRecordInput): HealthTransaction {
  const num = 78220 + recordsState.length;
  const qrSuffix = String(10 + recordsState.length).padStart(2, '0');
  const defaults = CATEGORY_DEFAULTS[input.category];
  const dateLabel =
    input.certificateDate ||
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const newRecord: HealthTransaction = {
    id: `TXN-${num}`,
    category: input.category,
    title: input.title,
    status: input.status || 'Under Review',
    statusColor: '#D97706',
    qrId: `QR-80${qrSuffix}-${Math.floor(10 + Math.random() * 89)}`,
    description: input.description,
    address: input.address || 'Caloocan City',
    fee: input.fee || '₱0.00',
    color: defaults.color,
    icon: defaults.icon,
    actionLabel: defaults.actionLabel,
    certificateTitle: defaults.certificateTitle,
    certificateLabel: defaults.certificateLabel,
    certificateSubject: input.certificateSubject || input.title,
    certificateType: input.certificateType || input.address || 'Caloocan City Health',
    certificateHint: defaults.certificateHint,
    certificateStatusLabel: defaults.certificateStatusLabel,
    certificateDateLabel: defaults.certificateDateLabel,
    certificateDate: dateLabel,
  };

  recordsState = [newRecord, ...recordsState];
  notifyListeners();
  return newRecord;
}

export function getHealthRecordById(id?: string): HealthTransaction | undefined {
  if (!id) return undefined;
  return recordsState.find((item) => item.id === id);
}

export function getHealthRecordsSnapshot(): HealthTransaction[] {
  return recordsState;
}

export function useHealthRecords(): HealthTransaction[] {
  const [records, setRecords] = useState<HealthTransaction[]>(recordsState);

  useEffect(() => {
    const sync = () => setRecords([...recordsState]);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return records;
}
