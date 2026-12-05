import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Badge } from '@/src/components/ui/Badge';
import { OfficialCitizenCard } from '../../components/OfficialCitizenCard';

const CITY_NAME = (process.env.EXPO_PUBLIC_CITY_NAME || '').trim() || 'Caloocan City';
const CITY_SHORT = CITY_NAME.replace(/\s+City$/i, '').trim() || 'Caloocan';
const CITY_UPPER = CITY_NAME.toUpperCase();

export interface CitizenQrModalProps {
  visible: boolean;
  onClose: () => void;
  isCitizenApproved: boolean;
  isGuestMode: boolean;
  effectiveCitizenIdNumber: string;
  verificationData?: any;
  userProfile: {
    fullName?: string;
    [key: string]: any;
  };
  isDarkMode: boolean;
}

export function CitizenQrModal(props: CitizenQrModalProps) {
  if (!props.visible) {
    return null;
  }
  return <CitizenQrModalContent {...props} />;
}

function CitizenQrModalContent({
  visible,
  onClose,
  isCitizenApproved,
  isGuestMode,
  effectiveCitizenIdNumber,
  verificationData,
  userProfile,
  isDarkMode,
}: CitizenQrModalProps) {
  const safeId = effectiveCitizenIdNumber || 'CIV-2026-00001';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={[
          localStyles.modalOverlay,
          isCitizenApproved && { padding: 12 },
        ]}
      >
        <View
          style={[
            localStyles.qrModalContainer,
            isCitizenApproved && { padding: 16, maxHeight: '90%' },
            isDarkMode && {
              backgroundColor: '#1C2541',
              borderColor: '#3A506B',
              borderWidth: 1,
            },
          ]}
        >
          <View style={localStyles.qrModalHeader}>
            <Text
              style={[
                localStyles.qrModalTitle,
                isDarkMode && { color: '#F8FAFC' },
              ]}
            >
              {isCitizenApproved ? 'Official Digital Citizen ID' : `${CITY_SHORT} Resident Pass`}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.7}
              style={[
                localStyles.closeBtn,
                isDarkMode && { backgroundColor: '#0B132B' },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text
                style={[
                  localStyles.closeBtnText,
                  isDarkMode && { color: '#F8FAFC' },
                ]}
              >
                ✕
              </Text>
            </TouchableOpacity>
          </View>

          {isCitizenApproved ? (
            <ScrollView
              style={{ width: '100%' }}
              contentContainerStyle={{ paddingBottom: 4 }}
              showsVerticalScrollIndicator={false}
            >
              <OfficialCitizenCard
                first_name={verificationData?.first_name || userProfile.first_name}
                middle_name={verificationData?.middle_name || userProfile.middle_name}
                last_name={verificationData?.last_name || userProfile.last_name}
                suffix={verificationData?.suffix || userProfile.suffix}
                birth_date={verificationData?.birth_date || userProfile.birthDate}
                civil_status={verificationData?.civil_status || userProfile.civilStatus}
                sex={verificationData?.sex || 'Male'}
                street_address={verificationData?.street_address || userProfile.address}
                barangay={verificationData?.barangay || userProfile.barangay}
                district={verificationData?.district || 'District 1'}
                citizen_id_number={safeId}
                photo_1x1_url={verificationData?.photo_1x1_url || userProfile?.photo_1x1_url}
                signature_photo_url={verificationData?.signature_photo_url}
                qr_token={verificationData?.qr_code_token || verificationData?.qr_token}
                reviewed_at={verificationData?.reviewed_at}
                submitted_at={verificationData?.submitted_at}
                valid_until={verificationData?.valid_until}
                is_pwd={!!(verificationData?.is_pwd || verificationData?.pwd)}
                is_non_resident={
                  !!(verificationData?.is_non_resident || verificationData?.non_resident)
                }
                is_solo_parent={
                  !!(verificationData?.is_solo_parent || verificationData?.solo_parent)
                }
                sector_id_number={verificationData?.sector_id_number || null}
                blood_type={verificationData?.blood_type}
                emergency_contact={verificationData?.emergency_contact}
                showStatusBanner={false}
                showPrintActions={true}
              />
            </ScrollView>
          ) : (
            <>
              <View style={localStyles.qrCodeBox}>
                <QRCode
                  value={
                    verificationData?.qr_code_token
                      ? `CIVENTRAL:ID:${safeId}|TOKEN:${verificationData.qr_code_token}`
                      : `CIVENTRAL:CITIZEN_ID:${safeId}`
                  }
                  size={180}
                  backgroundColor="#FFFFFF"
                  color="#0F172A"
                />
              </View>

              <Text
                style={[localStyles.qrCitizenName, isDarkMode && { color: '#F8FAFC' }]}
              >
                {userProfile.fullName || 'Citizen Resident'}
              </Text>
              <Text
                style={[localStyles.qrCitizenId, isDarkMode && { color: '#38BDF8' }]}
              >
                {safeId}
              </Text>
              <View style={localStyles.qrBadgeWrapper}>
                <Badge
                  label={
                    isGuestMode
                      ? `GUEST PASS • ${CITY_UPPER}`
                      : `ACTIVE RESIDENT • ${CITY_UPPER}`
                  }
                  variant={isGuestMode ? 'neutral' : 'info'}
                />
              </View>

              <Text
                style={[localStyles.qrInstruction, isDarkMode && { color: '#CBD5E1' }]}
              >
                Scan this QR code at {CITY_SHORT} City Hall entry points, Barangay Health
                Centers, or Civic Service counters to verify your citizen profile.
              </Text>
            </>
          )}

          <TouchableOpacity
            style={[
              localStyles.qrCloseActionBtn,
              isCitizenApproved && { marginTop: 12 },
            ]}
            onPress={onClose}
            activeOpacity={0.85}
          >
            <Text style={localStyles.qrCloseActionText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const localStyles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  qrModalContainer: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  qrModalHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  qrModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
  },
  qrCodeBox: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  qrCitizenName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  qrCitizenId: {
    fontSize: 13,
    fontWeight: '700',
    color: '#176B87',
    marginTop: 4,
    marginBottom: 10,
  },
  qrBadgeWrapper: {
    marginBottom: 12,
  },
  qrInstruction: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  qrCloseActionBtn: {
    width: '100%',
    backgroundColor: '#176B87',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCloseActionText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
