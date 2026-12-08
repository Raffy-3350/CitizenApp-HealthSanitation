import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type StatusSegment = 'All' | 'Under Review' | 'Approved' | 'Completed';

const STATUS_SEGMENTS: Array<{ key: StatusSegment; label: string }> = [
  { key: 'All', label: 'All' },
  { key: 'Under Review', label: 'In Review' },
  { key: 'Approved', label: 'Approved' },
  { key: 'Completed', label: 'Completed' },
];

const CATEGORY_FILTERS = [
  { key: 'ALL', label: 'All Results' },
  { key: 'APPOINTMENT', label: 'Appointments' },
  { key: 'SANITATION PERMIT', label: 'Sanitation Permits' },
  { key: 'WASTEWATER SERVICE', label: 'Wastewater Services' },
  { key: 'IMMUNIZATION RECORD', label: 'Immunization Records' },
  { key: 'FILED REPORT', label: 'Filed Reports' },
] as const;

export default function TrackerScreen() {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const {
    records: transactions,
    accessState,
    error,
    refresh: refreshHealth,
  } = useHealthRecordsState();
  const [selectedStatus, setSelectedStatus] = useState<StatusSegment>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');

  useFocusEffect(
    useCallback(() => {
      void refreshHealth();
    }, [refreshHealth])
  );

  const statusCounts = useMemo(() => {
    const inReview = transactions.filter((t) =>
      /review|pending|processing/i.test(t.status),
    ).length;
    const approved = transactions.filter((t) =>
      /approved|issued|verified/i.test(t.status),
    ).length;
    const completed = transactions.filter((t) =>
      /completed|cleared|released/i.test(t.status),
    ).length;
    return {
      total: transactions.length,
      inReview,
      approved,
      completed,
    };
  }, [transactions]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: transactions.length };
    for (const t of transactions) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, [transactions]);

  const visibleTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((transaction) => {
      const matchesCategory =
        activeCategory === 'ALL' || transaction.category === activeCategory;

      const matchesStatus =
        selectedStatus === 'All' ||
        (selectedStatus === 'Under Review' && /review|pending|processing/i.test(transaction.status)) ||
        (selectedStatus === 'Approved' && /approved|issued|verified/i.test(transaction.status)) ||
        (selectedStatus === 'Completed' && /completed|cleared|released/i.test(transaction.status));

      const matchesSearch =
        q === '' ||
        transaction.id.toLowerCase().includes(q) ||
        transaction.title.toLowerCase().includes(q) ||
        transaction.category.toLowerCase().includes(q) ||
        transaction.qrId.toLowerCase().includes(q) ||
        transaction.address.toLowerCase().includes(q);

      return matchesCategory && matchesStatus && matchesSearch;
    });
  }, [transactions, activeCategory, searchQuery, selectedStatus]);

  return (
    <View style={[styles.container, isDarkMode && { backgroundColor: '#0B132B' }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 96, 120) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerContainer}>
          <Text style={[styles.title, isDarkMode && { color: '#F8FAFC' }]}>Transactions</Text>
          <Text style={[styles.subtitle, isDarkMode && { color: '#94A3B8' }]}>
            Track Caloocan City health permits, appointments, and records.
          </Text>
        </View>

        {/* Compact Single-Row Clickable Status Strip */}
        <View style={[styles.segmentTrack, isDarkMode && styles.darkSegmentTrack]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.segmentScrollContent}
          >
            {STATUS_SEGMENTS.map((seg) => {
              const count =
                seg.key === 'All'
                  ? statusCounts.total
                  : seg.key === 'Under Review'
                  ? statusCounts.inReview
                  : seg.key === 'Approved'
                  ? statusCounts.approved
                  : statusCounts.completed;
              const isActive = selectedStatus === seg.key;

              return (
                <Pressable
                  key={seg.key}
                  onPress={() => setSelectedStatus(seg.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  style={[
                    styles.segmentBtn,
                    isActive && (isDarkMode ? styles.darkSegmentBtnActive : styles.segmentBtnActive),
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.segmentText,
                      isDarkMode && styles.darkSegmentText,
                      isActive && (isDarkMode ? styles.darkSegmentTextActive : styles.segmentTextActive),
                    ]}
                  >
                    {seg.label} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBox, isDarkMode && styles.darkSearchBox]}>
          <IconSymbol name="magnifyingglass" size={17} color={isDarkMode ? '#94A3B8' : '#64748B'} />
          <TextInput
            style={[styles.searchInput, isDarkMode && styles.darkSearchInput]}
            placeholder="Search reference ID, permit, clinic, or QR..."
            placeholderTextColor={isDarkMode ? '#64748B' : '#94A3B8'}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearchBtn} hitSlop={8}>
              <IconSymbol name="xmark" size={14} color={isDarkMode ? '#94A3B8' : '#64748B'} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {CATEGORY_FILTERS.map((filter) => {
            const isActive = activeCategory === filter.key;
            const count = categoryCounts[filter.key] || 0;

            return (
              <TouchableOpacity
                key={filter.key}
                activeOpacity={0.85}
                onPress={() => setActiveCategory(filter.key)}
                style={[
                  styles.filterPill,
                  isDarkMode && styles.darkFilterPill,
                  isActive && (isDarkMode ? styles.darkFilterPillActive : styles.filterPillActive),
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    isDarkMode && styles.darkFilterPillText,
                    isActive && (isDarkMode ? styles.darkFilterPillTextActive : styles.filterPillTextActive),
                  ]}
                >
                  {filter.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <HealthVerificationGateCard
          accessState={accessState}
          error={error}
          onRetry={refreshHealth}
        />

        {accessState !== 'unverified' && accessState !== 'unauthenticated' && visibleTransactions.length === 0 ? (
          <View style={[styles.emptyCard, isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' }]}>
            <IconSymbol name="doc.text.fill" size={28} color={isDarkMode ? '#64748B' : '#94A3B8'} />
            <Text style={[styles.emptyTitle, isDarkMode && { color: '#F8FAFC' }]}>
              No matching records found
            </Text>
            <Text style={[styles.emptySub, isDarkMode && { color: '#94A3B8' }]}>
              Try clearing your search or switching the status/category filter.
            </Text>
          </View>
        ) : null}

        {visibleTransactions.map((transaction) => (
          <TouchableOpacity
            key={transaction.id}
            activeOpacity={0.85}
            onPress={() =>
              router.push({
                pathname: '/health/details',
                params: { id: transaction.id, category: transaction.category },
              } as any)
            }
            style={[styles.card, isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' }]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconBox,
                    { backgroundColor: `${transaction.color}22` },
                  ]}
                >
                  <Ionicons name={transaction.icon} size={22} color={transaction.color} />
                </View>

                <View style={styles.titleWrap}>
                  <Text style={[styles.categoryText, { color: transaction.color }]}>
                    {transaction.category}
                  </Text>
                  <Text style={[styles.recordTitle, isDarkMode && { color: '#F8FAFC' }]}>{transaction.title}</Text>
                </View>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: `${transaction.statusColor}22` },
                ]}
              >
                <Text style={[styles.statusText, { color: transaction.statusColor }]}>
                  {transaction.status}
                </Text>
              </View>
            </View>

            <View style={[styles.qrBox, isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]}>
              <View style={styles.qrLeft}>
                <View style={styles.qrIconWrap}>
                  <Ionicons name="qr-code-outline" size={22} color="#059669" />
                </View>
                <View style={styles.qrTextWrap}>
                  <Text style={styles.qrLabel}>OFFICIAL QR VERIFIED</Text>
                  <Text style={[styles.qrId, isDarkMode && { color: '#F8FAFC' }]}>{transaction.qrId}</Text>
                  <Text style={[styles.qrDescription, isDarkMode && { color: '#CBD5E1' }]}>{transaction.description}</Text>
                </View>
              </View>
            </View>

            <View style={styles.detailsRow}>
              <Text style={styles.detailLabel}>Address</Text>
              <Text style={[styles.detailValue, isDarkMode && { color: '#F8FAFC' }]}>{transaction.address}</Text>
            </View>

            <View style={styles.detailsRow}>
              <Text style={styles.detailLabel}>Fee Paid</Text>
              <Text style={[styles.detailValue, isDarkMode && { color: '#F8FAFC' }]}>{transaction.fee}</Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              style={[styles.actionButton, { borderColor: transaction.color }]}
              onPress={() =>
                router.push({
                  pathname: '/health/details',
                  params: { id: transaction.id, category: transaction.category },
                } as any)
              }
            >
              <Ionicons name="qr-code-outline" size={16} color={transaction.color} />
              <Text style={[styles.actionButtonText, { color: transaction.color }]}>
                {transaction.actionLabel}
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </ScrollView>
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
    paddingTop: 16,
    paddingBottom: 110,
  },
  headerContainer: {
    marginBottom: 14,
  },
  title: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  segmentTrack: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  darkSegmentTrack: {
    backgroundColor: '#1C2541',
    borderColor: '#3A506B',
  },
  segmentScrollContent: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#176B87',
  },
  darkSegmentBtnActive: {
    backgroundColor: '#0F2942',
    borderColor: '#38BDF8',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  darkSegmentText: {
    color: '#94A3B8',
  },
  segmentTextActive: {
    color: '#176B87',
    fontWeight: '700',
  },
  darkSegmentTextActive: {
    color: '#38BDF8',
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  darkSearchBox: {
    backgroundColor: '#1C2541',
    borderColor: '#3A506B',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  darkSearchInput: {
    color: '#F8FAFC',
  },
  clearSearchBtn: {
    padding: 4,
  },
  filterRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  darkFilterPill: {
    backgroundColor: '#1C2541',
    borderColor: '#3A506B',
  },
  filterPillActive: {
    backgroundColor: '#EBF5FB',
    borderColor: '#176B87',
  },
  darkFilterPillActive: {
    backgroundColor: '#0F2942',
    borderColor: '#38BDF8',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  darkFilterPillText: {
    color: '#CBD5E1',
  },
  filterPillTextActive: {
    color: '#176B87',
    fontWeight: '700',
  },
  darkFilterPillTextActive: {
    color: '#38BDF8',
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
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
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 12,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  titleWrap: {
    flex: 1,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  recordTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  qrBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  qrLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qrIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E8FFF2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  qrTextWrap: {
    flex: 1,
  },
  qrLabel: {
    color: '#059669',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  qrId: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 3,
  },
  qrDescription: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 18,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailLabel: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  detailValue: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  actionButton: {
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: '#059669',
    borderRadius: 12,
    backgroundColor: 'transparent',
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionButtonText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 6,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  modalTitle: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '800',
    flex: 1,
    marginRight: 12,
  },
  certificateCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 24,
  },
  topSection: {
    alignItems: 'center',
    marginBottom: 18,
  },
  certLabel: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  certId: {
    color: '#059669',
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8,
  },
  establishmentName: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  establishmentType: {
    color: '#6B7280',
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  qrCertificateBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    marginBottom: 18,
  },
  qrCertificateIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  qrCertificateText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
    marginBottom: 8,
  },
  qrHint: {
    color: '#6B7280',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  detailList: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    marginTop: 8,
  },
  detailListRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 16,
  },
  detailListRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    gap: 16,
  },
  detailListLabel: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  detailListValue: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  detailListStatus: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'right',
    flex: 1,
  },
});
