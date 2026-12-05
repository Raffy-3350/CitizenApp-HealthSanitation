/**
 * Stub for status-notification-service.
 * Original requires expo-notifications, expo-task-manager, expo-background-fetch which are not installed.
 * This stub provides a no-op implementation.
 */

export interface VerificationResult {
  verification_status?: string;
  citizen_id_number?: string;
  admin_action_notes?: string;
  rejection_reason?: string;
}

export interface NotificationOptions {
  verificationResult?: VerificationResult;
}

export async function checkAndNotifyStatusTransitions(
  _options: NotificationOptions
): Promise<void> {
  // No-op: background notification service not available
  // Original implementation would check for status changes and send push notifications
  return;
}

// Settings notification preference stubs
let statusNotificationsEnabled = true;

export async function getStatusNotificationsEnabled(): Promise<boolean> {
  return statusNotificationsEnabled;
}

export async function setStatusNotificationsEnabled(enabled: boolean): Promise<void> {
  statusNotificationsEnabled = enabled;
}

export default {
  checkAndNotifyStatusTransitions,
  getStatusNotificationsEnabled,
  setStatusNotificationsEnabled,
};