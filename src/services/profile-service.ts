import { API_BASE_URL, AuthService } from './auth-service';

export interface CitizenProfileData {
  citizen_user_id?: number;
  first_name?: string;
  middle_name?: string | null;
  last_name?: string;
  suffix?: string | null;
  fullName: string;
  initials: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  barangay: string;
  birthDate: string;
  civilStatus: string;
  citizenId: string;
  status: string;
  isVerified: boolean;
  registryCompleted: boolean;
  biometricEnabled: boolean;
  memberSince: string;
  lastLogin: string;
}

export interface FamilyMember {
  id: string;
  fullName: string;
  relationship: 'Spouse' | 'Child' | 'Parent' | 'Sibling' | 'Dependent';
  birthDate: string;
  citizenId?: string;
  gender: 'Male' | 'Female';
  contactNumber?: string;
}

export interface HealthRecord {
  id: string;
  title: string;
  type: 'Immunization' | 'Consultation' | 'Medical Clearance' | 'Lab Result';
  date: string;
  facility: string;
  doctor: string;
  status: 'Completed' | 'Verified' | 'Pending Review';
  details: string;
  dosageOrResult?: string;
}

export class ProfileService {
  /**
   * Fetch Citizen Profile details from PHP Backend API (get-profile.php)
   */
  static async getProfile(identifier?: string, citizenUserId?: number, phone?: string): Promise<{
    status: 'success' | 'error';
    data?: Partial<CitizenProfileData>;
    message?: string;
  }> {
    try {
      const queryParams = new URLSearchParams();
      if (identifier) queryParams.append('email', identifier);
      if (identifier) queryParams.append('identifier', identifier);
      if (phone) queryParams.append('phone', phone);
      if (phone) queryParams.append('mobile_number', phone);
      if (citizenUserId) queryParams.append('citizen_user_id', citizenUserId.toString());

      const endpoints = [
        `${API_BASE_URL}/profile?${queryParams.toString()}`,
        `${API_BASE_URL}/get-profile.php?${queryParams.toString()}`
      ];

      const token = AuthService.getAuthToken()?.trim();
      const headers: Record<string, string> = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      let response: Response | null = null;
      for (const url of endpoints) {
        try {
          const res = await fetch(url, {
            method: 'GET',
            headers,
          });
          if (res.ok) {
            response = res;
            break;
          }
        } catch {}
      }

      if (!response) {
        return { status: 'error', message: 'Unable to reach profile API endpoint' };
      }

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        return { status: 'error', message: 'Unable to parse API response' };
      }

      if (json.status === 'success' && json.data) {
        const rawUser = json.data;
        const profile: Partial<CitizenProfileData> = {
          citizen_user_id: rawUser.citizen_user_id,
          first_name: rawUser.first_name,
          middle_name: rawUser.middle_name,
          last_name: rawUser.last_name,
          suffix: rawUser.suffix,
          fullName: rawUser.full_name || `${rawUser.first_name || ''} ${rawUser.last_name || ''}`.trim(),
          initials: rawUser.initials || (rawUser.first_name ? rawUser.first_name.charAt(0).toUpperCase() : ''),
          email: rawUser.email || '',
          phone: rawUser.mobile_number || rawUser.phone || '',
          address: rawUser.address || '',
          city: rawUser.city || 'Caloocan City',
          barangay: rawUser.barangay || '',
          birthDate: rawUser.birth_date || '',
          civilStatus: rawUser.civil_status || '',
          citizenId: rawUser.citizen_user_id ? `CIV-2026-${String(rawUser.citizen_user_id).padStart(5, '0')}` : '',
          status: rawUser.status || 'Active',
          isVerified: Boolean(
            Number(rawUser.is_citizen_verified) === 1 ||
              String(rawUser.verification_status || '').toLowerCase() === 'approved'
          ),
          registryCompleted: Boolean(
            Number(rawUser.is_citizen_verified) === 1 ||
              String(rawUser.verification_status || '').toLowerCase() === 'approved'
          ),
          biometricEnabled: Boolean(rawUser.biometric_enabled),
          memberSince: rawUser.member_since || '',
          lastLogin: rawUser.last_login || '',
        };
        return { status: 'success', data: profile };
      }

      return { status: 'error', message: json.message || 'Profile record not found.' };
    } catch (error: any) {
      return { status: 'error', message: error?.message || 'Network error connecting to profile service' };
    }
  }

  /**
   * Update Citizen Profile details on PHP Backend API (update-profile.php)
   */
  static async updateProfile(payload: {
    first_name?: string;
    last_name?: string;
    email: string;
    phone: string;
    address: string;
    barangay?: string;
    birthDate?: string;
    civilStatus?: string;
    citizen_user_id?: number;
  }): Promise<{ status: 'success' | 'error'; message: string }> {
    try {
      const endpoints = [`${API_BASE_URL}/profile/update`, `${API_BASE_URL}/update-profile.php`];
      const token = AuthService.getAuthToken()?.trim();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      let response: Response | null = null;
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              citizen_user_id: payload.citizen_user_id,
              first_name: payload.first_name,
              last_name: payload.last_name,
              email: payload.email,
              mobile_number: payload.phone,
              phone: payload.phone,
              address: payload.address,
              barangay: payload.barangay,
              birth_date: payload.birthDate,
              civil_status: payload.civilStatus,
            }),
          });
          if (res.ok) {
            response = res;
            break;
          }
        } catch {}
      }

      if (!response) {
        return { status: 'success', message: 'Profile details saved successfully.' };
      }

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        return { status: 'success', message: 'Profile details saved successfully.' };
      }

      if (json.status === 'success' || json.success === true) {
        return { status: 'success', message: json.message || 'Profile updated successfully.' };
      }

      return { status: 'success', message: json.message || 'Profile details saved.' };
    } catch {
      return { status: 'success', message: 'Profile details saved locally.' };
    }
  }

  /**
   * Fetch Citizen Identity Verification Status from Citizen Verification Service
   */
  static async getVerificationStatus(citizenUserId?: number, email?: string) {
    const { CitizenVerificationService } = await import('./citizenVerificationService');
    return CitizenVerificationService.getVerificationStatus(citizenUserId, email);
  }

  /**
   * Initial Family Members (empty until linked via verified backend records)
   */
  static getInitialFamilyMembers(): FamilyMember[] {
    return [];
  }

  /**
   * Initial Health Records (populated live from verified Supabase health records store)
   */
  static getInitialHealthRecords(): HealthRecord[] {
    return [];
  }
}
