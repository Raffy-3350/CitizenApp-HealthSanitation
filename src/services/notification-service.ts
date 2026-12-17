import { API_BASE_URL } from './auth-service';
import { fetchPublicHealthData } from './supabase-health-service';

export interface CivicAlert {
  id: string;
  title: string;
  body: string;
  category: 'Broadcast' | 'Domain Update' | 'Emergency Alert' | 'Service Status';
  timestamp: string;
  isRead: boolean;
  department?: string;
  actionUrl?: string;
}

export class NotificationService {
  /**
   * Fetch live Citizen Notifications from CIVentral PHP Backend API
   * and live Health & Sanitation public announcements from Supabase.
   * Returns an empty array when no live notifications exist (never hardcoded demo alerts).
   */
  static async getCivicAlerts(identifier?: string): Promise<CivicAlert[]> {
    const collected: CivicAlert[] = [];

    // 1. Live CIVentral citizen notifications
    try {
      const endpoints = [`${API_BASE_URL}/notifications`, `${API_BASE_URL}/get-notifications.php`];
      let response: Response | null = null;
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email: identifier || '' }),
          });
          if (res.ok) {
            response = res;
            break;
          }
        } catch {}
      }

      if (response) {
        const text = await response.text();
        try {
          const json = JSON.parse(text);
          if (json?.status === 'success' && Array.isArray(json.data)) {
            for (const item of json.data) {
              collected.push({
                id: item.notification_id || item.id || `ALT-${collected.length + 1}`,
                title: item.title || 'City Announcement',
                body: item.body || item.message || '',
                category: item.category || 'Broadcast',
                timestamp: item.timestamp || item.created_at || 'Recent',
                isRead: Boolean(item.is_read || item.isRead),
                department: item.department || 'Caloocan Public Information Office',
              });
            }
          }
        } catch {}
      }
    } catch {}

    // 2. Live Health & Sanitation public announcements from Supabase
    try {
      const publicData = await fetchPublicHealthData();
      for (const ann of publicData.announcements) {
        collected.push({
          id: ann.id,
          title: ann.title,
          body: ann.body,
          category: ann.category,
          timestamp: ann.timestamp,
          isRead: false,
          department: ann.department,
        });
      }
    } catch {}

    return collected;
  }
}
