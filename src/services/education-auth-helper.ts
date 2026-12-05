import { getAuthHeaders } from './api-client';

/**
 * Delegates to getAuthHeaders from api-client.ts for consistent auth handling.
 * Includes 401/429/422 handling aligned with api-client's executeRequest logic.
 */
export async function getEducationAuthHeaders(): Promise<Record<string, string>> {
  return getAuthHeaders({
    'Content-Type': 'application/json',
    Accept: 'application/json',
  });
}

/**
 * Handles 429 (rate limited), and 422 (validation) responses
 * by delegating to AuthService and throwing structured errors.
 * Note: 401 is NOT handled here - it should NOT trigger auto-logout for Education API calls.
 * Callers should handle 401 by returning null/throwing without clearing session.
 */
export async function handleEducationResponse(res: Response): Promise<void> {
  if (res.status === 429) {
    const retryHeader = res.headers?.get ? res.headers.get('Retry-After') : null;
    let message = 'Too many requests. Please wait and try again.';
    try {
      const cloned = res.clone();
      const text = await cloned.text();
      if (text) {
        const json = JSON.parse(text);
        if (json?.message) message = json.message;
      }
    } catch {}
    if (message === 'Too many requests. Please wait and try again.' && retryHeader) {
      message = `Too many requests. Please wait ${retryHeader} seconds and try again.`;
    }
    const { Alert } = await import('react-native');
    Alert.alert('Too Many Requests', message);
    throw new Error(message);
  }

  if (res.status === 422) {
    const text = await res.text().catch(() => '');
    let errors: Record<string, string[]> = {};
    let message = 'The submitted information is invalid or incomplete.';
    try {
      const json = JSON.parse(text);
      if (json?.message) message = json.message;
      if (json?.errors && typeof json.errors === 'object') errors = json.errors;
    } catch {}
    const { ApiValidationError } = await import('./api-client');
    throw new ApiValidationError(message, errors, 422);
  }
}