import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { buildRequestTimeline } from '@/src/features/services/request-timeline';
import { useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CATEGORY_WORKSPACE_ROUTES: Record<string, { route: string; label: string }> = {
  APPOINTMENT: { route: '/health/appointments', label: 'View All Appointments' },
  'SANITATION PERMIT': { route: '/health/permits', label: 'View All Sanitation Permits' },
  'WASTEWATER SERVICE': { route: '/health/wastewater', label: 'View All Wastewater Services' },
  'FILED REPORT': { route: '/health/reports', label: 'View All Filed Reports' },
  'IMMUNIZATION RECORD': { route: '/health/immunizations', label: 'View Immunization Logs' },
};

export default function HealthTransactionDetailsRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const params = useLocalSearchParams<{ id?: string; category?: string }>();
  const { records, accessState, error, refresh } = useHealthRecordsState();
  const dm = isDarkMode;

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const record = useMemo(
    () => records.find((r) => r.id === params.id),
    [records, params.id],
  );

  const timeline = useMemo(
    () => (record ? buildRequestTimeline(record) : null),
    [record],
  );

  const workspaceTarget =
    CATEGORY_WORKSPACE_ROUTES[record?.category || params.category || ''] || {
      route: '/health',
      label: 'Open Health Hub',
    };

  return (
    <View style={[styles.container, dm && { backgroundColor: '#0B132B' }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 110, 128) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <IconSymbol
              name="chevron.left"
              size={18}
              color={dm ? '#F8FAFC' : '#0F172A'}
            />
          </TouchableOpacity>
          <View style={styles.headerTextCol}>
            <Text style={[styles.headerTitle, dm && { color: '#F8FAFC' }]}>
              {record?.certificateTitle || 'Health Record Details'}
            </Text>
            <Text style={[styles.headerSub, dm && { color: '#94A3B8' }]}>
              Caloocan City Health & Sanitation
            </Text>
          </View>
        </View>

        <HealthVerificationGateCard
          accessState={accessState}
          error={error}
          onRetry={refresh}
        />

        {!record ? (
          <View
            style={[
              styles.card,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
              { alignItems: 'center', paddingVertical: 32, gap: 10 },
            ]}
          >
            <Ionicons name="document-text-outline" size={32} color="#94A3B8" />
            <Text style={[styles.subjectName, dm && { color: '#F8FAFC' }]}>
              Record Not Found
            </Text>
            <Text style={[styles.subjectType, dm && { color: '#94A3B8' }]}>
              The requested health transaction could not be located.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <View style={styles.topSection}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: `${record.color}20` },
                ]}
              >
                <Ionicons name={record.icon} size={30} color={record.color} />
              </View>
              <Text style={[styles.certLabel, { color: record.color }]}>
                {record.certificateLabel}
              </Text>
              <Text style={[styles.certId, { color: record.color }]}>
                {record.id}
              </Text>
              <Text style={[styles.subjectName, dm && { color: '#F8FAFC' }]}>
                {record.certificateSubject}
              </Text>
              <Text style={[styles.subjectType, dm && { color: '#94A3B8' }]}>
                {record.certificateType}
              </Text>
            </View>

            <View
              style={[
                styles.qrBox,
                dm && { backgroundColor: '#0F172A', borderColor: '#3A506B' },
              ]}
            >
              <View
                style={[
                  styles.qrIconWrap,
                  dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                ]}
              >
                <Ionicons name="qr-code-outline" size={44} color={record.color} />
              </View>
              <Text style={[styles.qrCodeText, { color: record.statusColor }]}>
                {record.status.toUpperCase()} - {record.qrId}
              </Text>
              <Text style={[styles.qrHint, dm && { color: '#CBD5E1' }]}>
                {record.certificateHint}
              </Text>
            </View>

            <View style={[styles.detailList, dm && { borderTopColor: '#3A506B' }]}>
              <View style={[styles.detailRow, dm && { borderBottomColor: '#3A506B' }]}>
                <Text style={styles.detailLabel}>Address:</Text>
                <Text style={[styles.detailValue, dm && { color: '#F8FAFC' }]}>
                  {record.address}
                </Text>
              </View>
              <View style={[styles.detailRow, dm && { borderBottomColor: '#3A506B' }]}>
                <Text style={styles.detailLabel}>
                  {record.certificateStatusLabel}:
                </Text>
                <Text style={[styles.detailStatus, { color: record.statusColor }]}>
                  {record.status}
                </Text>
              </View>
              <View style={[styles.detailRow, dm && { borderBottomColor: '#3A506B' }]}>
                <Text style={styles.detailLabel}>
                  {/paid via city treasury/i.test(record.certificateHint || '')
                    ? 'Fee Paid:'
                    : record.category === 'WASTEWATER SERVICE' ||
                        record.category === 'SANITATION PERMIT'
                      ? 'Order of Payment:'
                      : 'Service Fee:'}
                </Text>
                <Text style={[styles.detailValue, dm && { color: '#F8FAFC' }]}>
                  {record.fee}
                </Text>
              </View>
              <View style={styles.detailRowLast}>
                <Text style={styles.detailLabel}>
                  {record.certificateDateLabel}:
                </Text>
                <Text style={[styles.detailValue, dm && { color: '#F8FAFC' }]}>
                  {record.certificateDate}
                </Text>
              </View>
            </View>

            {timeline ? (
              <View style={[styles.timelineSection, dm && { borderTopColor: '#3A506B' }]}>
                <Text style={[styles.timelineHeading, dm && { color: '#F8FAFC' }]}>
                  Request Progress
                </Text>
                {timeline.steps.map((step, index) => {
                  const dotColor =
                    step.state === 'done'
                      ? '#059669'
                      : step.state === 'error'
                        ? '#DC2626'
                        : step.state === 'current'
                          ? '#0284C7'
                          : '#94A3B8';
                  return (
                    <View key={step.label} style={styles.timelineRow}>
                      <View style={styles.timelineRail}>
                        <View style={[styles.timelineDot, { backgroundColor: dotColor }]} />
                        {index < timeline.steps.length - 1 ? (
                          <View
                            style={[
                              styles.timelineLine,
                              dm && { backgroundColor: '#334155' },
                            ]}
                          />
                        ) : null}
                      </View>
                      <View style={styles.timelineCopy}>
                        <Text
                          style={[
                            styles.timelineLabel,
                            dm && { color: '#F8FAFC' },
                            step.state === 'upcoming' && { color: '#94A3B8' },
                          ]}
                        >
                          {step.label}
                        </Text>
                        <Text style={[styles.timelineDetail, dm && { color: '#94A3B8' }]}>
                          {step.detail}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {timeline.rejectionReason ? (
                  <View style={styles.rejectionBox}>
                    <Text style={styles.rejectionTitle}>Rejection Reason</Text>
                    <Text style={styles.rejectionText}>{timeline.rejectionReason}</Text>
                  </View>
                ) : null}

                <View style={[styles.nextStepBox, dm && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]}>
                  <Text style={[styles.nextStepTitle, dm && { color: '#38BDF8' }]}>Next Step</Text>
                  <Text style={[styles.nextStepText, dm && { color: '#CBD5E1' }]}>
                    {timeline.nextStep}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        )}

        <TouchableOpacity
          style={[styles.workspaceBtn, dm && { backgroundColor: '#0284C7' }]}
          onPress={() => router.push(workspaceTarget.route as any)}
          activeOpacity={0.85}
        >
          <Text style={styles.workspaceBtnText}>{workspaceTarget.label}</Text>
          <IconSymbol name="chevron.right" size={14} color="#FFFFFF" />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: { flex: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  topSection: { alignItems: 'center', marginBottom: 16 },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  certLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  certId: { fontSize: 13, fontWeight: '800', marginTop: 3, marginBottom: 8 },
  subjectName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  subjectType: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  qrBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrCodeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  qrHint: {
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
  },
  detailList: { borderTopWidth: 1, borderTopColor: '#E2E8F0', marginTop: 4 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  detailRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    gap: 12,
  },
  detailLabel: { color: '#64748B', fontSize: 12, fontWeight: '600', flex: 1 },
  detailValue: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  detailStatus: { fontSize: 12, fontWeight: '800', textAlign: 'right', flex: 1 },
  timelineSection: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  timelineHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timelineRail: {
    alignItems: 'center',
    width: 14,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 3,
  },
  timelineLine: {
    width: 2,
    height: 22,
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  timelineCopy: {
    flex: 1,
    paddingBottom: 10,
  },
  timelineLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  timelineDetail: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  rejectionBox: {
    marginTop: 6,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B91C1C',
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  rejectionText: {
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 17,
  },
  nextStepBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  nextStepTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369A1',
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  nextStepText: {
    fontSize: 12,
    color: '#0C4A6E',
    lineHeight: 17,
  },
  workspaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#176B87',
    paddingVertical: 14,
    borderRadius: 14,
  },
  workspaceBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
