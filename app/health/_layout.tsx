import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { HeaderBar } from '@/src/components/common/HeaderBar';
import { StandaloneTabBar } from '@/src/components/navigation/StandaloneTabBar';
import { useTheme } from '@/src/context/ThemeContext';

export default function HealthLayout() {
  const { isDarkMode } = useTheme();
  return (
    <View style={[styles.shell, isDarkMode && { backgroundColor: '#0B132B' }]}>
      <HeaderBar subtitle="Caloocan Health & Sanitation" />
      <View style={styles.content}>
        <Stack screenOptions={{ headerShown: false }} />
      </View>
      <StandaloneTabBar />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { flex: 1 },
});
