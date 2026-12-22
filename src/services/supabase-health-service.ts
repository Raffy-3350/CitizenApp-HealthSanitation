export type HealthCategory =
  | 'APPOINTMENT'
  | 'SANITATION PERMIT'
  | 'WASTEWATER SERVICE'
  | 'IMMUNIZATION RECORD'
  | 'FILED REPORT';

export interface HealthRecordDTO {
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
  paid?: boolean;
  rejectionReason?: string | null;
  inspectionDate?: string | null;
}

export interface NewHealthRecordInput {
  category: HealthCategory;
  title: string;
  description: string;
  address: string;
  barangay?: string;
  employeeId?: number;
  severity?: 'Low' | 'Moderate' | 'High' | 'Normal' | 'Urgent' | 'Emergency';
  dpaConsentAccepted?: boolean;
  fee?: string;
  status?: string;
  certificateSubject?: string;
  certificateType?: string;
  certificateDate?: string;
  appointmentTime?: string;
}

export type HealthAccessErrorCode =
  | 'UNAUTHENTICATED'
  | 'NOT_VERIFIED'
  | 'NOT_CONFIGURED'
  | 'REQUEST_FAILED';

export class HealthAccessError extends Error {
  public readonly code: HealthAccessErrorCode;
  public readonly verificationStatus?: string;

  constructor(code: HealthAccessErrorCode, message: string, verificationStatus?: string) {
    super(message);
    this.name = 'HealthAccessError';
    this.code = code;
    this.verificationStatus = verificationStatus;
    Object.setPrototypeOf(this, HealthAccessError.prototype);
  }
}

export interface SupabaseHealthRequestOptions {
  token?: string | null;
  fetchFn?: typeof fetch;
  supabaseUrl?: string;
  supabaseKey?: string;
}

function resolveSupabaseConfig(opts?: SupabaseHealthRequestOptions): {
  baseEndpoint: string;
  endpoint: string;
  apiKey: string;
} {
  const url = (
    opts?.supabaseUrl !== undefined ? opts.supabaseUrl : process.env.EXPO_PUBLIC_SUPABASE_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');
  const apiKey = (
    opts?.supabaseKey !== undefined ? opts.supabaseKey : process.env.EXPO_PUBLIC_SUPABASE_KEY || ''
  ).trim();

  if (!url || !apiKey) {
    throw new HealthAccessError(
      'NOT_CONFIGURED',
      'Supabase Health integration is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY.'
    );
  }

  const baseEndpoint = `${url}/functions/v1/citizen-health`;
  return {
    baseEndpoint,
    endpoint: `${baseEndpoint}/records`,
    apiKey,
  };
}

function requireCitizenToken(opts?: SupabaseHealthRequestOptions): string {
  const token = (opts?.token ?? '').trim();
  if (!token) {
    throw new HealthAccessError(
      'UNAUTHENTICATED',
      'Please sign in with your verified citizen account to access Health & Sanitation records.'
    );
  }
  return token;
}

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (res.ok && data?.status === 'success') {
    return data as T;
  }

  if (res.status === 401 || data?.code === 'UNAUTHENTICATED') {
    throw new HealthAccessError(
      'UNAUTHENTICATED',
      data?.message || 'Your session has expired. Please sign in again.'
    );
  }

  if (res.status === 403 || data?.code === 'CITIZEN_NOT_VERIFIED') {
    throw new HealthAccessError(
      'NOT_VERIFIED',
      data?.message || 'Only verified citizens can access Health & Sanitation records.',
      data?.verification_status
    );
  }

  throw new HealthAccessError(
    'REQUEST_FAILED',
    data?.message || `Health service request failed (HTTP ${res.status}).`
  );
}

export interface PublicDoctorOption {
  id: number;
  name: string;
  department: string;
}

export interface PublicSurveillanceSummaryItem {
  id: string;
  disease: string;
  barangay: string;
  latitude?: number;
  longitude?: number;
  cases: number;
  risk: 'High' | 'Moderate' | 'Low';
  status: string;
}

export interface PublicAnnouncementItem {
  id: string;
  title: string;
  body: string;
  category: 'Broadcast' | 'Domain Update' | 'Emergency Alert' | 'Service Status';
  department: string;
  timestamp: string;
}

export interface PublicHealthDataResponse {
  doctors: PublicDoctorOption[];
  health_centers: string[];
  surveillance_summary: PublicSurveillanceSummaryItem[];
  announcements: PublicAnnouncementItem[];
}

export async function fetchPublicHealthData(
  opts?: SupabaseHealthRequestOptions
): Promise<PublicHealthDataResponse> {
  const { baseEndpoint, apiKey } = resolveSupabaseConfig(opts);
  const fetchFn = opts?.fetchFn ?? fetch;

  const res = await fetchFn(`${baseEndpoint}/public-data`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      apikey: apiKey,
    },
  });

  const payload = await handleResponse<{
    status: 'success';
    doctors?: PublicDoctorOption[];
    health_centers?: string[];
    surveillance_summary?: PublicSurveillanceSummaryItem[];
    announcements?: PublicAnnouncementItem[];
  }>(res);

  return {
    doctors: Array.isArray(payload.doctors) ? payload.doctors : [],
    health_centers: Array.isArray(payload.health_centers) ? payload.health_centers : [],
    surveillance_summary: Array.isArray(payload.surveillance_summary)
      ? payload.surveillance_summary
      : [],
    announcements: Array.isArray(payload.announcements) ? payload.announcements : [],
  };
}

export async function exchangeCitizenHealthSession(
  identifier: string,
  password: string,
  opts?: SupabaseHealthRequestOptions
): Promise<string> {
  const { baseEndpoint, apiKey } = resolveSupabaseConfig(opts);
  const fetchFn = opts?.fetchFn ?? fetch;

  const res = await fetchFn(`${baseEndpoint}/session`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      apikey: apiKey,
    },
    body: JSON.stringify({ identifier, password }),
  });

  const payload = await handleResponse<{ status: 'success'; health_token: string }>(res);
  if (!payload.health_token || typeof payload.health_token !== 'string') {
    throw new HealthAccessError('REQUEST_FAILED', 'Health session response did not include a signed token.');
  }
  return payload.health_token;
}

export interface CitizenWellnessChild {
  id: number;
  name: string;
  birth_date: string;
  gender: string;
  vaccine_compliance: number;
  nutrition_status: string;
}

export interface CitizenWellnessImmunization {
  id: string;
  vaccine_name: string;
  dose_number: number;
  date_administered: string;
  next_due_date: string | null;
  status: string;
  health_center: string;
  subject_name: string;
}

export interface CitizenWellnessNutrition {
  id: string;
  assessment_date: string;
  weight: number;
  height: number;
  bmi: number | null;
  nutrition_status: string;
  risk_level: string;
  assessment_type: string;
  notes: string;
  subject_name: string;
}

export interface CitizenWellnessGrowth {
  id: string;
  measurement_date: string;
  weight: number;
  height: number;
  muac: number | null;
  subject_name: string;
}

export interface CitizenWellnessDrive {
  id: string;
  title: string;
  body: string;
  category: string;
  date: string;
}

export interface CitizenWellnessResponse {
  children: CitizenWellnessChild[];
  immunizations: CitizenWellnessImmunization[];
  nutrition_assessments: CitizenWellnessNutrition[];
  growth_measurements: CitizenWellnessGrowth[];
  drives: CitizenWellnessDrive[];
}

export async function fetchVerifiedCitizenWellness(
  opts?: SupabaseHealthRequestOptions
): Promise<CitizenWellnessResponse> {
  const { baseEndpoint, apiKey } = resolveSupabaseConfig(opts);
  const token = requireCitizenToken(opts);
  const fetchFn = opts?.fetchFn ?? fetch;

  const res = await fetchFn(`${baseEndpoint}/wellness`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      apikey: apiKey,
      'x-citizen-token': token,
    },
  });

  const payload = await handleResponse<{
    status: 'success';
    children?: CitizenWellnessChild[];
    immunizations?: CitizenWellnessImmunization[];
    nutrition_assessments?: CitizenWellnessNutrition[];
    growth_measurements?: CitizenWellnessGrowth[];
    drives?: CitizenWellnessDrive[];
  }>(res);

  return {
    children: Array.isArray(payload.children) ? payload.children : [],
    immunizations: Array.isArray(payload.immunizations) ? payload.immunizations : [],
    nutrition_assessments: Array.isArray(payload.nutrition_assessments)
      ? payload.nutrition_assessments
      : [],
    growth_measurements: Array.isArray(payload.growth_measurements)
      ? payload.growth_measurements
      : [],
    drives: Array.isArray(payload.drives) ? payload.drives : [],
  };
}

export async function fetchVerifiedCitizenHealthRecords(
  opts?: SupabaseHealthRequestOptions
): Promise<HealthRecordDTO[]> {
  const { endpoint, apiKey } = resolveSupabaseConfig(opts);
  const token = requireCitizenToken(opts);
  const fetchFn = opts?.fetchFn ?? fetch;

  const res = await fetchFn(endpoint, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      apikey: apiKey,
      'x-citizen-token': token,
    },
  });

  const payload = await handleResponse<{ status: 'success'; records: HealthRecordDTO[] }>(res);
  return Array.isArray(payload.records) ? payload.records : [];
}

export async function createVerifiedCitizenHealthRecord(
  input: NewHealthRecordInput,
  opts?: SupabaseHealthRequestOptions
): Promise<HealthRecordDTO> {
  const { endpoint, apiKey } = resolveSupabaseConfig(opts);
  const token = requireCitizenToken(opts);
  const fetchFn = opts?.fetchFn ?? fetch;

  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      apikey: apiKey,
      'x-citizen-token': token,
    },
    body: JSON.stringify(input),
  });

  const payload = await handleResponse<{ status: 'success'; record: HealthRecordDTO }>(res);
  return payload.record;
}
