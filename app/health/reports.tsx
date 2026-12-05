import { HealthServiceWorkspaceScreen } from '@/src/features/health';
import { ReportHealthIssueScreen } from '@/src/features/services/ReportHealthIssueScreen';
import React from 'react';

export default function HealthReportsRoute() {
  return (
    <HealthServiceWorkspaceScreen
      category="FILED REPORT"
      title="Health & Sanitation Reports"
      subtitle="Caloocan City Community Environmental & Sanitation Reporting"
      actionButtonLabel="File Health & Sanitation Report"
      accentColor="#FBBF24"
      ctaTextColor="#0F172A"
      emptyTitle="No Filed Reports Yet"
      emptySubtitle="Tap the button above to report a community sanitation or health hazard."
      renderModal={(visible, onClose) => (
        <ReportHealthIssueScreen visible={visible} onClose={onClose} />
      )}
    />
  );
}
