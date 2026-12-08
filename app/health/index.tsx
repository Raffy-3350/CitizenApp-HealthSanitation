import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import { HealthVerificationGateCard } from '@/src/features/health/components/HealthVerificationGateCard';
import { HealthCategory, useHealthRecordsState } from '@/src/services/health-records-store';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface HubCardItem {
  title: string;
  subtitle: string;
  route: string;
  category: HealthCategory;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}

const HUB_ITEMS: HubCardItem[] = [
  {
    title: 'Health Appointments',
    subtitle: 'Book checkups, dental, pediatrics & clinic visits',
    route: '/health/appointments',
    category: 'APPOINTMENT',
    icon: 'calendar-outline',
    color: '#10B981',
  },
  {
    title: 'Sanitation Permits',
    subtitle: 'Apply for food stall & business sanitary clearance',
    route: '/health/permits',
    category: 'SANITATION PERMIT',
    icon: 'document-text-outline',
    color: '#3B82F6',
  },
  {
    title: 'Wastewater Services',
    subtitle: 'Request septic desludging & sewer line inspection',
    route: '/health/wastewater',
    category: 'WASTEWATER SERVICE',
    icon: 'water-outline',
    color: '#8B5CF6',
  },
  {
    title: 'Community Health Reports',
    subtitle: 'Report drainage, waste & sanitation concerns',
    route: '/health/reports',
    category: 'FILED REPORT',
    icon: 'flag-outline',
    color: '#EF4444',
  },
  {
    title: 'Immunization Records',
    subtitle: 'View verified child & adult vaccination logs',
    route: '/health/immunizations',
    category: 'IMMUNIZATION RECORD',
    icon: 'medkit-outline',
    color: '#F59E0B',
  },
];

export default function HealthIndexRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const { records, accessState, error, refresh } = useHealthRecordsState();
  const dm = isDarkMode;

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of records) {
      map[r.category] = (map[r.category] || 0) + 1;
    }
    return map;
  }, [records]);

  return (
    <ScrollView
      style={[styles.container, dm && { backgroundColor: '#0B132B' }]}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingBottom: Math.max(insets.bottom + 110, 128) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={[styles.title, dm && { color: '#F8FAFC' }]}>
          Health & Sanitation Hub
        </Text>
        <Text style={[styles.subtitle, dm && { color: '#94A3B8' }]}>
          Caloocan City Health Office services, permits, and verified records.
        </Text>
      </View>

      <HealthVerificationGateCard
        accessState={accessState}
        error={error}
        onRetry={refresh}
      />

      {HUB_ITEMS.map((item) => {
        const count = counts[item.category] || 0;
        return (
          <TouchableOpacity
            key={item.route}
            activeOpacity={0.82}
            style={[
              styles.card,
              dm && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
            onPress={() => router.push(item.route as any)}
          >
            <View style={[styles.iconBox, { backgroundColor: `${item.color}20` }]}>
              <Ionicons name={item.icon} size={22} color={item.color} />
            </View>
            <View style={styles.textCol}>
              <Text style={[styles.cardTitle, dm && { color: '#F8FAFC' }]}>
                {item.title}
              </Text>
              <Text style={[styles.cardSub, dm && { color: '#94A3B8' }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </View>
            <View style={styles.rightCol}>
              <View style={[styles.countPill, dm && { backgroundColor: '#0F2942' }]}>
                <Text style={[styles.countText, dm && { color: '#38BDF8' }]}>
                  {count}
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={15}
                color={dm ? '#94A3B8' : '#64748B'}
              />
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  contentContainer: { paddingHorizontal: 16, paddingTop: 16 },
  header: { marginBottom: 16 },
  title: { fontSize: 23, fontWeight: '800', color: '#0F172A', letterSpacing: -0.3 },
  subtitle: { fontSize: 13, color: '#64748B', marginTop: 4, lineHeight: 18 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 17 },
  rightCol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: {
    backgroundColor: '#EBF5FB',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  countText: { fontSize: 12, fontWeight: '800', color: '#176B87' },
});
