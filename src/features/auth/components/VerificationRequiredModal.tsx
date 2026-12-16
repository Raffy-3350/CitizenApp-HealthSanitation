import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IconSymbol } from '@/src/components/ui/icon-symbol';

export interface VerificationRequiredModalProps {
  visible: boolean;
  reason: 'unverified' | 'unreachable';
  verificationStatus?: string;
  message: string;
  onVerifyNow: () => void;
  onRetry?: () => void;
  onContinueAsGuest: () => void;
  onBackToLogin: () => void;
}

function getStatusBadge(
  reason: 'unverified' | 'unreachable',
  status?: string
): { label: string; bg: string; fg: string } {
  if (reason === 'unreachable') {
    return { label: 'VERIFICATION UNAVAILABLE', bg: '#FEE2E2', fg: '#B91C1C' };
  }
  const norm = (status || '').trim().toLowerCase();
  if (norm === 'pending' || norm === 'under_review') {
    return { label: 'UNDER REVIEW', bg: '#FEF3C7', fg: '#B45309' };
  }
  if (norm === 'returned_for_correction') {
    return { label: 'ACTION REQUIRED', bg: '#FFEDD5', fg: '#C2410C' };
  }
  if (norm === 'rejected') {
    return { label: 'VERIFICATION REJECTED', bg: '#FEE2E2', fg: '#B91C1C' };
  }
  return { label: 'NOT VERIFIED', bg: '#E0F2FE', fg: '#0369A1' };
}

export function VerificationRequiredModal({
  visible,
  reason,
  verificationStatus,
  message,
  onVerifyNow,
  onRetry,
  onContinueAsGuest,
  onBackToLogin,
}: VerificationRequiredModalProps) {
  const badge = getStatusBadge(reason, verificationStatus);
  const normStatus = (verificationStatus || '').trim().toLowerCase();
  const isInReview = normStatus === 'pending' || normStatus === 'under_review';

  const primaryLabel =
    reason === 'unreachable'
      ? 'Try Again'
      : isInReview
        ? 'View Verification Status'
        : 'Verify Account Now';

  const handlePrimaryPress = () => {
    if (reason === 'unreachable') {
      (onRetry || onBackToLogin)();
      return;
    }
    onVerifyNow();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onBackToLogin}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View
            style={[
              styles.iconBox,
              { backgroundColor: reason === 'unreachable' ? '#FEF2F2' : '#EFF6FF' },
            ]}
          >
            <IconSymbol
              name={reason === 'unreachable' ? 'exclamationmark.triangle.fill' : 'lock.shield.fill'}
              size={30}
              color={reason === 'unreachable' ? '#DC2626' : '#165B7E'}
            />
          </View>

          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
          </View>

          <Text style={styles.title}>
            {reason === 'unreachable'
              ? 'Could Not Verify Account'
              : 'Citizen Verification Required'}
          </Text>

          <Text style={styles.message}>{message}</Text>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handlePrimaryPress}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={onContinueAsGuest}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryBtnText}>Continue as Guest</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tertiaryBtn}
            onPress={onBackToLogin}
            activeOpacity={0.75}
          >
            <Text style={styles.tertiaryBtnText}>Back to Login</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 22,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#165B7E',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  secondaryBtnText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  tertiaryBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  tertiaryBtnText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
