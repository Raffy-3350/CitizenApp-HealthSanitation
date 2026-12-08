import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { HealthCategory, useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface HealthServiceWorkspaceScreenProps {
  category: HealthCategory;
  title: string;
  subtitle: string;
  actionButtonLabel: string;
  accentColor: string;
  ctaTextColor?: string;
  emptyTitle: string;
  emptySubtitle: string;
  renderModal: (visible: boolean, onClose: () => void) => React.ReactNode;
}

export function HealthServiceWorkspaceScreen({
  category,
  title,
  subtitle,
  actionButtonLabel,
  accentColor,
  ctaTextColor = '#FFFFFF',
  emptyTitle,
  emptySubtitle,
  renderModal,
}: HealthServiceWorkspaceScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const {
    records: allRecords,
    loading,
    accessState,
    error,
    refresh,
  } = useHealthRecordsState();
  const [isModalVisible, setIsModalVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const records = useMemo(
    () => allRecords.filter((item) => item.category === category),
    [allRecords, category],
  );

  const stats = useMemo(() => {
    const inReview = records.filter((r) =>
      /review|pending|processing/i.test(r.status),
    ).length;
    const verified = records.filter((r) =>
      /verified|approved|completed/i.test(r.status),
    ).length;
    return { total: records.length, inReview, verified };
  }, [records]);

  const cleanCtaLabel = actionButtonLabel.replace(/^\+\s*/, '').trim();
  const dm = isDarkMode;
  const isBlocked = accessState === 'unverified' || accessState === 'unauthenticated';

  const handlePrimaryAction = () => {
    if (accessState === 'unverified') {
      router.push('/(auth)/verify-citizen' as any);
      return;
    }
    if (accessState === 'unauthenticated') {
      router.push('/(auth)/login' as any);
      return;
    }
    setIsModalVisible(true);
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
        {/* Accent-Tinted Workspace Header Card */}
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
              onPress={() => router.back()}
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
                {title}
              </Text>
              <Text style={[styles.subtitle, dm && { color: '#94A3B8' }]}>
                {subtitle}
              </Text>
            </View>
          </View>

          {/* 3-Stat Mini Strip */}
          <View
            style={[
              styles.statsStrip,
              dm && { backgroundColor: '#0F172A', borderColor: '#3A506B' },
            ]}
          >
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: accentColor }]}>
                {stats.total}
              </Text>
              <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                Total
              </Text>
            </View>
            <View style={[styles.statDivider, dm && { backgroundColor: '#3A506B' }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: '#D97706' }]}>
                {stats.inReview}
              </Text>
              <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                In Review
              </Text>
            </View>
            <View style={[styles.statDivider, dm && { backgroundColor: '#3A506B' }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: '#10B981' }]}>
                {stats.verified}
              </Text>
              <Text style={[styles.statLabel, dm && { color: '#94A3B8' }]}>
                Verified
              </Text>
            </View>
          </View>
        </View>

        {/* Primary Action Button */}
        <TouchableOpacity
          style={[styles.primaryCta, { backgroundColor: accentColor, opacity: isBlocked ? 0.72 : 1 }]}
          onPress={handlePrimaryAction}
          activeOpacity={0.85}
        >
          <Ionicons
            name={isBlocked ? 'shield-checkmark-outline' : 'add-circle-outline'}
            size={20}
            color={ctaTextColor}
          />
          <Text style={[styles.primaryCtaText, { color: ctaTextColor }]}>
            {accessState === 'unverified'
              ? 'Verify Citizen Account to Submit'
              : accessState === 'unauthenticated'
                ? 'Sign In to Submit'
                : cleanCtaLabel}
          </Text>
        </TouchableOpacity>

        <HealthVerificationGateCard
          accessState={accessState}
          error={error}
          onRetry={refresh}
        />

        {/* Records Section Header */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, dm && { color: '#F8FAFC' }]}>
            Your Submissions ({records.length})
          </Text>
        </View>

        {loading && records.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <ActivityIndicator size="small" color={accentColor} />
            <Text style={[styles.emptySub, dm && { color: '#94A3B8' }, { marginTop: 10 }]}>
              Syncing your verified Health & Sanitation records...
            </Text>
          </View>
        ) : records.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <View style={[styles.emptyIconBox, { backgroundColor: `${accentColor}20` }]}>
              <Ionicons
                name="document-text-outline"
                size={26}
                color={accentColor}
              />
            </View>
            <Text style={[styles.emptyTitle, dm && { color: '#F8FAFC' }]}>
              {emptyTitle}
            </Text>
            <Text style={[styles.emptySub, dm && { color: '#94A3B8' }]}>
              {emptySubtitle}
            </Text>
          </View>
        ) : (
          records.map((item) => {
            const addr = (item.address || '').trim();
            const certDate = (item.certificateDate || '').trim();
            const footerText =
              certDate && certDate.toLowerCase() !== addr.toLowerCase()
                ? `${addr} • ${certDate}`
                : addr;

            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.82}
                style={[
                  styles.card,
                  dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/health/details',
                    params: { id: item.id, category: item.category },
                  } as any)
                }
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.cardLeft}>
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: `${accentColor}22` },
                      ]}
                    >
                      <Ionicons name={item.icon} size={20} color={accentColor} />
                    </View>
                    <View style={styles.cardTitleCol}>
                      <Text
                        style={[styles.cardTitle, dm && { color: '#F8FAFC' }]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={[styles.cardMeta, dm && { color: '#94A3B8' }]}
                        numberOfLines={1}
                      >
                        {item.id} • {item.qrId}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: `${item.statusColor}22` },
                    ]}
                  >
                    <Text
                      style={[styles.statusText, { color: item.statusColor }]}
                    >
                      {item.status}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[styles.cardDesc, dm && { color: '#CBD5E1' }]}
                  numberOfLines={2}
                >
                  {item.description}
                </Text>

                <View
                  style={[
                    styles.cardFooter,
                    dm && { borderTopColor: 'rgba(148, 163, 184, 0.16)' },
                  ]}
                >
                  <Text
                    style={[styles.cardAddress, dm && { color: '#94A3B8' }]}
                    numberOfLines={1}
                  >
                    {footerText}
                  </Text>
                  <IconSymbol
                    name="chevron.right"
                    size={14}
                    color={accentColor}
                  />
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {renderModal(isModalVisible, () => setIsModalVisible(false))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  headerCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    color: '#64748B',
    marginTop: 2,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    marginBottom: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryCtaText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleCol: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.18)',
    paddingTop: 10,
    gap: 8,
  },
  cardAddress: {
    flex: 1,
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
});
