import { useTheme } from '@/src/context/ThemeContext';
import { HealthAccessState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export interface HealthVerificationGateCardProps {
  accessState: HealthAccessState;
  error?: string | null;
  onRetry?: () => void;
}

export function HealthVerificationGateCard({
  accessState,
  error,
  onRetry,
}: HealthVerificationGateCardProps) {
  const router = useRouter();
  const { isDarkMode: dm } = useTheme();

  if (accessState !== 'unauthenticated' && accessState !== 'unverified' && accessState !== 'error') {
    return null;
  }

  const isUnverified = accessState === 'unverified';
  const isUnauthenticated = accessState === 'unauthenticated';

  const iconName: keyof typeof Ionicons.glyphMap = isUnverified
    ? 'shield-checkmark-outline'
    : isUnauthenticated
      ? 'lock-closed-outline'
      : 'cloud-offline-outline';

  const accent = isUnverified ? '#D97706' : isUnauthenticated ? '#2563EB' : '#EF4444';

  const title = isUnverified
    ? 'Verified Citizen Account Required'
    : isUnauthenticated
      ? 'Sign In to Access Health Records'
      : 'Unable to Sync Health Records';

  const description = isUnverified
    ? 'To protect your health privacy, only CIVentral-verified citizens can view and submit their own Health & Sanitation records.'
    : isUnauthenticated
      ? 'Sign in with your verified CIVentral citizen account to view your appointments, permits, and requests.'
      : error || 'Please check your connection and try syncing again.';

  const ctaLabel = isUnverified
    ? 'Verify Citizen Account'
    : isUnauthenticated
      ? 'Sign In'
      : 'Try Again';

  const handlePress = () => {
    if (isUnverified) {
      router.push('/(auth)/verify-citizen' as any);
    } else if (isUnauthenticated) {
      router.push('/(auth)/login' as any);
    } else {
      onRetry?.();
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: dm ? '#3A506B' : `${accent}44`,
          backgroundColor: dm ? '#1C2541' : '#FFFFFF',
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: `${accent}1A` }]}>
        <Ionicons name={iconName} size={24} color={accent} />
      </View>
      <Text style={[styles.title, dm && { color: '#F8FAFC' }]}>{title}</Text>
      <Text style={[styles.description, dm && { color: '#94A3B8' }]}>{description}</Text>
      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.button, { backgroundColor: accent }]}
        onPress={handlePress}
      >
        <Text style={styles.buttonText}>{ctaLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    marginBottom: 16,
    alignItems: 'center',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 14,
  },
  button: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
