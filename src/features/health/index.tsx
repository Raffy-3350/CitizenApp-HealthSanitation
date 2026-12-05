import { Badge } from '@/src/components/ui/Badge';
import { Card } from '@/src/components/ui/Card';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
export { ImmunizationRecordsScreen } from './ImmunizationRecordsScreen';
export { HealthServiceWorkspaceScreen } from './HealthServiceWorkspaceScreen';

export function HealthDomainCard() {
  return (
    <Card variant="outlined">
      <View style={styles.header}>
        <Text style={styles.title}>Health Center & Sanitation Permits</Text>
        <Badge label="Appointments Open" variant="success" />
      </View>
      <Text style={styles.desc}>
        Book Municipal Health Appointments, Child Immunization Logs & Sanitary Clearance.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', flex: 1, marginRight: 8, color: '#0F172A' },
  desc: { fontSize: 13, color: '#64748B', marginTop: 6 },
});
