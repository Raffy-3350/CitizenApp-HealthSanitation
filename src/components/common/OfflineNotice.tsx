import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';

export interface OfflineNoticeProps {
  visible: boolean;
  onRetry?: () => void;
  isRetrying?: boolean;
  message?: string;
  style?: any;
}

export function OfflineNotice({
  visible,
  onRetry,
  isRetrying = false,
  message = 'Offline Mode — Showing saved data',
  style,
}: OfflineNoticeProps) {
  const { isDarkMode } = useTheme();

  if (!visible) return null;

  return (
    <View
      style={[
        styles.container,
        isDarkMode
          ? { backgroundColor: '#1E293B', borderColor: '#334155' }
          : { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
        style,
      ]}
      accessibilityRole="alert"
    >
      <View style={styles.leftRow}>
        <View
          style={[
            styles.iconCircle,
            isDarkMode ? { backgroundColor: '#334155' } : { backgroundColor: '#E2E8F0' },
          ]}
        >
          <IconSymbol
            name="wifi.slash"
            size={14}
            color={isDarkMode ? '#F59E0B' : '#D97706'}
          />
        </View>
        <Text
          style={[styles.text, isDarkMode ? { color: '#F8FAFC' } : { color: '#334155' }]}
          numberOfLines={1}
        >
          {message}
        </Text>
      </View>
      {onRetry && (
        <TouchableOpacity
          onPress={onRetry}
          disabled={isRetrying}
          style={[
            styles.retryBtn,
            isDarkMode ? { backgroundColor: '#334155' } : { backgroundColor: '#E2E8F0' },
          ]}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.retryText,
              isDarkMode ? { color: '#38BDF8' } : { color: '#0284C7' },
            ]}
          >
            {isRetrying ? 'Retrying...' : 'Retry'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
    marginRight: 8,
  },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
  },
});