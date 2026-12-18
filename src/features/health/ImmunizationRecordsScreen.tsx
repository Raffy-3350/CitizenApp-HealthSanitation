import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { AuthService } from '@/src/services/auth-service';
import type { HealthAccessState } from '@/src/services/health-records-store';
import {
  CitizenWellnessResponse,
  fetchVerifiedCitizenWellness,
  HealthAccessError,
} from '@/src/services/supabase-health-service';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface ImmunizationRecordsScreenProps {
  visible?: boolean;
  onClose?: () => void;
}

const EMPTY_WELLNESS: CitizenWellnessResponse = {
  children: [],
  immunizations: [],
  nutrition_assessments: [],
  growth_measurements: [],
  drives: [],
};

function getNutritionColor(status?: string): string {
  const s = String(status || '').toLowerCase();
  if (s === 'critical' || s === 'severe') return '#DC2626';
  if (s === 'moderate' || s === 'underweight' || s === 'overweight') return '#D97706';
  return '#10B981';
}

function ImmunizationContent({
  onClose,
  compact,
}: {
  onClose?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const accentColor = '#F59E0B';
  const [activeTab, setActiveTab] = useState<'immunizations' | 'nutrition'>('immunizations');
  const [wellness, setWellness] = useState<CitizenWellnessResponse>(EMPTY_WELLNESS);
  const [loading, setLoading] = useState(false);
  const [accessState, setAccessState] = useState<HealthAccessState>('idle');
  const [error, setError] = useState<string | null>(null);

  const loadWellness = useCallback(async () => {
    const token = AuthService.getHealthToken() || AuthService.getAuthToken();
    if (!token || AuthService.isGuestMode()) {
      setWellness(EMPTY_WELLNESS);
      setAccessState('unauthenticated');
      setError('Sign in with your verified citizen account to view your immunization and nutrition records.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await fetchVerifiedCitizenWellness({ token });
      setWellness(data);
      setAccessState('ready');
    } catch (err: any) {
      setWellness(EMPTY_WELLNESS);
      if (err instanceof HealthAccessError) {
        if (err.code === 'UNAUTHENTICATED') {
          setAccessState('unauthenticated');
          setError(err.message);
        } else if (err.code === 'NOT_VERIFIED') {
          setAccessState('unverified');
          setError(err.message);
        } else {
          setAccessState('error');
          setError(err.message);
        }
      } else {
        setAccessState('error');
        setError(err?.message || 'Unable to load immunization and nutrition records.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadWellness();
    }, [loadWellness])
  );

  const upcomingDueCount = useMemo(
    () => wellness.immunizations.filter((i) => Boolean(i.next_due_date)).length,
    [wellness.immunizations]
  );

  const latestNutritionStatus = useMemo(() => {
    if (wellness.nutrition_assessments.length > 0) {
      const raw = wellness.nutrition_assessments[0].nutrition_status;
      return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Normal';
    }
    if (wellness.children.length > 0 && wellness.children[0].nutrition_status) {
      return wellness.children[0].nutrition_status;
    }
    return 'Not Assessed';
  }, [wellness.nutrition_assessments, wellness.children]);

  const isBlocked = accessState === 'unverified' || accessState === 'unauthenticated';
  const dm = isDarkMode;

  return (
    <View
      style={[
        styles.container,
        compact && styles.sheetContainer,
        dm && { backgroundColor: '#0B132B' },
      ]}
    >
      <ScrollView
        style={styles.recordsScroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 110, 128) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Accent-Tinted Workspace Header Card — matches Appointments, Permits, Wastewater & Reports */}
        <View
          style={[
            styles.headerCard,
            {
              backgroundColor: dm ? '#1C2541' : `${accentColor}12`,
              borderColor: dm ? '#3A506B' : `${accentColor}40`,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={() => (onClose ? onClose() : router.back())}
              style={[
                styles.backBtn,
                dm && { backgroundColor: '#0F172A', borderColor: '#3A506B' },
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
              <Text style={[styles.title, dm && { color: '#F8FAFC' }]}>
                Immunization &amp; Nutrition
              </Text>
              <Text style={[styles.subtitle, dm && { color: '#94A3B8' }]}>
                Personal vaccination passport, growth &amp; nutrition tracking
              </Text>
            </View>
          </View>

          {!isBlocked && (
            <View
              style={[
                styles.statsStrip,
                dm && { backgroundColor: '#0F172A', borderColor: '#3A506B' },
              ]}
            >
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: accentColor }]}>
                  {wellness.immunizations.length}
                </Text>
                <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                  Vaccines
                </Text>
              </View>
              <View style={[styles.statDivider, dm && { backgroundColor: '#3A506B' }]} />
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: '#D97706' }]}>
                  {upcomingDueCount}
                </Text>
                <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                  Next Due
                </Text>
              </View>
              <View style={[styles.statDivider, dm && { backgroundColor: '#3A506B' }]} />
              <View style={styles.statCell}>
                <Text
                  style={[
                    styles.summaryStatusText,
                    { color: getNutritionColor(latestNutritionStatus) },
                  ]}
                  numberOfLines={1}
                >
                  {latestNutritionStatus}
                </Text>
                <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                  Nutrition
                </Text>
              </View>
            </View>
          )}
        </View>

        <HealthVerificationGateCard
          accessState={accessState}
          error={error}
          onRetry={loadWellness}
        />

        {!isBlocked && (
          <>

            {/* Announced Vaccination & Nutrition Drives */}
            {wellness.drives.length > 0 ? (
              <View style={styles.drivesSection}>
                <Text style={[styles.sectionHeading, isDarkMode && { color: '#E2E8F0' }]}>
                  Announced Vaccination &amp; Nutrition Drives
                </Text>
                {wellness.drives.map((drive) => (
                  <View
                    key={drive.id}
                    style={[
                      styles.driveCard,
                      isDarkMode && { backgroundColor: '#152238', borderColor: '#0369A1' },
                    ]}
                  >
                    <View style={styles.driveHeader}>
                      <Ionicons name="megaphone-outline" size={16} color="#0284C7" />
                      <Text style={[styles.driveTitle, isDarkMode && { color: '#F8FAFC' }]}>
                        {drive.title}
                      </Text>
                    </View>
                    {drive.body ? (
                      <Text style={[styles.driveBody, isDarkMode && { color: '#CBD5E1' }]}>
                        {drive.body}
                      </Text>
                    ) : null}
                    <Text style={styles.driveMeta}>
                      {drive.category} • {drive.date}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Segmented Tab Switcher */}
            <View
              style={[
                styles.tabRow,
                isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'immunizations' && styles.tabBtnActive,
                ]}
                onPress={() => setActiveTab('immunizations')}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="medkit-outline"
                  size={15}
                  color={activeTab === 'immunizations' ? '#FFFFFF' : '#64748B'}
                />
                <Text
                  style={[
                    styles.tabBtnText,
                    activeTab === 'immunizations' && styles.tabBtnTextActive,
                  ]}
                >
                  Immunizations ({wellness.immunizations.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'nutrition' && styles.tabBtnActive,
                ]}
                onPress={() => setActiveTab('nutrition')}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="nutrition-outline"
                  size={15}
                  color={activeTab === 'nutrition' ? '#FFFFFF' : '#64748B'}
                />
                <Text
                  style={[
                    styles.tabBtnText,
                    activeTab === 'nutrition' && styles.tabBtnTextActive,
                  ]}
                >
                  Nutrition &amp; Growth ({wellness.nutrition_assessments.length})
                </Text>
              </TouchableOpacity>
            </View>

            {loading &&
            wellness.immunizations.length === 0 &&
            wellness.nutrition_assessments.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                ]}
              >
                <ActivityIndicator size="small" color="#165B7E" />
                <Text style={[styles.emptySub, isDarkMode && { color: '#94A3B8' }]}>
                  Loading your verified immunization &amp; nutrition records...
                </Text>
              </View>
            ) : activeTab === 'immunizations' ? (
              wellness.immunizations.length === 0 ? (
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
                    Routine Bakuna Day shots and announced vaccination drives administered at Caloocan City Health Centers will appear here automatically.
                  </Text>
                </View>
              ) : (
                wellness.immunizations.map((imm) => (
                  <View
                    key={imm.id}
                    style={[
                      styles.recordCard,
                      isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                    ]}
                  >
                    <View style={styles.recordHeader}>
                      <View style={styles.titleRow}>
                        <Ionicons name="shield-checkmark" size={18} color="#10B981" />
                        <Text style={[styles.vaccineName, isDarkMode && { color: '#F8FAFC' }]}>
                          {imm.vaccine_name} (Dose {imm.dose_number})
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: '#10B98120' }]}>
                        <Text style={[styles.statusText, { color: '#10B981' }]}>
                          {imm.status}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.metaLine, isDarkMode && { color: '#94A3B8' }]}>
                      Recipient: {imm.subject_name} • {imm.health_center}
                    </Text>

                    <View style={styles.dateRow}>
                      <Text style={[styles.dateText, isDarkMode && { color: '#CBD5E1' }]}>
                        Administered: {imm.date_administered || 'Recorded'}
                      </Text>
                      {imm.next_due_date ? (
                        <View style={styles.duePill}>
                          <Text style={styles.duePillText}>Next Due: {imm.next_due_date}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ))
              )
            ) : wellness.nutrition_assessments.length === 0 &&
              wellness.growth_measurements.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                ]}
              >
                <Ionicons name="nutrition-outline" size={28} color="#10B981" />
                <Text style={[styles.emptyTitle, isDarkMode && { color: '#F8FAFC' }]}>
                  No Nutrition &amp; Growth Assessments Yet
                </Text>
                <Text style={[styles.emptySub, isDarkMode && { color: '#94A3B8' }]}>
                  Weight, height, BMI, and nutrition screenings recorded by Caloocan City Health staff for you or your linked children will appear here automatically.
                </Text>
              </View>
            ) : (
              <>
                {wellness.nutrition_assessments.map((item) => {
                  const badgeColor = getNutritionColor(item.nutrition_status);
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.recordCard,
                        isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                      ]}
                    >
                      <View style={styles.recordHeader}>
                        <View style={styles.titleRow}>
                          <Ionicons name="fitness-outline" size={18} color={badgeColor} />
                          <Text style={[styles.vaccineName, isDarkMode && { color: '#F8FAFC' }]}>
                            {item.subject_name}
                          </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: `${badgeColor}20` }]}>
                          <Text style={[styles.statusText, { color: badgeColor }]}>
                            {item.nutrition_status.toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.metricsRow}>
                        <View style={styles.metricPill}>
                          <Text style={styles.metricLabel}>Weight</Text>
                          <Text style={[styles.metricValue, isDarkMode && { color: '#F8FAFC' }]}>
                            {item.weight} kg
                          </Text>
                        </View>
                        <View style={styles.metricPill}>
                          <Text style={styles.metricLabel}>Height</Text>
                          <Text style={[styles.metricValue, isDarkMode && { color: '#F8FAFC' }]}>
                            {item.height} cm
                          </Text>
                        </View>
                        {item.bmi !== null ? (
                          <View style={styles.metricPill}>
                            <Text style={styles.metricLabel}>BMI</Text>
                            <Text style={[styles.metricValue, isDarkMode && { color: '#F8FAFC' }]}>
                              {item.bmi.toFixed(1)}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {item.notes ? (
                        <Text style={[styles.metaLine, isDarkMode && { color: '#CBD5E1' }]}>
                          {item.notes}
                        </Text>
                      ) : null}

                      <Text style={styles.driveMeta}>
                        Assessed: {item.assessment_date} • Risk: {item.risk_level.toUpperCase()}
                      </Text>
                    </View>
                  );
                })}

                {wellness.growth_measurements.length > 0 ? (
                  <View style={styles.drivesSection}>
                    <Text style={[styles.sectionHeading, isDarkMode && { color: '#E2E8F0' }]}>
                      Growth Measurement History
                    </Text>
                    {wellness.growth_measurements.map((g) => (
                      <View
                        key={g.id}
                        style={[
                          styles.recordCard,
                          isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                        ]}
                      >
                        <Text style={[styles.vaccineName, isDarkMode && { color: '#F8FAFC' }]}>
                          {g.subject_name} • {g.measurement_date}
                        </Text>
                        <Text style={[styles.metaLine, isDarkMode && { color: '#CBD5E1' }]}>
                          Weight: {g.weight} kg • Height: {g.height} cm
                          {g.muac !== null ? ` • MUAC: ${g.muac} cm` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export function ImmunizationRecordsScreen({
  visible,
  onClose,
}: ImmunizationRecordsScreenProps) {
  if (visible !== undefined) {
    return (
      <Modal
        animationType="slide"
        transparent
        visible={visible}
        onRequestClose={onClose}
      >
        <BlurView intensity={25} tint="dark" style={styles.modalBackdrop}>
          <ImmunizationContent onClose={onClose} compact />
        </BlurView>
      </Modal>
    );
  }
  return <ImmunizationContent />;
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  sheetContainer: {
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  headerCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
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
    marginTop: 2,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
    marginTop: 3,
    lineHeight: 17,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 14,
    paddingVertical: 10,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#E2E8F0',
  },
  recordsScroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
    gap: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  summaryNum: {
    fontSize: 20,
    fontWeight: '800',
    color: '#165B7E',
  },
  summaryStatusText: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
    marginBottom: 3,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  drivesSection: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  driveCard: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    padding: 13,
    gap: 4,
  },
  driveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  driveTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  driveBody: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },
  driveMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
  },
  tabBtnActive: {
    backgroundColor: '#165B7E',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
  recordCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  recordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  vaccineName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  metaLine: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  duePill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  duePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricPill: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
});
