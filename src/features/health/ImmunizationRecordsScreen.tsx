import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export interface ImmunizationRecordsScreenProps {
  visible?: boolean;
  onClose?: () => void;
}

function ImmunizationContent({
  onClose,
  compact,
}: {
  onClose?: () => void;
  compact?: boolean;
}) {
  const { isDarkMode } = useTheme();
  const { records: allRecords, loading, accessState, error, refresh } = useHealthRecordsState();

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const immunizationRecords = useMemo(
    () => allRecords.filter((r) => r.category === 'IMMUNIZATION RECORD'),
    [allRecords]
  );

  const isBlocked = accessState === 'unverified' || accessState === 'unauthenticated';

  return (
    <SafeAreaView
      style={[
        styles.container,
        compact && styles.sheetContainer,
        isDarkMode && { backgroundColor: '#0B132B' },
      ]}
    >
      <View
        style={[
          styles.header,
          isDarkMode && { backgroundColor: '#1C2541', borderBottomColor: '#3A506B' },
        ]}
      >
        <View>
          <Text style={[styles.title, isDarkMode && { color: '#F8FAFC' }]}>
            Immunization Records
          </Text>
          <Text style={styles.subtitle}>Verified Health Passport</Text>
        </View>
        {onClose ? (
          <TouchableOpacity
            accessibilityLabel="Close immunization records"
            onPress={onClose}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={24} color="#64748B" />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        style={styles.recordsScroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <HealthVerificationGateCard
          accessState={accessState}
          error={error}
          onRetry={refresh}
        />

        {!isBlocked && loading && immunizationRecords.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <ActivityIndicator size="small" color="#F59E0B" />
            <Text style={[styles.emptySub, isDarkMode && { color: '#94A3B8' }]}>
              Loading your verified immunization records...
            </Text>
          </View>
        ) : !isBlocked && immunizationRecords.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <Ionicons name="medkit-outline" size={28} color="#F59E0B" />
            <Text style={[styles.emptyTitle, isDarkMode && { color: '#F8FAFC' }]}>
              No Immunization Records Yet
            </Text>
            <Text style={[styles.emptySub, isDarkMode && { color: '#94A3B8' }]}>
              Verified vaccination records administered by Caloocan City Health staff will appear here automatically.
            </Text>
          </View>
        ) : (
          immunizationRecords.map((record) => {
            const isVerified = /verified|completed|approved/i.test(record.status);
            const statusColor = isVerified ? '#10B981' : '#F59E0B';
            return (
              <View
                key={record.id}
                style={[
                  styles.vaccineCard,
                  isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                ]}
              >
                <View style={styles.vaccineTopRow}>
                  <Text style={[styles.vaccineName, isDarkMode && { color: '#F8FAFC' }]}>
                    {record.title}
                  </Text>
                  <View style={styles.qrTag}>
                    <Text style={styles.qrTagText}>QR Certified</Text>
                  </View>
                </View>
                <Text style={[styles.vaccineMeta, isDarkMode && { color: '#94A3B8' }]}>
                  {record.address}
                </Text>
                <View style={styles.vaccineBottomRow}>
                  <View style={styles.statusDetails}>
                    <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                    <Text style={[styles.statusText, { color: statusColor }]}>{record.status}</Text>
                    <Text style={styles.dateText}>• {record.certificateDate}</Text>
                  </View>
                  <Ionicons
                    name={isVerified ? 'checkmark-circle' : 'time-outline'}
                    size={22}
                    color={statusColor}
                  />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ImmunizationRecordsScreen({
  visible = true,
  onClose,
}: ImmunizationRecordsScreenProps) {
  if (!onClose) {
    return <ImmunizationContent />;
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheetWrapper}>
          <ImmunizationContent onClose={onClose} compact />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetWrapper: {
    height: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  closeButton: {
    padding: 6,
  },
  recordsScroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  vaccineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 12,
  },
  vaccineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  vaccineName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  vaccineMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  qrTag: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  qrTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  vaccineBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  statusDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dateText: {
    fontSize: 12,
    color: '#64748B',
  },
});

export default ImmunizationRecordsScreen;
