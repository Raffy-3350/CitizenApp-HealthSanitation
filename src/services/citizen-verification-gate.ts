export type CitizenLoginVerificationResult =
  | {
      allowed: true;
      verificationStatus: string;
      citizenIdNumber?: string;
      data?: any;
    }
  | {
      allowed: false;
      reason: 'unverified' | 'unreachable';
      verificationStatus?: string;
      message: string;
      data?: any;
    };

export interface CheckCitizenLoginVerificationParams {
  citizenUserId?: number | null;
  email?: string | null;
  token?: string | null;
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

const LOCAL_DEV_HOST_REGEX = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;

function enforceHttps(url: string): string {
  if (!url) return url;
  if (/^http:\/\//i.test(url) && !LOCAL_DEV_HOST_REGEX.test(url)) {
    return url.replace(/^http:\/\//i, 'https://');
  }
  return url;
}

function resolveDefaultCitizenApiBaseUrl(): string {
  const citizenUrl =
    typeof process !== 'undefined' && typeof process.env?.EXPO_PUBLIC_CITIZEN_API_URL === 'string'
      ? process.env.EXPO_PUBLIC_CITIZEN_API_URL.trim()
      : '';
  if (citizenUrl) return enforceHttps(citizenUrl).replace(/\/+$/, '');

  const coreUrl =
    typeof process !== 'undefined' && typeof process.env?.EXPO_PUBLIC_API_BASE_URL === 'string'
      ? process.env.EXPO_PUBLIC_API_BASE_URL.trim()
      : '';
  if (coreUrl) return enforceHttps(coreUrl).replace(/\/+$/, '');

  return 'https://api-citizen.civentral.tech/api/citizen';
}

export function isApprovedCitizenVerificationStatus(status?: string | null): boolean {
  if (!status) return false;
  const norm = status.trim().toLowerCase();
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

function buildUnverifiedMessage(status: string, rejectionReason?: string | null): string {
  const norm = status.trim().toLowerCase();
  if (norm === 'pending' || norm === 'under_review') {
    return 'Your citizen verification is still under review. You can check your status, return to login, or continue as a guest.';
  }
  if (norm === 'returned_for_correction') {
    return 'Your citizen verification was returned for correction. Please update your ID and photo verification before signing in.';
  }
  if (norm === 'rejected') {
    return rejectionReason
      ? `Your citizen verification was rejected (${rejectionReason}). Please re-submit your ID and photo verification.`
      : 'Your citizen verification was rejected. Please re-submit your ID and photo verification before signing in.';
  }
  return 'Your citizen account is not verified yet. Please complete ID and photo verification before signing in, or continue as a guest.';
}

export async function checkCitizenLoginVerification(
  params: CheckCitizenLoginVerificationParams
): Promise<CitizenLoginVerificationResult> {
  const userId =
    typeof params.citizenUserId === 'number' && params.citizenUserId > 0
      ? params.citizenUserId
      : null;
  const email = typeof params.email === 'string' ? params.email.trim() : '';

  if (!userId && !email) {
    return {
      allowed: false,
      reason: 'unreachable',
      message: 'Unable to verify citizen identity because account details are missing. Please try signing in again.',
    };
  }

  const baseUrl = enforceHttps((params.baseUrl || resolveDefaultCitizenApiBaseUrl()).trim()).replace(
    /\/+$/,
    ''
  );
  const query = new URLSearchParams();
  if (userId) query.set('citizen_user_id', String(userId));
  if (email) query.set('email', email);

  const url = `${baseUrl}/verification-status.php?${query.toString()}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = typeof params.token === 'string' ? params.token.trim() : '';
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const fetchFn = params.fetchFn ?? fetch;

  try {
    const res = await fetchFn(url, { method: 'GET', headers });
    if (!res.ok) {
      return {
        allowed: false,
        reason: 'unreachable',
        message: 'Unable to confirm your citizen verification status right now. Please try again or continue as a guest.',
      };
    }

    const json = await res.json().catch(() => null);
    if (!json || typeof json !== 'object' || json.status !== 'success') {
      return {
        allowed: false,
        reason: 'unreachable',
        message: 'Received an invalid response from the citizen verification service. Please try again.',
      };
    }

    const verificationStatus = String(
      json.verification_status || json.data?.verification_status || 'Not_Submitted'
    );
    const isVerified =
      json.is_verified === true ||
      json.data?.is_verified === true ||
      isApprovedCitizenVerificationStatus(verificationStatus);

    if (isVerified) {
      return {
        allowed: true,
        verificationStatus,
        citizenIdNumber: json.citizen_id_number || json.data?.citizen_id_number,
        data: json.data ?? json,
      };
    }

    return {
      allowed: false,
      reason: 'unverified',
      verificationStatus,
      message: buildUnverifiedMessage(
        verificationStatus,
        json.rejection_reason || json.data?.rejection_reason
      ),
      data: json.data ?? json,
    };
  } catch {
    return {
      allowed: false,
      reason: 'unreachable',
      message: 'Cannot reach the citizen verification service. Please check your connection and try again, or continue as a guest.',
    };
  }
}
