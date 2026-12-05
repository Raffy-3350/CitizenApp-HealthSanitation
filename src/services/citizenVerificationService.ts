import { API_BASE_URL, AuthService } from './auth-service';

const LOCAL_DEV_HOST_REGEX = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;

/**
 * Upgrades cleartext http:// URLs to https:// unless targeting local dev loopback hosts.
 */
export function enforceHttpsUrl(url: string): string {
  if (!url) return url;
  if (/^http:\/\//i.test(url) && !LOCAL_DEV_HOST_REGEX.test(url)) {
    return url.replace(/^http:\/\//i, 'https://');
  }
  return url;
}

export function resolveCitizenApiBaseUrl(): string {
  const configuredCitizenUrl =
    typeof process.env.EXPO_PUBLIC_CITIZEN_API_URL === 'string'
      ? process.env.EXPO_PUBLIC_CITIZEN_API_URL.trim()
      : '';
  if (configuredCitizenUrl) {
    return enforceHttpsUrl(configuredCitizenUrl).replace(/\/+$/, '');
  }

  const configuredCoreUrl =
    typeof process.env.EXPO_PUBLIC_API_BASE_URL === 'string'
      ? process.env.EXPO_PUBLIC_API_BASE_URL.trim()
      : '';
  if (configuredCoreUrl) {
    return enforceHttpsUrl(configuredCoreUrl).replace(/\/+$/, '');
  }

  return enforceHttpsUrl(API_BASE_URL || 'https://civentral.tech/api/citizen').replace(/\/+$/, '');
}

export const CITIZEN_API_BASE_URL = resolveCitizenApiBaseUrl();

export class ApiValidationError extends Error {
  public errors: Record<string, string[]>;
  public statusCode: number;

  constructor(message: string, errors: Record<string, string[]> = {}, statusCode = 422) {
    super(message);
    this.name = 'ApiValidationError';
    this.errors = errors;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, ApiValidationError.prototype);
  }

  public getFirstError(field?: string): string | null {
    if (field) {
      const fieldErrors = this.errors[field];
      return fieldErrors && fieldErrors.length > 0 ? fieldErrors[0] : null;
    }
    const keys = Object.keys(this.errors);
    if (keys.length === 0) return this.message || null;
    const firstField = this.errors[keys[0]];
    return firstField && firstField.length > 0 ? firstField[0] : null;
  }

  public getAllErrors(): string[] {
    const list: string[] = [];
    for (const [, msgs] of Object.entries(this.errors)) {
      if (Array.isArray(msgs)) {
        msgs.forEach((m) => list.push(m));
      }
    }
    return list.length > 0 ? list : [this.message];
  }
}

export function isApiValidationError(err: unknown): err is ApiValidationError {
  return (
    err instanceof ApiValidationError ||
    (typeof err === 'object' && err !== null && (err as any).name === 'ApiValidationError')
  );
}

export type CitizenVerificationStatusType =
  | 'Not_Submitted'
  | 'Pending'
  | 'Under_Review'
  | 'Returned_For_Correction'
  | 'Approved'
  | 'Rejected';

export interface CitizenVerificationPayload {
  citizen_user_id?: number;
  email?: string;
  phone?: string;
  mobile_number?: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  suffix?: string | null;
  sex?: string;
  place_of_birth?: string;
  birth_date?: string;
  civil_status?: string;
  employment_status?: string;
  occupation?: string;
  educational_attainment?: string;
  district?: string;
  barangay: string;
  street_address?: string;
  years_resident?: string | number;
  valid_id_type: string;
  valid_id_number: string;
  id_front_photo_url?: string | null;
  id_back_photo_url?: string | null;
  selfie_photo_url?: string | null;
  photo_1x1_url?: string | null;
  signature_photo_url?: string | null;
  citizen_category?: 'resident' | 'senior_citizen' | 'pwd' | 'solo_parent';
  is_pwd?: boolean;
  is_senior?: boolean;
  is_solo_parent?: boolean;
  sector_id_number?: string;
}

export interface CitizenVerificationResult {
  status: 'success' | 'error';
  message: string;
  data?: any;
  isConflict?: boolean;
}

export interface CitizenVerificationStatusResult {
  status: 'success' | 'error';
  is_verified?: boolean;
  verification_status?: CitizenVerificationStatusType;
  citizen_id_number?: string;
  photo_1x1_url?: string;
  signature_photo_url?: string;
  qr_code_token?: string;
  qr_code_image_url?: string;
  rejection_reason?: string;
  admin_action_notes?: string;
  data?: any;
  message?: string;
}

/**
 * Returns candidate verification submission endpoints ordered by environment priority
 */
export function getCandidateVerificationEndpoints(): string[] {
  const baseUrl = resolveCitizenApiBaseUrl();
  return [`${baseUrl}/verify-citizen.php`];
}

/**
 * Returns candidate verification status endpoints
 */
export function getCandidateStatusEndpoints(queryParams: string): string[] {
  const baseUrl = resolveCitizenApiBaseUrl();
  const q = queryParams ? (queryParams.startsWith('?') ? queryParams : `?${queryParams}`) : '';
  return [`${baseUrl}/verification-status.php${q}`];
}

export class CitizenVerificationService {
  /**
   * Submit citizen identity verification payload to Citizen Admin backend
   */
  static async submitVerification(
    payload: CitizenVerificationPayload
  ): Promise<CitizenVerificationResult> {
    const candidateEndpoints = getCandidateVerificationEndpoints();
    let lastErrorMessage = '';

    for (const endpoint of candidateEndpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 35000);

        const token = AuthService.getAuthToken()?.trim();
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const data = await res.json().catch(() => null);

        if (res.ok && data && (data.status === 'success' || data.success === true)) {
          return {
            status: 'success',
            message: data.message || 'Application submitted successfully!',
            data,
          };
        } else if (
          res.status === 409 ||
          (data &&
            data.message &&
            (data.message.includes('already have an active application') ||
              data.message.includes('already verified')))
        ) {
          return {
            status: 'error',
            message: data?.message || 'You already have an active application under review.',
            isConflict: true,
            data,
          };
        } else if (data && data.message) {
          lastErrorMessage = data.message;
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn(
            `[CitizenVerificationService] Endpoint ${endpoint} unreachable:`,
            err?.message
          );
        }
      }
    }

    return {
      status: 'error',
      message:
        lastErrorMessage ||
        'Unable to connect to verification server. Please check your network connection and try again.',
    };
  }

  /**
   * Fetch verification status from Citizen Admin backend
   */
  static async getVerificationStatus(
    citizenUserId?: number | null,
    email?: string | null
  ): Promise<CitizenVerificationStatusResult> {
    try {
      if ((!citizenUserId || citizenUserId <= 0) && (!email || !email.trim())) {
        return {
          status: 'success',
          data: null,
          verification_status: 'Not_Submitted',
          is_verified: false,
          message: 'No active user session or verification inquiry.',
        };
      }

      const queryParams = new URLSearchParams();
      if (citizenUserId && citizenUserId > 0) {
        queryParams.append('citizen_user_id', citizenUserId.toString());
      }
      if (email && email.trim()) {
        queryParams.append('email', email.trim());
      }

      const endpoints = getCandidateStatusEndpoints(queryParams.toString());

      const token = AuthService.getAuthToken()?.trim();
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: 'GET',
            headers,
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.status === 'success') {
              return data;
            }
          }
        } catch {}
      }

      return {
        status: 'success',
        data: null,
        verification_status: 'Not_Submitted',
        is_verified: false,
        message: 'Unable to reach verification status service',
      };
    } catch (err: any) {
      return {
        status: 'success',
        data: null,
        verification_status: 'Not_Submitted',
        is_verified: false,
        message: err?.message,
      };
    }
  }

  static fetchVerificationStatus = CitizenVerificationService.getVerificationStatus;
}
