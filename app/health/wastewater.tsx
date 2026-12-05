import { HealthServiceWorkspaceScreen } from '@/src/features/health';
import { RequestWastewaterServiceScreen } from '@/src/features/services/RequestWastewaterServiceScreen';
import React from 'react';

export default function HealthWastewaterRoute() {
  return (
    <HealthServiceWorkspaceScreen
      category="WASTEWATER SERVICE"
      title="Wastewater Services"
      subtitle="Caloocan City Desludging & Sewer Line Inspections"
      actionButtonLabel="Request Wastewater Service"
      accentColor="#34D399"
      ctaTextColor="#0F172A"
      emptyTitle="No Wastewater Requests Yet"
      emptySubtitle="Tap the button above to request septic or sewer line assistance."
      renderModal={(visible, onClose) => (
        <RequestWastewaterServiceScreen visible={visible} onClose={onClose} />
      )}
    />
  );
}
