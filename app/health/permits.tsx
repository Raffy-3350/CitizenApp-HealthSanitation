import { HealthServiceWorkspaceScreen } from '@/src/features/health';
import { ApplySanitationPermitModal } from '@/src/features/services/components/HealthServiceModals';
import React from 'react';

export default function HealthPermitsRoute() {
  return (
    <HealthServiceWorkspaceScreen
      category="SANITATION PERMIT"
      title="Sanitation Permits"
      subtitle="Caloocan City Business & Food Establishment Clearances"
      actionButtonLabel="Apply Sanitation Permit"
      accentColor="#A78BFA"
      ctaTextColor="#FFFFFF"
      emptyTitle="No Sanitation Permits Yet"
      emptySubtitle="Tap the button above to submit a new sanitary permit application."
      renderModal={(visible, onClose) => (
        <ApplySanitationPermitModal visible={visible} onClose={onClose} />
      )}
    />
  );
}
