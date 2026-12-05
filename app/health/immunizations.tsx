import { ImmunizationRecordsScreen } from '@/src/features/health';
import { useRouter } from 'expo-router';
import React from 'react';

export default function HealthImmunizationsRoute() {
  const router = useRouter();
  return (
    <ImmunizationRecordsScreen
      visible={true}
      onClose={() => router.back()}
    />
  );
}
