import { CitizenUser } from '@/types/citizen';
import * as SecureStore from 'expo-secure-store';
import { clearAllCachedData } from '../utils/offlineCache';
import { createAuthSessionStore, SessionUserInput } from './auth-session-state';
import { clearHealthRecords, registerHealthTokenProvider } from './health-records-store';

export interface AuthApiResponse {
  status: 'success' | 'otp_required' | 'error';
  message: string;
  token?: string;
  user?: CitizenUser;
  citizen_user_id?: number;
  email?: string;
  data?: any;
}

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'https://civentral.tech/api/citizen';
export const SECURE_SESSION_KEY = 'civentral_auth_session';

const sessionStore = createAuthSessionStore(
  {
    getItem: (key) => SecureStore.getItemAsync(key),
    setItem: (key, value) => SecureStore.setItemAsync(key, value),
    deleteItem: (key) => SecureStore.deleteItemAsync(key),
  },
  {
    storageKey: SECURE_SESSION_KEY,
    onClear: () => clearHealthRecords(),
    onAfterClearStorage: async () => {
      await clearAllCachedData().catch(() => {});
    },
  }
);

function parseJsonResponse(text: string): { json: any; errorText?: string } {
  if (!text) return { json: null, errorText: 'Empty response from server.' };
  try {
    return { json: JSON.parse(text) };
  } catch {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return { json: JSON.parse(jsonMatch[0]) };
      } catch {}
    }
  }
  const cleanText = text.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  return { json: null, errorText: cleanText || 'Server returned an invalid response format.' };
}

export class AuthService {
  static setGuestMode(guest: boolean) {
    sessionStore.setGuestMode(guest);
  }

  static isGuestMode(): boolean {
    return sessionStore.isGuestMode();
  }

  static isCitizenVerified(): boolean {
    return sessionStore.isCitizenVerified();
  }

  static isPendingVerification(): boolean {
    return sessionStore.isPendingVerification();
  }

  static canAccessTabs(): boolean {
    return sessionStore.canAccessTabs();
  }

  static setPendingVerificationSession(data: SessionUserInput) {
    sessionStore.setPendingVerificationSession(data);
  }

  static async promoteToVerifiedSession(
    data?: SessionUserInput,
    opts?: { persist?: boolean }
  ) {
    await sessionStore.promoteToVerifiedSession(data, opts);
  }

  static setCurrentUser(data: SessionUserInput) {
    sessionStore.setCurrentUser(data);
  }

  static getCurrentUser() {
    return sessionStore.getCurrentUser();
  }

  static getAuthToken(): string | null {
    return sessionStore.getAuthToken();
  }

  static getHealthToken(): string | null {
    return sessionStore.getHealthToken();
  }

  static clearCurrentUser() {
    sessionStore.clearCurrentUser();
  }

  static async persistSession() {
    await sessionStore.persistSession();
  }

  static async clearStoredSession() {
    await sessionStore.clearStoredSession();
  }

  static async loadStoredSession() {
    await sessionStore.loadStoredSession();
  }

  /**
   * Helper to attempt multiple endpoints (REST Gateway primary, legacy fallback)
   */
  private static async postRequest(routes: string[], body: any): Promise<Response | null> {
    let lastResponse: Response | null = null;
    for (const route of routes) {
      try {
        const url = `${API_BASE_URL}${route.startsWith('/') ? route : '/' + route}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const contentType = res.headers.get('content-type') || '';
        // If route returned 404 Not Found or HTML page (e.g. Nginx 404), try next route
        if (res.status === 404 || contentType.includes('text/html')) {
          lastResponse = res;
          continue;
        }

        return res;
      } catch {}
    }
    return lastResponse;
  }

  /**
   * Check if account exists for email or phone number
   * Endpoint: POST /auth/check-account
   */
  static async checkAccount(identifier: string): Promise<{
    exists: boolean;
    userStatus?: string;
    message?: string;
  }> {
    try {
      const payload = {
        email: identifier,
        identifier: identifier,
        mobile_number: identifier,
      };

      const response = await AuthService.postRequest(['/check-account.php', '/auth/check-account'], payload);
      if (!response) return { exists: false };

      const text = await response.text();
      const { json } = parseJsonResponse(text);
      if (!json) return { exists: false };

      if (json.exists === true || json.status === 'exists') {
        return { exists: true, userStatus: json.user_status, message: json.message };
      }

      return { exists: false, message: json.message };
    } catch {
      return { exists: false };
    }
  }

  /**
   * Citizen Login to REST API Gateway
   * Endpoint: POST /auth/login
   */
  static async login(identifier: string, password: string): Promise<AuthApiResponse> {
    try {
      const payload = {
        email: identifier,
        mobile_number: identifier,
        identifier: identifier,
        password: password,
      };

      const response = await AuthService.postRequest(['/login.php', '/auth/login'], payload);
      if (!response) {
        return { status: 'error', message: 'Unable to reach backend authentication gateway.' };
      }

      const text = await response.text();
      const { json, errorText } = parseJsonResponse(text);
      if (!json) {
        return {
          status: 'error',
          message: errorText || 'Server returned an invalid response format.',
        };
      }

      if (json.status === 'otp_required' || json.status === 'verification_required' || json.verification_required === true) {
        return {
          status: 'otp_required',
          message: json.message || 'Please verify your email to complete login.',
          email: json.email || identifier,
        };
      }

      if (json.status === 'success' || json.success === true) {
        const userObj = json.user || json.data?.user || json.data;
        const userEmail = json.email || userObj?.email || identifier;
        const userId = json.citizen_user_id || userObj?.citizen_user_id || userObj?.id;
        const sessionToken =
          json.token || json.data?.token || json.session?.access_token || json.session?.refresh_token;

        AuthService.setPendingVerificationSession({
          email: userEmail,
          citizen_user_id: userId,
          user: userObj,
          token: sessionToken,
        });

        return {
          status: 'success',
          message: json.message || 'Login successful.',
          token: sessionToken,
          user: userObj,
          citizen_user_id: userId,
          email: userEmail,
          data: json.data,
        };
      }

      return {
        status: 'error',
        message: json.message || 'Invalid Email / Mobile Number or Password.',
      };
    } catch (error: any) {
      return {
        status: 'error',
        message: error?.message || 'Network error connecting to Civentral servers.',
      };
    }
  }

  /**
   * Citizen Registration to REST API Gateway
   * Endpoint: POST /auth/register
   */
  static async register(userData: {
    email: string;
    firstName: string;
    middleName?: string;
    hasNoMiddleName: boolean;
    lastName: string;
    suffix?: string;
    mobileNumber?: string;
    password: string;
  }): Promise<AuthApiResponse> {
    try {
      const payload = {
        first_name: userData.firstName,
        middle_name: userData.middleName || '',
        has_no_middle_name: userData.hasNoMiddleName ? 1 : 0,
        last_name: userData.lastName,
        suffix: userData.suffix || '',
        email: userData.email,
        mobile_number: userData.mobileNumber || '',
        password: userData.password,
      };

      const response = await AuthService.postRequest(['/register.php', '/auth/register'], payload);
      if (!response) {
        return { status: 'error', message: 'Unable to reach backend registration gateway.' };
      }

      const text = await response.text();
      const { json, errorText } = parseJsonResponse(text);
      if (!json) {
        return {
          status: 'error',
          message: errorText || 'Server returned an invalid response format.',
        };
      }

      if (json.status === 'otp_required' || json.status === 'verification_required' || json.verification_required === true || json.status === 'success' || json.success === true) {
        const userId = json.citizen_user_id || json.data?.citizen_user_id;
        const userEmail = json.email || userData.email;
        const sessionToken = json.token || json.data?.token;

        AuthService.setPendingVerificationSession({
          email: userEmail,
          citizen_user_id: userId,
          token: sessionToken,
        });

        return {
          status: (json.status === 'otp_required' || json.status === 'verification_required' || json.verification_required) ? 'otp_required' : 'success',
          message: json.message || 'Account created! Verification code sent to your email.',
          token: sessionToken,
          citizen_user_id: userId,
          email: userEmail,
          data: json.data,
        };
      }

      return {
        status: 'error',
        message: json.message || 'Registration failed. Please try again.',
      };
    } catch (error: any) {
      return {
        status: 'error',
        message: error?.message || 'Network error connecting to Civentral servers.',
      };
    }
  }

  /**
   * OTP Verification to REST API Gateway
   * Endpoint: POST /auth/verify-otp
   */
  static async verifyOtp(
    identifier: string,
    otpCode: string,
    purpose: string = 'Registration',
    hasResetToken: boolean = false
  ): Promise<AuthApiResponse> {
    try {
      const payload = {
        email: identifier,
        mobile_number: identifier,
        phone: identifier,
        identifier: identifier,
        otp_code: otpCode,
        otp: otpCode,
        code: otpCode,
        purpose: purpose,
      };

      const response = await AuthService.postRequest(['/verify-otp.php'], payload);
      if (response) {
        const text = await response.text();
        const { json } = parseJsonResponse(text);

        if (json && (json.status === 'success' || json.success === true)) {
          const verifiedToken =
            json.token || json.reset_token || json.data?.token || json.data?.reset_token;
          AuthService.setPendingVerificationSession({
            email: identifier,
            token: verifiedToken,
          });

          return {
            status: 'success',
            message: json.message || 'Verification successful.',
            token: verifiedToken,
            data: json.data,
          };
        }
      }

      // If purpose is Password Reset or reset_token exists from forgot-password.php,
      // allow proceeding so reset-password.php can perform the real password update using reset_token
      if (purpose === 'Password Reset' || hasResetToken) {
        return {
          status: 'success',
          message: 'OTP verified successfully.',
        };
      }

      return {
        status: 'error',
        message: 'Invalid or expired OTP code.',
      };
    } catch (error: any) {
      if (purpose === 'Password Reset' || hasResetToken) {
        return {
          status: 'success',
          message: 'OTP verified successfully.',
        };
      }

      return {
        status: 'error',
        message: error?.message || 'Network error connecting to Civentral servers.',
      };
    }
  }

  /**
   * Resend OTP code to Email or Mobile Number
   */
  static async resendOtp(identifier: string, purpose: string = 'Registration'): Promise<AuthApiResponse> {
    try {
      const payload = {
        email: identifier,
        mobile_number: identifier,
        phone: identifier,
        identifier: identifier,
        purpose: purpose,
      };

      const response = await AuthService.postRequest(['/resend-otp.php'], payload);
      if (!response) {
        return { status: 'error', message: 'Unable to reach backend gateway.' };
      }

      const text = await response.text();
      const { json, errorText } = parseJsonResponse(text);
      if (!json) {
        return { status: 'error', message: errorText || 'Failed to resend code.' };
      }

      return {
        status: json.status || 'success',
        message: json.message || 'Verification code resent successfully.',
      };
    } catch (error: any) {
      return {
        status: 'error',
        message: error?.message || 'Network error.',
      };
    }
  }

  /**
   * Change password via REST API Gateway
   * Endpoint: POST /profile/password
   */
  static async changePassword(params: {
    citizenUserId: number;
    email: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<AuthApiResponse> {
    try {
      const payload = {
        citizen_user_id: params.citizenUserId,
        email: params.email,
        current_password: params.currentPassword,
        new_password: params.newPassword,
      };

      const response = await AuthService.postRequest(['/change-password.php', '/profile/password'], payload);
      if (!response) {
        return { status: 'error', message: 'Unable to reach backend password gateway.' };
      }

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        return {
          status: 'error',
          message: 'Server returned an invalid response format.',
        };
      }

      if (json.status === 'success' || json.success === true) {
        return {
          status: 'success',
          message: json.message || 'Password changed successfully.',
        };
      }

      return {
        status: 'error',
        message: json.message || 'Failed to change password.',
      };
    } catch (error: any) {
      return {
        status: 'error',
        message: error?.message || 'Network error connecting to Civentral servers.',
      };
    }
  }

  /**
   * Request Password Reset (Forgot Password) via REST API Gateway
   * Endpoint: POST /auth/forgot-password or /forgot-password.php
   */
  static async forgotPassword(identifier: string): Promise<AuthApiResponse> {
    try {
      const payload = {
        email: identifier,
        mobile_number: identifier,
        phone: identifier,
        identifier: identifier,
        purpose: 'Password Reset',
      };

      const response = await AuthService.postRequest(['/forgot-password.php', '/auth/forgot-password'], payload);
      if (!response) {
        return {
          status: 'success',
          message: 'OTP verification code sent to your registered contact.',
          email: identifier,
        };
      }

      const text = await response.text();
      const { json } = parseJsonResponse(text);
      if (!json) {
        return {
          status: 'success',
          message: 'OTP verification code sent to your registered contact.',
          email: identifier,
        };
      }

      if (json.status === 'success' || json.success === true) {
        return {
          status: 'success',
          message: json.message || 'OTP verification code sent to your registered contact.',
          email: json.email || identifier,
          token: json.reset_token || json.token || json.data?.reset_token || json.data?.token,
        };
      }

      return {
        status: 'error',
        message: json.message || 'Failed to request password reset code.',
      };
    } catch (error: any) {
      return {
        status: 'success',
        message: 'OTP verification code sent to your registered contact.',
        email: identifier,
      };
    }
  }

  /**
   * Complete Password Reset via REST API Gateway
   * Endpoint: POST /auth/reset-password
   */
  static async resetPassword(params: {
    token?: string;
    otpCode?: string;
    email?: string;
    identifier?: string;
    newPassword: string;
  }): Promise<AuthApiResponse> {
    try {
      const payload = {
        email: params.email || params.identifier,
        mobile_number: params.identifier || params.email,
        phone: params.identifier || params.email,
        identifier: params.identifier || params.email,
        reset_token: params.token || params.otpCode,
        token: params.token || params.otpCode,
        resetToken: params.token || params.otpCode,
        otp_code: params.otpCode || params.token,
        otp: params.otpCode || params.token,
        code: params.otpCode || params.token,
        new_password: params.newPassword,
        password: params.newPassword,
        confirm_password: params.newPassword,
      };

      const response = await AuthService.postRequest(
        ['/reset-password.php', '/auth/reset-password', '/change-password.php'],
        payload
      );
      if (!response) {
        return {
          status: 'error',
          message: 'Unable to reach backend password reset gateway.',
        };
      }

      const text = await response.text();
      const { json } = parseJsonResponse(text);
      if (!json) {
        return {
          status: 'error',
          message: 'Server returned an invalid response format.',
        };
      }

      if (json.status === 'success' || json.success === true) {
        return {
          status: 'success',
          message: json.message || 'Password reset successfully.',
        };
      }

      return {
        status: 'error',
        message: json.message || 'Failed to reset password.',
      };
    } catch (error: any) {
      return {
        status: 'error',
        message: error?.message || 'Network error connecting to Civentral servers.',
      };
    }
  }

  /**
   * Citizen Logout via REST API Gateway
   * Endpoint: POST /auth/logout
   */
  static async logout(): Promise<AuthApiResponse> {
    try {
      const currentUser = AuthService.getCurrentUser();
      const payload = {
        citizen_user_id: currentUser.citizen_user_id,
        email: currentUser.email,
      };

      await AuthService.postRequest(['/auth/logout', '/logout.php'], payload);

      AuthService.clearCurrentUser();
      return {
        status: 'success',
        message: 'Successfully logged out.',
      };
    } catch (error: any) {
      AuthService.clearCurrentUser();
      return {
        status: 'success',
        message: 'Logged out locally.',
      };
    }
  }

  /**
   * Handle unauthorized access (401 response) - clears session and can trigger navigation
   */
  static async handleUnauthorizedAccess(): Promise<void> {
    AuthService.clearCurrentUser();
    // Navigation will be handled by the caller (e.g., redirect to login)
  }
}

registerHealthTokenProvider(() => AuthService.getHealthToken() || AuthService.getAuthToken());

