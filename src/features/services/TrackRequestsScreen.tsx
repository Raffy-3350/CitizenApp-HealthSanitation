import { useTheme } from '@/src/context/ThemeContext';
import { buildRequestTimeline } from '@/src/features/services/request-timeline';
import { HealthTransaction, useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export interface TrackRequestsScreenProps {
  visible?: boolean;
  onClose?: () => void;
}

const FILTERS = ['All Requests', 'Appointments', 'Permits', 'Wastewater', 'Health'] as const;

function matchesFilter(request: HealthTransaction, filter: (typeof FILTERS)[number]): boolean {
  switch (filter) {
    case 'Appointments':
      return request.category === 'APPOINTMENT';
    case 'Permits':
      return request.category === 'SANITATION PERMIT';
    case 'Wastewater':
      return request.category === 'WASTEWATER SERVICE';
    case 'Health':
      return request.category === 'FILED REPORT' || request.category === 'IMMUNIZATION RECORD';
    default:
      return true;
  }
}

function getStatusVisual(status: string, statusColor: string): {
  color: string;
  background: string;
  icon: keyof typeof Ionicons.glyphMap;
} {
  const s = status.toLowerCase();
  if (s.includes('verified') || s.includes('approved') || s.includes('completed')) {
    return { color: statusColor || '#059669', background: '#D1FAE5', icon: 'checkmark-circle' };
  }
  if (s.includes('rejected') || s.includes('expired')) {
    return { color: statusColor || '#DC2626', background: '#FEE2E2', icon: 'alert-circle' };
  }
  return { color: statusColor || '#D97706', background: '#FEF3C7', icon: 'time-outline' };
}

function TrackRequestsContent({ onClose }: { onClose?: () => void }) {
  const { isDarkMode } = useTheme();
  const router = useRouter();
  const { records, loading, refresh } = useHealthRecordsState();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('All Requests');

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visibleRequests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((request) => {
      const matchesSearch =
        !query ||
        [request.id, request.category, request.title, request.address, request.description]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      return matchesFilter(request, activeFilter) && matchesSearch;
    });
  }, [records, activeFilter, searchQuery]);

  return (
    <SafeAreaView style={[styles.container, isDarkMode && { backgroundColor: '#0B132B' }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, isDarkMode && { backgroundColor: '#1C2541' }]}>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, isDarkMode && { color: '#F8FAFC' }]}>Track Requests</Text>
            <Text style={[styles.subtitle, isDarkMode && { color: '#CBD5E1' }]}>Real-time tracking for all your applications</Text>
          </View>
          {onClose ? (
            <TouchableOpacity accessibilityLabel="Close track requests" onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#64748B" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={[styles.searchBar, isDarkMode && { backgroundColor: '#1C2541' }]}>
          <Ionicons name="search-outline" size={19} color="#64748B" />
          <TextInput
            style={[styles.searchInput, isDarkMode && { color: '#F8FAFC' }]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by reference ID or keyword..."
            placeholderTextColor="#64748B"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel="Clear request search">
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
          {FILTERS.map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[styles.filterButton, isDarkMode && { backgroundColor: '#1C2541' }, isActive && styles.filterButtonActive]}
                onPress={() => setActiveFilter(filter)}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterText, isDarkMode && { color: '#CBD5E1' }, isActive && styles.filterTextActive]}>{filter}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.requestList}>
          {loading && visibleRequests.length === 0 ? (
            <View style={styles.emptyState}>
              <ActivityIndicator size="small" color="#0EA5E9" />
              <Text style={[styles.emptyText, isDarkMode && { color: '#94A3B8' }]}>Loading your verified requests...</Text>
            </View>
          ) : visibleRequests.length ? (
            visibleRequests.map((request) => {
              const status = getStatusVisual(request.status, request.statusColor);
              const timeline = buildRequestTimeline(request);
              return (
                <TouchableOpacity
                  key={request.id}
                  style={[styles.requestCard, isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' }]}
                  activeOpacity={0.85}
                  onPress={() => {
                    onClose?.();
                    router.push({
                      pathname: '/health/details',
                      params: { id: request.id, category: request.category },
                    } as any);
                  }}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.requestMeta}>
                      <Text style={styles.requestId}>{request.id}</Text>
                      <Text style={styles.metaSeparator}>•</Text>
                      <Text style={styles.requestType}>{request.category}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: status.background }]}>
                      <Ionicons name={status.icon} size={14} color={status.color} />
                      <Text style={[styles.statusText, { color: status.color }]}>{request.status}</Text>
                    </View>
                  </View>
                  <Text style={[styles.requestTitle, isDarkMode && { color: '#F8FAFC' }]}>{request.title}</Text>
                  <Text style={[styles.requestDetail, isDarkMode && { color: '#CBD5E1' }]}>{request.address}</Text>
                  <Text style={[styles.requestDetail, isDarkMode && { color: '#CBD5E1' }]}>{request.certificateDate}</Text>
                  <Text style={[styles.statusDetail, isDarkMode && { color: '#CBD5E1', borderTopColor: '#334155' }]}>
                    {timeline.rejectionReason
                      ? `Reason: ${timeline.rejectionReason}`
                      : timeline.nextStep}
                  </Text>
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="document-text-outline" size={28} color="#94A3B8" />
              <Text style={[styles.emptyTitle, isDarkMode && { color: '#F8FAFC' }]}>No requests found</Text>
              <Text style={[styles.emptyText, isDarkMode && { color: '#94A3B8' }]}>
                Your verified Health &amp; Sanitation submissions will appear here.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function TrackRequestsScreen({ visible, onClose }: TrackRequestsScreenProps) {
  const { isDarkMode } = useTheme();

  if (visible === undefined) return <TrackRequestsContent onClose={onClose} />;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
        {onClose ? <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} /> : null}
        <View style={[styles.sheet, isDarkMode && { backgroundColor: '#0B132B' }]}>
          <TrackRequestsContent onClose={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { paddingBottom: 18 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  sheet: { height: '94%', overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  headerCopy: { flex: 1 },
  title: { color: '#1E293B', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#64748B', fontSize: 12, marginTop: 4 },
  closeButton: { padding: 2 },
  searchBar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 4, paddingHorizontal: 12, height: 46, backgroundColor: '#F1F5F9', borderRadius: 10 },
  searchInput: { flex: 1, marginLeft: 8, color: '#1E293B', fontSize: 13 },
  filterContent: { gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  filterButton: { paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#F1F5F9', borderRadius: 8 },
  filterButtonActive: { backgroundColor: '#0EA5E9' },
  filterText: { color: '#475569', fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  requestList: { paddingHorizontal: 16 },
  requestCard: { padding: 16, marginBottom: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  requestMeta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  requestId: { color: '#0EA5E9', fontSize: 12, fontWeight: '800' },
  metaSeparator: { color: '#94A3B8', fontSize: 12 },
  requestType: { color: '#64748B', fontSize: 11, flexShrink: 1 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: '800', flexShrink: 1 },
  requestTitle: { color: '#1E293B', fontSize: 15, fontWeight: '800', marginTop: 14 },
  requestDetail: { color: '#64748B', fontSize: 12, marginTop: 5 },
  statusDetail: { color: '#64748B', fontSize: 11, marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  emptyState: { alignItems: 'center', paddingVertical: 40 },
  emptyTitle: { color: '#1E293B', fontSize: 15, fontWeight: '800', marginTop: 10 },
  emptyText: { color: '#64748B', fontSize: 12, marginTop: 4, textAlign: 'center' },
});
