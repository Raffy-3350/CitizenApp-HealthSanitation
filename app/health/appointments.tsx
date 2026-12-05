import { HealthServiceWorkspaceScreen } from '@/src/features/health';
import { BookAppointmentModal } from '@/src/features/services/components/HealthServiceModals';
import React from 'react';

export default function HealthAppointmentsRoute() {
  return (
    <HealthServiceWorkspaceScreen
      category="APPOINTMENT"
      title="Health Appointments"
      subtitle="Caloocan City Health Centers & Medical Clinics"
      actionButtonLabel="Book Health Appointment"
      accentColor="#38BDF8"
      ctaTextColor="#0F172A"
      emptyTitle="No Appointments Yet"
      emptySubtitle="Tap the button above to schedule a clinic or medical consultation."
      renderModal={(visible, onClose) => (
        <BookAppointmentModal visible={visible} onClose={onClose} />
      )}
    />
  );
}
