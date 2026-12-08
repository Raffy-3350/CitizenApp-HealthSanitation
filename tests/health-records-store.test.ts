import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addHealthRecord,
  clearHealthRecords,
  getHealthRecords,
  getHealthRecordsState,
  refreshHealthRecords,
} from '../src/services/health-records-store';
import { HealthAccessError, HealthRecordDTO } from '../src/services/supabase-health-service';

const SAMPLE_RECORD: HealthRecordDTO = {
  id: 'APT-2041',
  category: 'APPOINTMENT',
  title: 'General Consultation',
  status: 'Pending',
  statusColor: '#D97706',
  qrId: 'QR-APT-2041',
  description: 'Requested via Citizen App',
  address: 'Caloocan City Health Center',
  fee: '₱0.00',
  color: '#10B981',
  icon: 'calendar-outline',
  actionLabel: 'View Appointment Details',
  certificateTitle: 'Health Appointment Record',
  certificateLabel: 'CALOOCAN CITY HEALTH APPOINTMENT',
  certificateSubject: 'General Consultation',
  certificateType: 'General Consultation',
  certificateHint: 'Present this appointment QR code when checking in at the health center',
  certificateStatusLabel: 'Appointment Status',
  certificateDateLabel: 'Scheduled Date',
  certificateDate: '2026-12-15',
};

test('initial health records store starts empty with zero hardcoded demo records', () => {
  clearHealthRecords();
  assert.deepEqual(getHealthRecords(), []);
  assert.equal(getHealthRecordsState().accessState, 'idle');
});

test('refreshHealthRecords sets unverified accessState and clears records on NOT_VERIFIED', async () => {
  await refreshHealthRecords({
    fetchRecords: async () => {
      throw new HealthAccessError('NOT_VERIFIED', 'Citizen verification required', 'Pending');
    },
  });

  const state = getHealthRecordsState();
  assert.equal(state.accessState, 'unverified');
  assert.deepEqual(state.records, []);
  assert.equal(state.loading, false);
});

test('refreshHealthRecords sets unauthenticated accessState and clears records on UNAUTHENTICATED', async () => {
  await refreshHealthRecords({
    fetchRecords: async () => {
      throw new HealthAccessError('UNAUTHENTICATED', 'Sign in required');
    },
  });

  const state = getHealthRecordsState();
  assert.equal(state.accessState, 'unauthenticated');
  assert.deepEqual(state.records, []);
});

test('refreshHealthRecords loads verified citizen records and sets ready state', async () => {
  await refreshHealthRecords({
    fetchRecords: async () => [SAMPLE_RECORD],
  });

  const state = getHealthRecordsState();
  assert.equal(state.accessState, 'ready');
  assert.equal(state.records.length, 1);
  assert.equal(state.records[0].id, 'APT-2041');
});

test('addHealthRecord persists via service and prepends returned record; throws without mutating on NOT_VERIFIED', async () => {
  clearHealthRecords();

  const created = await addHealthRecord(
    {
      category: 'APPOINTMENT',
      title: 'General Consultation',
      description: 'Requested via Citizen App',
      address: 'Caloocan City Health Center',
    },
    {
      createRecord: async () => SAMPLE_RECORD,
    }
  );

  assert.equal(created.id, 'APT-2041');
  assert.equal(getHealthRecords().length, 1);

  await assert.rejects(
    () =>
      addHealthRecord(
        {
          category: 'FILED REPORT',
          title: 'Drainage Issue',
          description: 'Blocked drain',
          address: 'Barangay 171',
        },
        {
          createRecord: async () => {
            throw new HealthAccessError('NOT_VERIFIED', 'Verification required');
          },
        }
      ),
    (err: any) => err instanceof HealthAccessError && err.code === 'NOT_VERIFIED'
  );
  assert.equal(getHealthRecordsState().accessState, 'unverified');
  assert.deepEqual(getHealthRecords(), []);
});

test('clearHealthRecords resets records and accessState to prevent cross-user leakage on logout', async () => {
  await refreshHealthRecords({
    fetchRecords: async () => [SAMPLE_RECORD],
  });
  assert.equal(getHealthRecords().length, 1);

  clearHealthRecords();
  assert.deepEqual(getHealthRecords(), []);
  assert.equal(getHealthRecordsState().accessState, 'idle');
});

test('stale in-flight refreshHealthRecords does not overwrite state after clearHealthRecords (logout race)', async () => {
  clearHealthRecords();
  let resolveFetch!: (rows: HealthRecordDTO[]) => void;
  const slowFetch = new Promise<HealthRecordDTO[]>((resolve) => {
    resolveFetch = resolve;
  });

  const refreshPromise = refreshHealthRecords({
    fetchRecords: () => slowFetch,
  });

  // User logs out while slow fetch is still in flight
  clearHealthRecords();

  // Slow fetch resolves afterwards with old user's records
  resolveFetch([SAMPLE_RECORD]);
  await refreshPromise;

  assert.deepEqual(getHealthRecords(), []);
  assert.equal(getHealthRecordsState().accessState, 'idle');
});
