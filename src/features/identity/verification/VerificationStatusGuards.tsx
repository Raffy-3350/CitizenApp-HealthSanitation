import React from 'react';
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { AuthService } from '@/src/services/auth-service';
import { resolveCitizenCategory } from '../components/OfficialCitizenCard';
import { styles } from '../styles/VerifyCitizenScreen.styles';
import { CITY_HOTLINE, CITY_NAME, CITY_SHORT } from './types';

/**
 * Matches all approved/post-approval verification lifecycle states so verified
 * citizens are prevented from submitting duplicate verification requests.
 */
export function isApprovedVerificationStatus(status?: string | null): boolean {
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

export interface VerificationStatusGuardsProps {
  isGuest: boolean;
  isLoadingStatus: boolean;
  appStatus: string | null;
  appData: any | null;
  onRefreshStatus: () => void;
  router: ReturnType<typeof useRouter>;
  isDarkMode: boolean;
}

export function VerificationStatusGuards({
  isGuest,
  isLoadingStatus,
  appStatus,
  appData,
  onRefreshStatus,
  router,
  isDarkMode,
}: VerificationStatusGuardsProps) {
  const dmCard = isDarkMode ? '#1C2541' : '#FFFFFF';
  const dmBorder = isDarkMode ? '#3A506B' : '#E2E8F0';
  const dmText = isDarkMode ? '#FFFFFF' : '#0F172A';

  if (isGuest) {
    return (
      <View style={[styles.card, styles.guardCard, { backgroundColor: dmCard, borderColor: dmBorder }]}>
        <View
          style={[
            styles.guardIconBox,
            {
              backgroundColor: isDarkMode ? '#0F2942' : '#EFF6FF',
              borderWidth: 2,
              borderColor: isDarkMode ? '#1E3A8A' : '#BFDBFE',
            },
          ]}
        >
          <IconSymbol
            name="lock.shield.fill"
            size={32}
            color={isDarkMode ? '#38BDF8' : '#165B7E'}
          />
        </View>
        <Text style={[styles.guardTitle, { color: dmText }]}>Account Required</Text>
        <Text
          style={[
            styles.guardSubtitle,
            { color: isDarkMode ? '#CBD5E1' : '#64748B', marginBottom: 24, paddingHorizontal: 8 },
          ]}
        >
          You must be signed in to an active {CITY_NAME} citizen account to submit citizen verification and receive an official Digital ID.
        </Text>

        <View style={{ width: '100%', gap: 10 }}>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: '#165B7E', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }]}
            onPress={() => router.push('/(auth)/login' as any)}
            activeOpacity={0.85}
          >
            <IconSymbol name="person.fill" size={16} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Sign In</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.primaryButton,
              {
                backgroundColor: isDarkMode ? '#0F2942' : '#EFF6FF',
                borderWidth: 1.5,
                borderColor: isDarkMode ? '#1E40AF' : '#BFDBFE',
                flexDirection: 'row',
                gap: 8,
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
            onPress={() => router.push('/(auth)/register' as any)}
            activeOpacity={0.85}
          >
            <IconSymbol
              name="person.2.fill"
              size={16}
              color={isDarkMode ? '#38BDF8' : '#165B7E'}
            />
            <Text
              style={[
                styles.primaryButtonText,
                { color: isDarkMode ? '#38BDF8' : '#165B7E' },
              ]}
            >
              Create Account
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={{ paddingVertical: 12, alignItems: 'center' }}
            onPress={() => router.replace('/(tabs)' as any)}
            activeOpacity={0.7}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '600',
                color: isDarkMode ? '#94A3B8' : '#64748B',
                textDecorationLine: 'underline',
              }}
            >
              Return to Home
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (isLoadingStatus) {
    return (
      <View style={[styles.card, styles.guardCard, { backgroundColor: dmCard, borderColor: dmBorder }]}>
        <ActivityIndicator size="large" color="#0284C7" style={{ marginBottom: 16 }} />
        <Text style={[styles.guardTitle, { color: dmText, fontSize: 17 }]}>Checking Verification Status...</Text>
        <Text style={[styles.guardSubtitle, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>
          Connecting to {CITY_NAME} Civil &amp; Barangay Registry database
        </Text>
      </View>
    );
  }

  if ((appStatus === 'Pending' || appStatus === 'Under_Review') && appData) {
    return (
      <View style={[styles.card, styles.guardCard, { backgroundColor: dmCard, borderColor: isDarkMode ? '#F59E0B' : '#FDE68A' }]}>
        <View style={[styles.guardIconBox, { backgroundColor: isDarkMode ? '#78350F' : '#FEF3C7' }]}>
          <IconSymbol name="clock.fill" size={32} color="#D97706" />
        </View>
        <Text style={[styles.guardTitle, { color: dmText }]}>Application Under Review</Text>
        <Text style={[styles.guardSubtitle, { color: isDarkMode ? '#CBD5E1' : '#64748B' }]}>
          Your citizen verification application has been submitted and is currently queued for evaluation by the {CITY_NAME} Civil &amp; Barangay Registry.
        </Text>

        <View style={[styles.guardDetailsBox, { backgroundColor: isDarkMode ? '#152238' : '#F8FAFC', borderColor: dmBorder }]}>
          <View style={[styles.guardRow, { borderBottomColor: dmBorder }]}>
            <Text style={[styles.guardRowLabel, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Applicant Name</Text>
            <Text style={[styles.guardRowValue, { color: dmText }]}>{appData?.first_name} {appData?.last_name}</Text>
          </View>
          <View style={[styles.guardRow, { borderBottomColor: dmBorder }]}>
            <Text style={[styles.guardRowLabel, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Application Status</Text>
            <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
              <Text style={{ color: '#B45309', fontWeight: '800', fontSize: 11 }}>IN REVIEW</Text>
            </View>
          </View>
          <View style={[styles.guardRow, { borderBottomColor: dmBorder }]}>
            <Text style={[styles.guardRowLabel, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Document Type</Text>
            <Text style={[styles.guardRowValue, { color: dmText }]}>{appData?.valid_id_type || 'Government ID'}</Text>
          </View>
          <View style={[styles.guardRow, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.guardRowLabel, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Barangay</Text>
            <Text style={[styles.guardRowValue, { color: dmText }]}>{appData?.barangay || CITY_NAME}</Text>
          </View>
        </View>

        <Text style={{ fontSize: 12, color: isDarkMode ? '#94A3B8' : '#64748B', textAlign: 'center', marginBottom: 20, lineHeight: 18 }}>
          New submissions are locked while your current application is under review. You will receive an update once an administrator verifies your application.
        </Text>

        <TouchableOpacity
          style={[styles.primaryButton, { width: '100%', marginBottom: 12 }]}
          onPress={onRefreshStatus}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryButtonText}>Refresh Application Status</Text>
        </TouchableOpacity>

        {AuthService.isCitizenVerified() ? (
          <TouchableOpacity
            style={[styles.secondaryButton, { width: '100%' }, isDarkMode && { backgroundColor: '#152238', borderColor: dmBorder }]}
            onPress={() => router.replace('/(tabs)')}
            activeOpacity={0.85}
          >
            <Text style={[styles.secondaryButtonText, isDarkMode && { color: '#CBD5E1' }]}>Back to Dashboard</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              style={[styles.secondaryButton, { width: '100%', marginBottom: 10 }, isDarkMode && { backgroundColor: '#152238', borderColor: dmBorder }]}
              onPress={() => {
                AuthService.clearCurrentUser();
                router.replace('/(auth)' as any);
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.secondaryButtonText, isDarkMode && { color: '#CBD5E1' }]}>Return to Login</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ paddingVertical: 8, alignItems: 'center' }}
              onPress={() => {
                AuthService.setGuestMode(true);
                router.replace({ pathname: '/(tabs)', params: { isGuest: 'true' } } as any);
              }}
              activeOpacity={0.75}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '600',
                  color: isDarkMode ? '#94A3B8' : '#64748B',
                  textDecorationLine: 'underline',
                }}
              >
                Continue as Guest
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  if (isApprovedVerificationStatus(appStatus) && appData) {
    const classification = resolveCitizenCategory(
      appData?.birth_date,
      !!(appData?.is_pwd || appData?.pwd),
      !!(appData?.is_non_resident || appData?.non_resident)
    );
    const fullName = `${appData?.first_name || ''} ${appData?.last_name || ''}`.trim() || 'Verified Citizen Resident';
    const rawApprovalDate = appData?.reviewed_at || appData?.updated_at || appData?.submitted_at;
    const formattedApprovalDate = rawApprovalDate
      ? String(rawApprovalDate).split(' ')[0]
      : 'Verified';

    return (
      <View style={{ width: '100%', gap: 16 }}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDarkMode ? '#064E3B' : '#ECFDF5',
              borderColor: '#10B981',
              borderWidth: 1.5,
              padding: 18,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
            },
          ]}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: '#10B981',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconSymbol name="checkmark.seal.fill" size={28} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: isDarkMode ? '#A7F3D0' : '#065F46' }}>
              Citizen Verification Approved
            </Text>
            <Text style={{ fontSize: 12.5, color: isDarkMode ? '#D1FAE5' : '#047857', marginTop: 2 }}>
              Official Resident of {CITY_NAME}
            </Text>
          </View>
          <View
            style={{
              backgroundColor: '#10B981',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 12,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>VERIFIED</Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: dmCard, borderColor: dmBorder, borderWidth: 1, borderRadius: 16, padding: 18 },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <Text style={[styles.cardTitle, { color: dmText, marginBottom: 0 }]}>
              Verified Citizen Record
            </Text>
            <View
              style={{
                backgroundColor: classification.badgeBg,
                paddingHorizontal: 9,
                paddingVertical: 3,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: `${classification.accentColor}35`,
              }}
            >
              <Text style={{ color: classification.badgeText, fontSize: 10.5, fontWeight: '800' }}>
                {classification.title}
              </Text>
            </View>
          </View>

          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: dmBorder }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Full Name</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: dmText }}>{fullName}</Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: dmBorder }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Citizen ID / Registry No.</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#0284C7' }}>
                {appData?.citizen_id_number || appData?.reference_no || 'Verified'}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: dmBorder }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Legislative District</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: dmText }}>
                {appData?.district || CITY_NAME}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: dmBorder }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Registered Barangay</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: dmText }}>
                {appData?.barangay || CITY_NAME}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: dmBorder }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Primary Valid ID</Text>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: dmText }}>
                {appData?.valid_id_type || 'Government ID'}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? '#94A3B8' : '#64748B' }}>Approval Date</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: isDarkMode ? '#10B981' : '#059669' }}>
                {formattedApprovalDate}
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: isDarkMode ? '#0B2545' : '#F0F9FF',
              borderColor: '#0284C7',
              borderWidth: 1.5,
              borderRadius: 16,
              padding: 18,
              gap: 10,
            },
          ]}
        >
          <Text style={{ fontSize: 15, fontWeight: '800', color: isDarkMode ? '#7DD3FC' : '#0F4C64' }}>
            Your {CITY_SHORT} Citizen Pass &amp; Digital QR ID are Ready
          </Text>
          <Text style={{ fontSize: 12.5, color: isDarkMode ? '#CBD5E1' : '#475569', lineHeight: 18 }}>
            Access your official Digital Resident QR ID, verified civil records, and full civic services directly from your Citizen Profile.
          </Text>
          <TouchableOpacity
            style={[styles.primaryButton, { width: '100%', backgroundColor: '#0F4C64', marginTop: 4 }]}
            onPress={() =>
              router.replace({
                pathname: '/(tabs)/profile',
                params: { openDigitalId: 'true' },
              } as any)
            }
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>View Digital Citizen ID &amp; Credentials</Text>
          </TouchableOpacity>
        </View>

        <View style={{ gap: 10 }}>
          <TouchableOpacity
            style={[styles.primaryButton, { width: '100%' }]}
            onPress={onRefreshStatus}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <IconSymbol name="arrow.clockwise" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Refresh Verification Status</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              { width: '100%' },
              isDarkMode && { backgroundColor: '#152238', borderColor: dmBorder },
            ]}
            onPress={() => router.replace('/(tabs)')}
            activeOpacity={0.85}
          >
            <Text style={[styles.secondaryButtonText, isDarkMode && { color: '#CBD5E1' }]}>
              Return to Dashboard
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return null;
}

export function VerificationReworkBanners({
  appStatus,
  appData,
}: {
  appStatus: string | null;
  appData: any | null;
}) {
  if (appStatus === 'Returned_For_Correction') {
    return (
      <View style={styles.reworkBanner}>
        <View style={styles.reworkBannerHeader}>
          <IconSymbol name="exclamationmark.triangle.fill" size={24} color="#EA580C" />
          <Text style={styles.reworkBannerTitle}>Correction Required by Civil Registry</Text>
        </View>
        <View style={styles.reworkRemarksBox}>
          <Text style={styles.reworkRemarksLabel}>Official Reviewer Remarks:</Text>
          <Text style={styles.reworkRemarksText}>
            {appData?.admin_action_notes || appData?.rejection_reason || 'Please correct the indicated details or re-upload clearer photos.'}
          </Text>
        </View>
        <Text style={styles.reworkInstructionsText}>
          Your previously submitted details have been pre-filled. Please make the necessary corrections, upload any required assets, and tap &quot;Resubmit Corrected Application&quot;.
        </Text>
      </View>
    );
  }

  if (appStatus === 'Rejected') {
    return (
      <View style={[styles.reworkBanner, { borderColor: '#DC2626', backgroundColor: '#FEF2F2', marginBottom: 16 }]}>
        <View style={styles.reworkBannerHeader}>
          <IconSymbol name="xmark.octagon.fill" size={24} color="#DC2626" />
          <Text style={[styles.reworkBannerTitle, { color: '#DC2626' }]}>Previous Application Was Rejected</Text>
        </View>
        <View style={[styles.reworkRemarksBox, { backgroundColor: '#FEE2E2' }]}>
          <Text style={[styles.reworkRemarksLabel, { color: '#991B1B' }]}>Rejection Reason:</Text>
          <Text style={[styles.reworkRemarksText, { color: '#7F1D1D' }]}>
            {appData?.rejection_reason || 'Application did not meet registry verification criteria.'}
          </Text>
        </View>
        <Text style={[styles.reworkInstructionsText, { color: '#991B1B' }]}>
          You may review your details below, attach the required clear valid identification, and submit a fresh application.
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#FECACA' }}>
          <IconSymbol name="phone.fill" size={14} color="#DC2626" />
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#991B1B' }}>
            {CITY_SHORT} Civic Inquiries &amp; Appeals Hotline: {CITY_HOTLINE}
          </Text>
        </View>
      </View>
    );
  }

  return null;
}
