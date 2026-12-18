import { CALOOCAN_BARANGAYS } from './caloocan-barangays.ts';
import { signCitizenHealthToken, verifyCitizenHealthToken } from './token.ts';

export type HealthCategory =
  | 'APPOINTMENT'
  | 'SANITATION PERMIT'
  | 'WASTEWATER SERVICE'
  | 'IMMUNIZATION RECORD'
  | 'FILED REPORT';

export interface NormalizedHealthTransaction {
  id: string;
  category: HealthCategory;
  title: string;
  status: string;
  statusColor: string;
  qrId: string;
  description: string;
  address: string;
  fee: string;
  color: string;
  icon: string;
  actionLabel: string;
  certificateTitle: string;
  certificateLabel: string;
  certificateSubject: string;
  certificateType: string;
  certificateHint: string;
  certificateStatusLabel: string;
  certificateDateLabel: string;
  certificateDate: string;
  createdAt?: string;
}

export interface VerifiedCitizenIdentity {
  citizen_user_id: number;
  full_name: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  barangay: string;
  birth_date: string;
  gender: 'Male' | 'Female' | 'Other';
  citizen_id_number?: string;
}

export interface OwnedHealthRecordsBundle {
  appointments: any[];
  permits: any[];
  serviceRequests: any[];
  wastewaterInvoices?: any[];
  maintenanceRecords?: any[];
  immunizations: any[];
  reports: any[];
}

export interface PublicHealthDataBundle {
  employees: any[];
  surveillanceCases: any[];
  announcements: any[];
  barangays?: any[];
  consultations?: any[];
  patientBarangays?: any[];
}

export interface OwnedWellnessBundle {
  children: any[];
  immunizations: any[];
  nutritionAssessments: any[];
  growthMeasurements: any[];
  announcements: any[];
}

export interface CitizenHealthRepository {
  listOwnedRecords(citizenUserId: number): Promise<OwnedHealthRecordsBundle>;
  listOwnedWellness?(citizenUserId: number): Promise<OwnedWellnessBundle>;
  listPublicData?(): Promise<PublicHealthDataBundle>;
  findOrCreatePatient(citizen: VerifiedCitizenIdentity): Promise<number>;
  findDefaultActiveEmployeeId(): Promise<number | null>;
  createAppointment(row: Record<string, any>): Promise<any>;
  createPermit(row: Record<string, any>): Promise<any>;
  createServiceRequest(row: Record<string, any>): Promise<any>;
  createWastewaterInvoice?(row: Record<string, any>): Promise<any>;
  createFiledReport(row: Record<string, any>): Promise<any>;
  createConsentLog?(row: Record<string, any>): Promise<any>;
}

export interface CitizenHealthRateLimitConfig {
  maxWritesPerWindow: number;
  windowMs: number;
}

export interface CitizenHealthDeps {
  fetchFn: typeof fetch;
  repo: CitizenHealthRepository;
  civentralApiBaseUrl: string;
  civentralCitizenApiUrl: string;
  signingSecret?: string;
  rateLimit?: CitizenHealthRateLimitConfig;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-citizen-token',
};

const writeBuckets = new Map<string, number[]>();

function checkWriteRateLimit(
  bucketKey: string,
  config?: CitizenHealthRateLimitConfig
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const maxWrites = config?.maxWritesPerWindow ?? 15;
  const windowMs = config?.windowMs ?? 60_000;
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (writeBuckets.get(bucketKey) || []).filter((t) => t > cutoff);

  if (timestamps.length >= maxWrites) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    writeBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  writeBuckets.set(bucketKey, timestamps);
  return { allowed: true };
}

function jsonResponse(
  body: Record<string, any>,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

function mapStatusDisplay(rawStatus?: string): { status: string; statusColor: string } {
  const s = String(rawStatus || 'pending').toLowerCase();
  if (['approved', 'completed', 'verified'].includes(s)) {
    return { status: 'Verified', statusColor: '#059669' };
  }
  if (['in_progress', 'in progress', 'scheduled'].includes(s)) {
    return { status: 'In Progress', statusColor: '#2563EB' };
  }
  if (['rejected', 'cancelled', 'no_show', 'declined'].includes(s)) {
    return { status: 'Rejected', statusColor: '#DC2626' };
  }
  if (s === 'expired') {
    return { status: 'Expired', statusColor: '#D97706' };
  }
  if (s === 'under_review' || s === 'under review') {
    return { status: 'Under Review', statusColor: '#D97706' };
  }
  return { status: 'Pending', statusColor: '#D97706' };
}

function formatPeso(fee: unknown): string {
  const n = typeof fee === 'number' ? fee : Number(String(fee ?? '0').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return '₱0.00';
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parsePesoNumber(fee: unknown): number {
  const n = typeof fee === 'number' ? fee : Number(String(fee ?? '0').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function normalizeDate(value?: string): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function makeCode(prefix: string): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${rand}`;
}

function mapAppointmentRow(row: any): NormalizedHealthTransaction {
  const id = String(row.appointment_id || `APT-${row.id}`);
  const { status, statusColor } = mapStatusDisplay(row.status);
  const dateStr = row.appointment_date
    ? `${row.appointment_date}${row.appointment_time ? ` ${String(row.appointment_time).slice(0, 5)}` : ''}`
    : normalizeDate(row.created_at);
  return {
    id,
    category: 'APPOINTMENT',
    title: row.service_type || 'Health Consultation',
    status,
    statusColor,
    qrId: `QR-${id}`,
    description: row.notes || 'Health center appointment request',
    address: 'Caloocan City Health Center',
    fee: '₱0.00',
    color: '#10B981',
    icon: 'calendar-outline',
    actionLabel: 'View Appointment Details',
    certificateTitle: 'Health Appointment Record',
    certificateLabel: 'CALOOCAN CITY HEALTH APPOINTMENT',
    certificateSubject: row.service_type || 'Health Consultation',
    certificateType: row.service_type || 'Health Consultation',
    certificateHint: 'Present this appointment QR code when checking in at the health center',
    certificateStatusLabel: 'Appointment Status',
    certificateDateLabel: 'Scheduled Date',
    certificateDate: dateStr,
    createdAt: row.created_at,
  };
}

function mapPermitRow(row: any): NormalizedHealthTransaction {
  const id = String(row.permit_id || `PRM-${row.id}`);
  const { status, statusColor } = mapStatusDisplay(row.status);
  const title = row.business_name || row.applicant || 'Sanitation Permit';
  const feeDisplay = formatPeso(row.fee);
  const isPaid = row.paid === true || String(row.paid).toLowerCase() === 'true';
  const orRef = String(row.payment_reference || '').trim();
  const certificateHint = isPaid
    ? `Paid via City Treasury (${id}${orRef ? ` • OR# ${orRef}` : ''}) — Present QR code to City Health Inspection officers`
    : `Order of Payment ${id} (${feeDisplay}) — Pay at City Treasury (revenue.civentral.tech) or City Hall Cashier`;
  return {
    id,
    category: 'SANITATION PERMIT',
    title,
    status,
    statusColor,
    qrId: `QR-${id}`,
    description: row.notes || `${row.business_type || 'Establishment'} sanitation permit application`,
    address: row.address || 'Caloocan City',
    fee: feeDisplay,
    color: '#3B82F6',
    icon: 'document-text-outline',
    actionLabel: isPaid ? 'View Permit Certificate' : 'View Order of Payment & QR',
    certificateTitle: 'Sanitation Permit Certificate',
    certificateLabel: 'CALOOCAN CITY HEALTH OFFICE PERMIT',
    certificateSubject: title,
    certificateType: row.business_type || 'Sanitation Permit',
    certificateHint,
    certificateStatusLabel: 'Permit Status',
    certificateDateLabel: row.approved_date ? 'Issued Date' : 'Submitted Date',
    certificateDate: row.approved_date || normalizeDate(row.created_at),
    createdAt: row.created_at,
  };
}

function resolveWastewaterFee(serviceType: string): {
  category: string;
  baseFee: number;
  tax: number;
  total: number;
} {
  const st = String(serviceType || '').trim().toLowerCase();
  const table: Array<[string, number]> = [
    ['Septic Tank Desludging (Residential)', 1500],
    ['Septic Tank Desludging (Commercial/Industrial)', 3500],
    ['Septic Tank Compliance Inspection', 800],
    ['Wastewater / Grease Trap Inspection', 800],
    ['Residential', 1500],
    ['Commercial', 3500],
    ['Industrial', 6000],
    ['Institutional (Public/LGU)', 0],
    ['LGU Public Facility Desludging', 0],
  ];
  for (const [category, base] of table) {
    if (category.toLowerCase() === st) {
      const tax = Math.round(base * 6) / 100;
      return { category, baseFee: base, tax, total: Math.round((base + tax) * 100) / 100 };
    }
  }
  if (st.includes('industrial') && !st.includes('commercial')) {
    return { category: 'Industrial', baseFee: 6000, tax: 360, total: 6360 };
  }
  if (st.includes('commercial')) {
    return {
      category: 'Septic Tank Desludging (Commercial/Industrial)',
      baseFee: 3500,
      tax: 210,
      total: 3710,
    };
  }
  if (st.includes('institutional') || st.includes('public') || st.includes('lgu')) {
    return { category: 'LGU Public Facility Desludging', baseFee: 0, tax: 0, total: 0 };
  }
  if (st.includes('grease')) {
    return { category: 'Wastewater / Grease Trap Inspection', baseFee: 800, tax: 48, total: 848 };
  }
  if (st.includes('inspection')) {
    return { category: 'Septic Tank Compliance Inspection', baseFee: 800, tax: 48, total: 848 };
  }
  return { category: 'Septic Tank Desludging (Residential)', baseFee: 1500, tax: 90, total: 1590 };
}

function mapServiceRequestRow(
  row: any,
  invoice?: any,
  maintenance?: any
): NormalizedHealthTransaction {
  const id = String(row.request_id || `WSR-${row.id}`);
  const { status, statusColor } = mapStatusDisplay(maintenance?.status || row.status);
  const serviceLabel =
    invoice?.service_type ||
    (row.service_type
      ? `${String(row.service_type).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} Service`
      : 'Wastewater Service');
  const feeDisplay =
    invoice && invoice.total_amount !== undefined && invoice.total_amount !== null
      ? formatPeso(invoice.total_amount)
      : formatPeso(resolveWastewaterFee(String(serviceLabel)).total);

  let certificateHint = `Order of Payment (${id}) — Pay at City Treasury (revenue.civentral.tech) or City Hall Cashier`;
  if (invoice) {
    const invRef = invoice.invoice_id || id;
    if (String(invoice.status || '').toLowerCase() === 'paid') {
      const orText = invoice.or_number ? ` • OR# ${invoice.or_number}` : '';
      certificateHint = `Paid via City Treasury (${invRef}${orText}) — Present QR code to sanitation crew`;
    } else {
      certificateHint = `Order of Payment ${invRef} (${feeDisplay}) — Pay at City Treasury (revenue.civentral.tech) or Cashier`;
    }
  }
  if (maintenance?.technician) {
    certificateHint += ` • Assigned: ${maintenance.technician}`;
  }

  const dispatchDate = maintenance?.scheduled_date
    ? `${maintenance.scheduled_date}${maintenance.scheduled_time ? ` ${String(maintenance.scheduled_time).slice(0, 5)}` : ''}`
    : null;

  return {
    id,
    category: 'WASTEWATER SERVICE',
    title: String(serviceLabel),
    status,
    statusColor,
    qrId: `QR-${id}`,
    description: row.notes || 'Wastewater & sanitation service request',
    address: row.address || row.barangay || 'Caloocan City',
    fee: feeDisplay,
    color: '#8B5CF6',
    icon: 'water-outline',
    actionLabel: 'View Order of Payment & QR',
    certificateTitle: 'Wastewater Order of Payment',
    certificateLabel: 'CALOOCAN WASTEWATER ORDER OF PAYMENT',
    certificateSubject: String(serviceLabel),
    certificateType: String(serviceLabel),
    certificateHint,
    certificateStatusLabel: 'Service Status',
    certificateDateLabel: dispatchDate ? 'Scheduled Dispatch' : 'Preferred Date',
    certificateDate: dispatchDate || row.preferred_date || normalizeDate(row.created_at),
    createdAt: row.created_at,
  };
}

function mapImmunizationRow(row: any): NormalizedHealthTransaction {
  const id = `IMM-${row.id}`;
  return {
    id,
    category: 'IMMUNIZATION RECORD',
    title: `${row.vaccine || 'Immunization'} (Dose ${row.dose ?? 1})`,
    status: 'Verified',
    statusColor: '#059669',
    qrId: `QR-${id}`,
    description: row.notes || `Administered by ${row.administered_by || 'City Health Staff'}`,
    address: row.health_center || 'Caloocan City Health Unit',
    fee: '₱0.00',
    color: '#F59E0B',
    icon: 'medkit-outline',
    actionLabel: 'View Immunization Record',
    certificateTitle: 'Immunization Record',
    certificateLabel: 'CALOOCAN CITY HEALTH VACCINE RECORD',
    certificateSubject: row.vaccine || 'Immunization',
    certificateType: row.health_center || 'City Health Unit',
    certificateHint: 'Present this QR code to the health unit to verify the immunization record',
    certificateStatusLabel: 'Record Status',
    certificateDateLabel: 'Date Administered',
    certificateDate: row.date_administered || normalizeDate(row.created_at),
    createdAt: row.created_at,
  };
}

function mapReportRow(row: any): NormalizedHealthTransaction {
  const id = String(row.case_code || `RPT-${row.id}`);
  const { status, statusColor } = mapStatusDisplay(row.status);
  const title = row.disease || row.title || 'Community Health Report';
  return {
    id,
    category: 'FILED REPORT',
    title,
    status,
    statusColor,
    qrId: `QR-${id}`,
    description: row.symptoms || row.summary || 'Submitted to City Health & Sanitation response team',
    address: row.address || row.barangay || 'Caloocan City',
    fee: '₱0.00',
    color: '#EF4444',
    icon: 'flag-outline',
    actionLabel: 'View Filed Report',
    certificateTitle: 'Filed Report Details',
    certificateLabel: 'CALOOCAN COMMUNITY HEALTH REPORT',
    certificateSubject: title,
    certificateType: row.severity || 'Moderate',
    certificateHint: 'Present this QR code when following up with the assigned response team',
    certificateStatusLabel: 'Report Status',
    certificateDateLabel: 'Reported Date',
    certificateDate: normalizeDate(row.onset_date || row.created_at),
    createdAt: row.created_at,
  };
}

function mapServiceTypeToDb(raw?: string): string {
  const val = String(raw || '').toLowerCase();
  if (val.includes('desludg') || val.includes('septic')) return 'desludging';
  if (val.includes('maint')) return 'maintenance';
  if (val.includes('inspect')) return 'inspection';
  if (val.includes('install')) return 'installation';
  if (val.includes('emerg')) return 'emergency';
  return 'other';
}

function normalizeGender(raw?: string): 'Male' | 'Female' | 'Other' {
  const s = String(raw || '').toLowerCase();
  if (s === 'male' || s === 'm') return 'Male';
  if (s === 'female' || s === 'f') return 'Female';
  return 'Other';
}

function isApprovedStatus(raw?: string | null): boolean {
  const norm = String(raw || '').trim().toLowerCase();
  return (
    norm === 'approved' ||
    norm === 'ready to print' ||
    norm === 'ready_to_print' ||
    norm === 'ready for release' ||
    norm === 'ready_for_release' ||
    norm.includes('approv') ||
    norm.includes('print') ||
    norm.includes('ready')
  );
}

async function handleSessionExchange(req: Request, deps: CitizenHealthDeps): Promise<Response> {
  if (!deps.signingSecret || !deps.signingSecret.trim()) {
    return jsonResponse(
      {
        status: 'error',
        code: 'NOT_CONFIGURED',
        message: 'Health session signing secret is not configured.',
      },
      500
    );
  }

  const body = await req.json().catch(() => null);
  const identifier = String(body?.identifier || body?.email || '').trim();
  const password = String(body?.password || '').trim();
  if (!identifier || !password) {
    return jsonResponse(
      {
        status: 'error',
        code: 'INVALID_REQUEST',
        message: 'Identifier and password are required to establish a health session.',
      },
      400
    );
  }

  const apiBase = deps.civentralApiBaseUrl.replace(/\/+$/, '');
  const citizenApiBase = deps.civentralCitizenApiUrl.replace(/\/+$/, '');

  const loginRes = await deps.fetchFn(`${apiBase}/login.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      email: identifier,
      mobile_number: identifier,
      identifier,
      password,
    }),
  });

  if (!loginRes.ok) {
    return jsonResponse(
      {
        status: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Invalid citizen credentials.',
      },
      401
    );
  }

  const loginJson = await loginRes.json().catch(() => null);
  if (!loginJson || (loginJson.status !== 'success' && loginJson.success !== true)) {
    return jsonResponse(
      {
        status: 'error',
        code: 'UNAUTHENTICATED',
        message: loginJson?.message || 'Invalid citizen credentials.',
      },
      401
    );
  }

  const user = loginJson.user || loginJson.data?.user || loginJson.data || {};
  const citizenUserId = Number(loginJson.citizen_user_id || user.citizen_user_id || user.id || 0);
  const email = String(loginJson.email || user.email || identifier).trim();

  if (!citizenUserId || Number.isNaN(citizenUserId)) {
    return jsonResponse(
      {
        status: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Unable to identify citizen account.',
      },
      401
    );
  }

  const qs = new URLSearchParams({ citizen_user_id: String(citizenUserId) });
  if (email) qs.set('email', email);

  const verifyRes = await deps.fetchFn(`${citizenApiBase}/verification-status.php?${qs.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!verifyRes.ok) {
    return jsonResponse(
      {
        status: 'error',
        code: 'UPSTREAM_ERROR',
        message: 'Unable to verify your citizen status right now. Please try again shortly.',
      },
      502
    );
  }

  const verifyJson = await verifyRes.json().catch(() => null);
  if (!verifyJson || typeof verifyJson !== 'object') {
    return jsonResponse(
      {
        status: 'error',
        code: 'UPSTREAM_ERROR',
        message: 'Received an invalid response from the citizen verification service.',
      },
      502
    );
  }

  const verificationStatus = String(
    verifyJson.verification_status || verifyJson.data?.verification_status || 'Not_Submitted'
  );
  const isVerified =
    verifyJson.is_verified === true ||
    verifyJson.data?.is_verified === true ||
    isApprovedStatus(verificationStatus);

  if (!isVerified) {
    return jsonResponse(
      {
        status: 'error',
        code: 'CITIZEN_NOT_VERIFIED',
        verification_status: verificationStatus,
        message: 'Only verified citizens can access Health & Sanitation records.',
      },
      403
    );
  }

  const vd = verifyJson.data || {};
  const firstName = String(user.first_name || vd.first_name || 'Verified').trim();
  const lastName = String(user.last_name || vd.last_name || 'Citizen').trim();
  const fullName = String(user.full_name || `${firstName} ${lastName}`).trim();

  const citizen: VerifiedCitizenIdentity = {
    citizen_user_id: citizenUserId,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    email,
    phone: String(user.mobile_number || user.phone || 'N/A').trim(),
    address: String(user.address || vd.street_address || 'Caloocan City').trim(),
    barangay: String(user.barangay || vd.barangay || 'Caloocan City').trim(),
    birth_date: normalizeDate(user.birth_date || vd.birth_date || '1990-01-01'),
    gender: normalizeGender(user.gender || user.sex || vd.sex),
    citizen_id_number: verifyJson.citizen_id_number || vd.citizen_id_number,
  };

  const healthToken = await signCitizenHealthToken(citizen, deps.signingSecret);
  return jsonResponse({ status: 'success', health_token: healthToken, citizen }, 200);
}

async function verifyCitizenSession(
  token: string,
  deps: CitizenHealthDeps
): Promise<
  | { ok: true; citizen: VerifiedCitizenIdentity }
  | { ok: false; status: number; code: string; message: string; verification_status?: string }
> {
  if (deps.signingSecret && token.split('.').length === 3) {
    const verifiedPayload = await verifyCitizenHealthToken(token, deps.signingSecret);
    if (!verifiedPayload) {
      return {
        ok: false,
        status: 401,
        code: 'UNAUTHENTICATED',
        message: 'Invalid or expired citizen health session. Please sign in again.',
      };
    }
    return {
      ok: true,
      citizen: {
        citizen_user_id: verifiedPayload.citizen_user_id,
        first_name: verifiedPayload.first_name,
        last_name: verifiedPayload.last_name,
        full_name: verifiedPayload.full_name,
        email: verifiedPayload.email,
        phone: verifiedPayload.phone,
        address: verifiedPayload.address,
        barangay: verifiedPayload.barangay,
        birth_date: verifiedPayload.birth_date,
        gender: verifiedPayload.gender,
        citizen_id_number: verifiedPayload.citizen_id_number,
      },
    };
  }

  const apiBase = deps.civentralApiBaseUrl.replace(/\/+$/, '');
  const citizenApiBase = deps.civentralCitizenApiUrl.replace(/\/+$/, '');
  const authHeaders = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };

  let profileRes: Response | null = null;
  for (const path of ['/profile', '/get-profile.php']) {
    const candidate = await deps.fetchFn(`${apiBase}${path}`, {
      method: 'GET',
      headers: authHeaders,
    });
    if (candidate.ok) {
      profileRes = candidate;
      break;
    }
    if (candidate.status === 401 || candidate.status === 403) {
      profileRes = candidate;
      break;
    }
    profileRes = candidate;
  }

  if (!profileRes || !profileRes.ok) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Your session has expired. Please sign in again.',
    };
  }

  const profileJson = await profileRes.json().catch(() => null);
  const user = profileJson?.data || profileJson?.user || profileJson;
  const citizenUserId = Number(user?.citizen_user_id || user?.id || 0);

  if (!citizenUserId || Number.isNaN(citizenUserId)) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Unable to identify your citizen account. Please sign in again.',
    };
  }

  const email = String(user?.email || '').trim();
  const qs = new URLSearchParams({ citizen_user_id: String(citizenUserId) });
  if (email) qs.set('email', email);

  const verifyRes = await deps.fetchFn(`${citizenApiBase}/verification-status.php?${qs.toString()}`, {
    method: 'GET',
    headers: authHeaders,
  });

  if (!verifyRes.ok) {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Unable to verify your citizen status right now. Please try again shortly.',
    };
  }

  const verifyJson = await verifyRes.json().catch(() => null);
  if (!verifyJson || typeof verifyJson !== 'object') {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Received an invalid response from the citizen verification service.',
    };
  }

  const verificationStatus = String(
    verifyJson?.verification_status || verifyJson?.data?.verification_status || 'Not_Submitted'
  );
  const isVerified =
    verifyJson?.is_verified === true ||
    verifyJson?.data?.is_verified === true ||
    verificationStatus.toLowerCase() === 'approved';

  if (!isVerified) {
    return {
      ok: false,
      status: 403,
      code: 'CITIZEN_NOT_VERIFIED',
      verification_status: verificationStatus,
      message: 'Only verified citizens can access Health & Sanitation records.',
    };
  }

  const firstName = String(user?.first_name || 'Verified').trim();
  const lastName = String(user?.last_name || 'Citizen').trim();
  const fullName = String(user?.full_name || `${firstName} ${lastName}`).trim();

  return {
    ok: true,
    citizen: {
      citizen_user_id: citizenUserId,
      first_name: firstName,
      last_name: lastName,
      full_name: fullName,
      email,
      phone: String(user?.mobile_number || user?.phone || 'N/A').trim(),
      address: String(user?.address || user?.street_address || 'Caloocan City').trim(),
      barangay: String(user?.barangay || 'Caloocan City').trim(),
      birth_date: normalizeDate(user?.birth_date || '1990-01-01'),
      gender: normalizeGender(user?.gender || user?.sex),
      citizen_id_number: verifyJson?.citizen_id_number || verifyJson?.data?.citizen_id_number,
    },
  };
}

function normalizeTime(value?: string): string {
  if (!value) return '09:00:00';
  const trimmed = value.trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return '09:00:00';
}

function isWithinClinicHours(hhmmss: string): boolean {
  const hhmm = hhmmss.slice(0, 5);
  return (hhmm >= '08:00' && hhmm <= '12:00') || (hhmm >= '13:00' && hhmm <= '17:00');
}

async function handlePublicDataRequest(deps: CitizenHealthDeps): Promise<Response> {
  const bundle: PublicHealthDataBundle = deps.repo.listPublicData
    ? await deps.repo.listPublicData()
    : { employees: [], surveillanceCases: [], announcements: [] };

  const doctors = (bundle.employees || [])
    .filter((e) => {
      if (!e || !(e.full_name || e.first_name || e.last_name || e.name)) return false;
      const role = String(e.role || '').toLowerCase();
      const dept = String(e.department || '').toLowerCase();
      if (!role && !dept) return true;
      return (
        /medical|doctor|physician|practitioner|nurse|dentist|pediatr/.test(role) ||
        (/health center/.test(dept) && !/admin/.test(role))
      );
    })
    .map((e) => {
      const title = String(e.title || '').trim();
      const full =
        String(e.full_name || '').trim() ||
        [e.first_name, e.last_name].filter(Boolean).join(' ').trim() ||
        String(e.name || '').trim();
      const displayName = title && !full.toLowerCase().startsWith(title.toLowerCase())
        ? `${title} ${full}`.trim()
        : full;
      return {
        id: Number(e.id || 0),
        name: displayName,
        department: String(e.department || e.role || 'Health Center Services').trim(),
      };
    })
    .filter((d) => d.id > 0 && d.name.length > 0);

  const healthCenterSet = new Set<string>(['Caloocan City Main Health Center']);
  for (const d of doctors) {
    if (d.department && /center|clinic|hospital|unit/i.test(d.department)) {
      healthCenterSet.add(d.department);
    }
  }

  const cutoffMs = Date.now() - 180 * 86400_000;
  const barangayRows =
    Array.isArray(bundle.barangays) && bundle.barangays.length > 0
      ? bundle.barangays
      : CALOOCAN_BARANGAYS;
  const hasBarangayTable = barangayRows.length > 0;
  const barangayByNo = new Map<number, { name: string; lat: number; lng: number; landmark: string }>();
  for (const b of barangayRows) {
    const no = Number(b?.barangay_no || 0);
    const lat = Number(b?.lat);
    const lng = Number(b?.lng);
    if (no > 0 && Number.isFinite(lat) && Number.isFinite(lng)) {
      barangayByNo.set(no, {
        name: String(b.name || `Barangay ${no}`).trim(),
        lat,
        lng,
        landmark: String(b.landmark || '').trim().toLowerCase(),
      });
    }
  }

  const DISEASE_KEYWORDS: Record<string, string[]> = {
    'Dengue': ['dengue', 'dhf', 'denv', 'breakbone', 'dengue fever', 'severe dengue', 'dengue with warning'],
    'Influenza': ['influenza', 'flu', 'acute respiratory infection', 'ari', 'ili', 'pneumonia', 'bronchitis'],
    'Leptospirosis': ['leptospirosis', 'lepto', 'weil', 'rat urine', 'flood contact fever'],
    'Measles': ['measles', 'tigdas', 'rubeola', 'rubella', 'german measles'],
    'Acute Gastroenteritis': ['gastroenteritis', 'age', 'acute watery diarrhea', 'severe diarrhea', 'cholera', 'typhoid', 'food poisoning', 'diarrhea'],
    'Tuberculosis': ['tuberculosis', 'ptb', 'pulmonary tuberculosis', 'koch', 'tb active'],
    'Covid-19': ['covid', 'covid-19', 'sars-cov-2', 'coronavirus'],
  };

  function classifyConsultationDisease(diagnosis?: string, symptoms?: string): string | null {
    const text = `${diagnosis || ''} ${symptoms || ''}`.toLowerCase().trim();
    if (!text) return null;
    for (const [label, keywords] of Object.entries(DISEASE_KEYWORDS)) {
      for (const kw of keywords) {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
          return label;
        }
      }
    }
    return null;
  }

  function resolveBarangayCentroid(rawBrgy: string): { name: string; lat?: number; lng?: number } | null {
    const trimmed = rawBrgy.trim();
    if (!hasBarangayTable) {
      return { name: trimmed || 'Caloocan City' };
    }
    if (!trimmed) return null;
    const digits = trimmed.replace(/\D/g, '');
    const num = digits ? Number(digits) : 0;
    if (num > 0 && barangayByNo.has(num)) {
      const hit = barangayByNo.get(num)!;
      return { name: hit.name, lat: hit.lat, lng: hit.lng };
    }
    const lower = trimmed.toLowerCase();
    for (const meta of barangayByNo.values()) {
      if (
        meta.name.toLowerCase().includes(lower) ||
        (meta.landmark && meta.landmark.includes(lower))
      ) {
        return { name: meta.name, lat: meta.lat, lng: meta.lng };
      }
    }
    return null;
  }

  const patientBarangayMap = new Map<number, string>();
  for (const p of bundle.patientBarangays || []) {
    const pid = Number(p?.id || 0);
    if (pid > 0 && p?.barangay) {
      patientBarangayMap.set(pid, String(p.barangay));
    }
  }

  const unifiedRows: Array<{
    disease: string;
    barangay: string;
    severity?: string;
    status?: string;
    rawDate?: string;
  }> = [];

  for (const row of bundle.surveillanceCases || []) {
    const disease = String(row?.disease || '').trim();
    if (!disease) continue;
    unifiedRows.push({
      disease,
      barangay: String(row?.barangay || ''),
      severity: row?.severity,
      status: row?.status,
      rawDate: row?.onset_date || row?.created_at,
    });
  }

  for (const c of bundle.consultations || []) {
    const disease = classifyConsultationDisease(c?.diagnosis, c?.symptoms);
    if (!disease) continue;
    const pid = Number(c?.patient_id || 0);
    const barangay = patientBarangayMap.get(pid) || String(c?.barangay || '');
    unifiedRows.push({
      disease,
      barangay,
      severity: 'Moderate',
      status: 'Confirmed',
      rawDate: c?.date || c?.created_at,
    });
  }

  const groupMap = new Map<
    string,
    {
      disease: string;
      barangay: string;
      latitude?: number;
      longitude?: number;
      cases: number;
      maxSeverity: number;
      activeStatuses: Set<string>;
    }
  >();
  const severityRank = (raw?: string): number => {
    const s = String(raw || '').toLowerCase();
    if (s === 'critical' || s === 'high' || s === 'severe') return 3;
    if (s === 'moderate' || s === 'medium') return 2;
    return 1;
  };

  for (const row of unifiedRows) {
    // Match Capstone's 180-day epidemiological window when date is present
    if (row.rawDate) {
      const parsedMs = Date.parse(String(row.rawDate));
      if (Number.isFinite(parsedMs) && parsedMs < cutoffMs) {
        continue;
      }
    }

    const resolved = resolveBarangayCentroid(row.barangay);
    if (!resolved) continue;

    const barangay = resolved.name;
    const key = `${row.disease.toLowerCase()}::${barangay.toLowerCase()}`;
    const existing = groupMap.get(key);
    const rank = severityRank(row.severity);
    const status = String(row.status || 'Monitored').trim();
    if (existing) {
      existing.cases += 1;
      existing.maxSeverity = Math.max(existing.maxSeverity, rank);
      existing.activeStatuses.add(status);
    } else {
      groupMap.set(key, {
        disease: row.disease,
        barangay,
        latitude: resolved.lat,
        longitude: resolved.lng,
        cases: 1,
        maxSeverity: rank,
        activeStatuses: new Set([status]),
      });
    }
  }

  const surveillance_summary = Array.from(groupMap.entries())
    .map(([key, g]) => {
      const risk: 'High' | 'Moderate' | 'Low' =
        g.maxSeverity >= 3 || g.cases >= 10
          ? 'High'
          : g.maxSeverity === 2 || g.cases >= 4
            ? 'Moderate'
            : 'Low';
      const status =
        risk === 'High' ? 'High Alert' : risk === 'Moderate' ? 'Moderate' : 'Monitored';
      return {
        id: key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        disease: g.disease,
        barangay: g.barangay,
        latitude: g.latitude,
        longitude: g.longitude,
        cases: g.cases,
        risk,
        status,
      };
    })
    .sort((a, b) => b.cases - a.cases);

  const announcements = (bundle.announcements || []).map((a) => ({
    id: `ANN-${a.id ?? ''}`,
    title: String(a.title || 'Health Advisory').trim(),
    body: String(a.body || a.message || '').trim(),
    category: /emerg|alert|outbreak|typhoon/i.test(String(a.category || ''))
      ? 'Emergency Alert'
      : 'Broadcast',
    department: String(a.author || 'Caloocan City Health Office').trim(),
    timestamp: String(a.created_at || '').slice(0, 10) || 'Recent',
  }));

  return jsonResponse(
    {
      status: 'success',
      doctors,
      health_centers: Array.from(healthCenterSet),
      surveillance_summary,
      announcements,
    },
    200
  );
}

export async function handleCitizenHealthRequest(
  req: Request,
  deps: CitizenHealthDeps
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const pathname = new URL(req.url).pathname.replace(/\/+$/, '');
    if (req.method === 'GET' && pathname.endsWith('/public-data')) {
      return await handlePublicDataRequest(deps);
    }
    if (req.method === 'POST' && pathname.endsWith('/session')) {
      return await handleSessionExchange(req, deps);
    }

    const token = req.headers.get('x-citizen-token')?.trim() || '';
    if (!token) {
      return jsonResponse(
        {
          status: 'error',
          code: 'UNAUTHENTICATED',
          message: 'Sign in with your verified citizen account to access Health & Sanitation records.',
        },
        401
      );
    }

    const verified = await verifyCitizenSession(token, deps);
    if (!verified.ok) {
      return jsonResponse(
        {
          status: 'error',
          code: verified.code,
          verification_status: verified.verification_status,
          message: verified.message,
        },
        verified.status
      );
    }

    const citizen = verified.citizen;

    if (req.method === 'GET' && pathname.endsWith('/wellness')) {
      const wellness: OwnedWellnessBundle = deps.repo.listOwnedWellness
        ? await deps.repo.listOwnedWellness(citizen.citizen_user_id)
        : {
            children: [],
            immunizations: [],
            nutritionAssessments: [],
            growthMeasurements: [],
            announcements: [],
          };

      const childNameMap = new Map<number, string>();
      const children = (wellness.children || []).map((c) => {
        const name =
          [c.first_name, c.last_name].filter(Boolean).join(' ').trim() ||
          `Child #${c.id}`;
        if (c.id) childNameMap.set(Number(c.id), name);
        return {
          id: Number(c.id || 0),
          name,
          birth_date: c.birth_date || '',
          gender: c.gender || '',
          vaccine_compliance: Number(c.vaccine_compliance ?? 0),
          nutrition_status: String(c.nutrition_status || 'Normal'),
        };
      });

      const resolveSubject = (row: any) => {
        const cid = Number(row?.child_id || 0);
        if (cid > 0 && childNameMap.has(cid)) return childNameMap.get(cid)!;
        return citizen.full_name || 'Self';
      };

      const immunizations = (wellness.immunizations || []).map((imm) => ({
        id: `IMM-${imm.id ?? ''}`,
        vaccine_name: String(imm.vaccine_name || imm.vaccine || 'Routine Vaccine'),
        dose_number: Number(imm.dose_number ?? 1),
        date_administered: imm.date_administered || '',
        next_due_date: imm.next_due_date || null,
        status: String(imm.status || 'Completed'),
        health_center: String(imm.health_center || 'Caloocan City Health Center'),
        subject_name: resolveSubject(imm),
      }));

      const nutrition_assessments = (wellness.nutritionAssessments || []).map((n) => ({
        id: `NUT-${n.id ?? ''}`,
        assessment_date: n.assessment_date || (n.created_at ? String(n.created_at).slice(0, 10) : ''),
        weight: Number(n.weight ?? 0),
        height: Number(n.height ?? 0),
        bmi: n.bmi !== undefined && n.bmi !== null ? Number(n.bmi) : null,
        nutrition_status: String(n.nutrition_status || 'normal').toLowerCase(),
        risk_level: String(n.risk_level || 'low').toLowerCase(),
        assessment_type: String(n.assessment_type || 'pediatric_who'),
        notes: String(n.notes || n.recommendations || ''),
        subject_name: resolveSubject(n),
      }));

      const growth_measurements = (wellness.growthMeasurements || []).map((g) => ({
        id: `GRW-${g.id ?? ''}`,
        measurement_date: g.measurement_date || '',
        weight: Number(g.weight ?? 0),
        height: Number(g.height ?? 0),
        muac: g.muac !== undefined && g.muac !== null ? Number(g.muac) : null,
        subject_name: resolveSubject(g),
      }));

      const driveRegex = /immuniz|vaccin|bakuna|nutri|feeding|vitamin|growth|health drive|measles|polio|flu/i;
      const drives = (wellness.announcements || [])
        .filter((a) =>
          driveRegex.test(`${a.title || ''} ${a.body || ''} ${a.category || ''}`)
        )
        .map((a) => ({
          id: `DRV-${a.id ?? ''}`,
          title: String(a.title || 'Health Drive'),
          body: String(a.body || a.message || ''),
          category: String(a.category || 'Health Advisory'),
          date: String(a.created_at || '').slice(0, 10) || 'Recent',
        }));

      return jsonResponse(
        {
          status: 'success',
          children,
          immunizations,
          nutrition_assessments,
          growth_measurements,
          drives,
        },
        200
      );
    }

    if (req.method === 'GET') {
      const bundle = await deps.repo.listOwnedRecords(citizen.citizen_user_id);
      const invoiceByRequestId = new Map<string, any>();
      for (const inv of bundle.wastewaterInvoices || []) {
        const reqKey = String(inv?.service_request_id || '').trim();
        if (reqKey && !invoiceByRequestId.has(reqKey)) {
          invoiceByRequestId.set(reqKey, inv);
        }
      }
      const maintenanceByServiceId = new Map<string, any>();
      for (const m of bundle.maintenanceRecords || []) {
        const svcKey = String(m?.service_id || '').trim();
        if (svcKey && !maintenanceByServiceId.has(svcKey)) {
          maintenanceByServiceId.set(svcKey, m);
        }
        const notesMatch = String(m?.notes || '').match(/\b(WSR-[A-Z0-9-]+)\b/i);
        if (notesMatch?.[1] && !maintenanceByServiceId.has(notesMatch[1].toUpperCase())) {
          maintenanceByServiceId.set(notesMatch[1].toUpperCase(), m);
        }
      }
      const records: NormalizedHealthTransaction[] = [
        ...bundle.appointments.map(mapAppointmentRow),
        ...bundle.permits.map(mapPermitRow),
        ...bundle.serviceRequests.map((sr) => {
          const reqId = String(sr.request_id || '');
          return mapServiceRequestRow(
            sr,
            invoiceByRequestId.get(reqId),
            maintenanceByServiceId.get(reqId) || maintenanceByServiceId.get(reqId.toUpperCase())
          );
        }),
        ...bundle.immunizations.map(mapImmunizationRow),
        ...bundle.reports.map(mapReportRow),
      ].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

      return jsonResponse({ status: 'success', records }, 200);
    }

    if (req.method === 'POST') {
      const rateKey = deps.rateLimit
        ? `custom:${citizen.citizen_user_id}:${deps.rateLimit.maxWritesPerWindow}:${deps.rateLimit.windowMs}`
        : `write:${citizen.citizen_user_id}`;
      const rateCheck = checkWriteRateLimit(rateKey, deps.rateLimit);
      if (!rateCheck.allowed) {
        return jsonResponse(
          {
            status: 'error',
            code: 'RATE_LIMITED',
            message: `Too many submissions. Please wait ${rateCheck.retryAfterSec} seconds and try again.`,
          },
          429,
          { 'Retry-After': String(rateCheck.retryAfterSec) }
        );
      }

      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse(
          { status: 'error', code: 'INVALID_REQUEST', message: 'Invalid JSON request body.' },
          400
        );
      }

      const category = String(body.category || '').trim() as HealthCategory;
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const address = String(body.address || citizen.address || 'Caloocan City').trim();

      if (!title) {
        return jsonResponse(
          { status: 'error', code: 'INVALID_REQUEST', message: 'A request title is required.' },
          400
        );
      }

      const recordDpaConsent = async (subjectType: 'patient' | 'applicant') => {
        if (body.dpaConsentAccepted !== true || !deps.repo.createConsentLog) return;
        const clientIp =
          req.headers.get('cf-connecting-ip')?.trim() ||
          req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
          req.headers.get('x-real-ip')?.trim() ||
          '0.0.0.0';
        await deps.repo
          .createConsentLog({
            subject_id: `PAT-CTZ-${citizen.citizen_user_id}`,
            subject_type: subjectType,
            consent_type: 'registration_terms_dpa',
            consent_version: '1.0',
            ip_address: clientIp,
            user_agent: req.headers.get('user-agent') || 'CitizenApp-HealthSanitation',
            status: 'active',
            consented_at: new Date().toISOString(),
          })
          .catch(() => null);
      };

      if (category === 'APPOINTMENT') {
        const normalizedTime = normalizeTime(body.appointmentTime);
        if (!isWithinClinicHours(normalizedTime)) {
          return jsonResponse(
            {
              status: 'error',
              code: 'OUTSIDE_CLINIC_HOURS',
              message:
                'Appointment time must fall within clinic hours (AM: 08:00–12:00, PM: 13:00–17:00).',
            },
            422
          );
        }
        const requestedEmpId = Number(body.employeeId);
        const employeeId =
          Number.isFinite(requestedEmpId) && requestedEmpId > 0
            ? Math.trunc(requestedEmpId)
            : await deps.repo.findDefaultActiveEmployeeId();
        if (!employeeId) {
          return jsonResponse(
            {
              status: 'error',
              code: 'NO_STAFF_AVAILABLE',
              message: 'No active health center staff are currently available to accept appointments.',
            },
            503
          );
        }
        const patientId = await deps.repo.findOrCreatePatient(citizen);
        const created = await deps.repo.createAppointment({
          appointment_id: makeCode('APT'),
          patient_id: patientId,
          employee_id: employeeId,
          citizen_user_id: citizen.citizen_user_id,
          service_type: title,
          appointment_date: normalizeDate(body.certificateDate),
          appointment_time: normalizedTime,
          status: 'pending',
          priority: 'medium',
          notes: description || `Requested via Citizen App (${address})`,
        });
        await recordDpaConsent('patient');
        return jsonResponse({ status: 'success', record: mapAppointmentRow(created) }, 201);
      }

      if (category === 'SANITATION PERMIT') {
        const created = await deps.repo.createPermit({
          permit_id: makeCode('PRM'),
          citizen_user_id: citizen.citizen_user_id,
          applicant: citizen.full_name,
          business_name: body.certificateSubject || title,
          business_type: body.certificateType || 'General Establishment',
          address,
          owner_name: citizen.full_name,
          contact: citizen.phone,
          email: citizen.email || null,
          fee: parsePesoNumber(body.fee),
          paid: false,
          status: 'pending',
          notes: description || 'Submitted via Citizen App',
        });
        await recordDpaConsent('applicant');
        return jsonResponse({ status: 'success', record: mapPermitRow(created) }, 201);
      }

      if (category === 'WASTEWATER SERVICE') {
        const requestCode = makeCode('WSR');
        const rawCategory = String(body.certificateType || title || 'Desludging (Residential)');
        const feeInfo = resolveWastewaterFee(rawCategory);
        const explicitBarangay = String(body.barangay || '').trim();
        const preferredTime = body.appointmentTime
          ? normalizeTime(String(body.appointmentTime))
          : undefined;
        const created = await deps.repo.createServiceRequest({
          request_id: requestCode,
          citizen_user_id: citizen.citizen_user_id,
          owner_name: citizen.full_name,
          address,
          barangay: explicitBarangay || citizen.barangay,
          service_type: mapServiceTypeToDb(rawCategory),
          preferred_date: normalizeDate(body.certificateDate),
          ...(preferredTime ? { preferred_time: preferredTime } : {}),
          status: 'pending',
          priority: 'medium',
          notes: description || title,
        });

        let createdInvoice: any = null;
        if (deps.repo.createWastewaterInvoice) {
          const todayIso = new Date().toISOString().slice(0, 10);
          const dueIso = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
          createdInvoice = await deps.repo
            .createWastewaterInvoice({
              invoice_id: makeCode('INV'),
              service_request_id: String(created?.request_id || requestCode),
              client_name: citizen.full_name,
              service_type: feeInfo.category,
              amount: feeInfo.baseFee,
              tax: feeInfo.tax,
              total_amount: feeInfo.total,
              due_date: dueIso,
              status: 'pending',
              invoice_date: todayIso,
            })
            .catch(() => null);
        }

        await recordDpaConsent('applicant');
        return jsonResponse(
          {
            status: 'success',
            record: mapServiceRequestRow(
              created,
              createdInvoice || {
                invoice_id: requestCode,
                service_type: feeInfo.category,
                total_amount: feeInfo.total,
                status: 'pending',
              }
            ),
          },
          201
        );
      }

      if (category === 'FILED REPORT') {
        const explicitBarangay = String(body.barangay || '').trim();
        const rawSev = String(body.severity || '').trim().toLowerCase();
        const mappedSeverity =
          rawSev === 'emergency' || rawSev === 'critical' || rawSev === 'high'
            ? 'High'
            : rawSev === 'normal' || rawSev === 'low'
              ? 'Low'
              : 'Moderate';
        const created = await deps.repo.createFiledReport({
          case_code: makeCode('CASE'),
          citizen_user_id: citizen.citizen_user_id,
          disease: title,
          patient_name: citizen.full_name,
          age: 0,
          gender: citizen.gender,
          address,
          barangay: explicitBarangay || citizen.barangay || address || 'Caloocan City',
          contact_number: citizen.phone,
          symptoms: description || title,
          onset_date: normalizeDate(body.certificateDate),
          reporting_facility: 'Citizen App',
          status: 'Suspected',
          severity: mappedSeverity,
          reported_by: citizen.full_name,
        });
        await recordDpaConsent('patient');
        return jsonResponse({ status: 'success', record: mapReportRow(created) }, 201);
      }

      return jsonResponse(
        {
          status: 'error',
          code: 'INVALID_REQUEST',
          message: `Category '${category}' cannot be created from the Citizen App.`,
        },
        400
      );
    }

    return jsonResponse(
      { status: 'error', code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' },
      405
    );
  } catch (err: any) {
    return jsonResponse(
      {
        status: 'error',
        code: 'INTERNAL_ERROR',
        message: err?.message || 'Unexpected error processing Health & Sanitation request.',
      },
      500
    );
  }
}
