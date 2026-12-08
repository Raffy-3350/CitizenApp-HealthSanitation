import type { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  createVerifiedCitizenHealthRecord,
  fetchVerifiedCitizenHealthRecords,
  HealthAccessError,
  HealthCategory,
  HealthRecordDTO,
  NewHealthRecordInput,
} from './supabase-health-service';

export type { HealthCategory, NewHealthRecordInput };
export type HealthTransactionIcon = keyof typeof Ionicons.glyphMap;

export interface HealthTransaction extends Omit<HealthRecordDTO, 'icon'> {
  icon: HealthTransactionIcon;
}

export type HealthAccessState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'unauthenticated'
  | 'unverified'
  | 'error';

export interface HealthRecordsStoreState {
  records: HealthTransaction[];
  loading: boolean;
  accessState: HealthAccessState;
  error: string | null;
}

export interface RefreshHealthRecordsDeps {
  fetchRecords?: () => Promise<HealthRecordDTO[]>;
}

export interface AddHealthRecordDeps {
  createRecord?: (input: NewHealthRecordInput) => Promise<HealthRecordDTO>;
}

let tokenProvider: () => string | null = () => null;

export function registerHealthTokenProvider(provider: () => string | null): void {
  tokenProvider = provider;
}

let storeGeneration = 0;

let storeState: HealthRecordsStoreState = {
  records: [],
  loading: false,
  accessState: 'idle',
  error: null,
};

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function setState(next: HealthRecordsStoreState) {
  storeState = next;
  notifyListeners();
}

function normalizeIcon(icon?: string): HealthTransactionIcon {
  return (icon || 'document-text-outline') as HealthTransactionIcon;
}

function toHealthTransaction(dto: HealthRecordDTO): HealthTransaction {
  return {
    ...dto,
    icon: normalizeIcon(dto.icon),
  };
}

export function getHealthRecords(): HealthTransaction[] {
  return storeState.records;
}

export function getHealthRecordsState(): HealthRecordsStoreState {
  return storeState;
}

export function clearHealthRecords(): void {
  storeGeneration += 1;
  setState({
    records: [],
    loading: false,
    accessState: 'idle',
    error: null,
  });
}

function mapErrorToState(err: unknown): { accessState: HealthAccessState; message: string } {
  if (err instanceof HealthAccessError) {
    if (err.code === 'UNAUTHENTICATED') {
      return { accessState: 'unauthenticated', message: err.message };
    }
    if (err.code === 'NOT_VERIFIED') {
      return { accessState: 'unverified', message: err.message };
    }
    return { accessState: 'error', message: err.message };
  }
  const message =
    err instanceof Error ? err.message : 'Unable to load Health & Sanitation records.';
  return { accessState: 'error', message };
}

export async function refreshHealthRecords(deps?: RefreshHealthRecordsDeps): Promise<void> {
  const requestGen = ++storeGeneration;
  setState({
    ...storeState,
    loading: true,
    accessState: storeState.accessState === 'idle' ? 'loading' : storeState.accessState,
    error: null,
  });

  try {
    const fetcher =
      deps?.fetchRecords ??
      (() => fetchVerifiedCitizenHealthRecords({ token: tokenProvider() }));
    const fetched = await fetcher();
    if (requestGen !== storeGeneration) return;
    setState({
      records: fetched.map(toHealthTransaction),
      loading: false,
      accessState: 'ready',
      error: null,
    });
  } catch (err) {
    if (requestGen !== storeGeneration) return;
    const { accessState, message } = mapErrorToState(err);
    setState({
      records: accessState === 'unauthenticated' || accessState === 'unverified' ? [] : storeState.records,
      loading: false,
      accessState,
      error: message,
    });
  }
}

export async function addHealthRecord(
  input: NewHealthRecordInput,
  deps?: AddHealthRecordDeps
): Promise<HealthTransaction> {
  try {
    const creator =
      deps?.createRecord ??
      ((payload: NewHealthRecordInput) =>
        createVerifiedCitizenHealthRecord(payload, { token: tokenProvider() }));
    const createdDto = await creator(input);
    const created = toHealthTransaction(createdDto);

    setState({
      records: [created, ...storeState.records.filter((r) => r.id !== created.id)],
      loading: false,
      accessState: 'ready',
      error: null,
    });

    return created;
  } catch (err) {
    const { accessState, message } = mapErrorToState(err);
    if (accessState === 'unauthenticated' || accessState === 'unverified') {
      setState({
        records: [],
        loading: false,
        accessState,
        error: message,
      });
    }
    throw err;
  }
}

export function useHealthRecordsState(): HealthRecordsStoreState & {
  refresh: () => Promise<void>;
} {
  const [state, setLocalState] = useState<HealthRecordsStoreState>(storeState);

  useEffect(() => {
    const listener = () => setLocalState(storeState);
    listeners.add(listener);
    setLocalState(storeState);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const refresh = useCallback(() => refreshHealthRecords(), []);

  return {
    ...state,
    refresh,
  };
}

export function useHealthRecords(): HealthTransaction[] {
  const { records } = useHealthRecordsState();
  return records;
}
