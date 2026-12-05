import { DomainApplication, CivicDomainCategory } from '@/types/domain';
import { ApiClient } from './api-client';

export interface SummaryCounts {
  active_requests_count: number;
  ready_documents_count: number;
  grant_release_count: number;
}

export type TransactionType =
  | 'Scholarship Application'
  | 'Scholarship Renewal'
  | 'Scholarship Grant'
  | 'Health Permit'
  | 'Business License'
  | 'Housing Application'
  | 'Emergency Assistance'
  | 'Identity Document'
  | 'Social Service'
  | 'Transport Permit'
  | 'Treasury Transaction'
  | 'Facility Request'
  | 'Civic Request';

export interface TrackedItem {
  id: string;
  raw_id?: number;
  code: string;
  type: TransactionType;
  serviceTitle: string;
  domainId: string;
  domain?: CivicDomainCategory;
  category?: string;
  status: string;
  displayStatus: string;
  createdAt: string;
  updatedAt: string;
  details?: {
    program_name?: string;
    program_code?: string;
    application_code?: string;
    renewal_code?: string;
    release_code?: string;
    academic_period?: string;
    total_amount?: number;
    components?: Array<{
      component_id: number;
      component_type: string;
      amount: number;
      status: string;
    }>;
    department?: string;
    office?: string;
    reference_number?: string;
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    estimated_completion?: string;
  };
}

export class CivicApiService {
  /**
   * Fetch Citizen Summary Counts from Education Backend API
   * Endpoint: /api/v1/education/citizen/summary-counts
   * Returns SummaryCounts object on success, or null on network/API error.
   */
  static async getCitizenSummaryCounts(): Promise<SummaryCounts | null> {
    try {
      const data = await ApiClient.get<{ data: SummaryCounts }>(
        '/education/citizen/summary-counts',
        { subsystem: 'education', timeoutMs: 12000, skip401Handling: true }
      );
      return data?.data || null;
    } catch (err: any) {
      if (err.message && err.message.includes('Session expired')) {
        throw err;
      }
      return null;
    }
  }

  /**
   * Fetch Real Tracked Education Items from Backend API
   * Endpoint: /api/v1/education/citizen/tracked-items
   * Returns TrackedItem[] on success, or null on network/API error.
   */
  static async getTrackedItems(): Promise<TrackedItem[] | null> {
    try {
      const data = await ApiClient.get<{ data: TrackedItem[] }>(
        '/education/citizen/tracked-items',
        { subsystem: 'education', timeoutMs: 12000, skip401Handling: true }
      );
      return data?.data || [];
    } catch (err: any) {
      if (err.message && err.message.includes('Session expired')) {
        throw err;
      }
      return null;
    }
  }

  /**
   * @deprecated Legacy application fetcher shim. Citizen applications are tracked via getTrackedItems().
   */
  static async getApplications(_identifier?: string): Promise<DomainApplication[]> {
    return [];
  }
}