import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import 'react-native-reanimated';

import { LanguageProvider } from '@/src/context/LanguageContext';
import { SessionTimeoutProvider } from '@/src/context/SessionTimeoutContext';
import { ThemeProvider as AppThemeProvider } from '@/src/context/ThemeContext';
import { useColorScheme } from '@/src/hooks/use-color-scheme';
import { AuthService } from '@/src/services/auth-service';

export const unstable_settings = {
  initialRouteName: '(auth)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    void AuthService.loadStoredSession();
  }, []);

  return (
    <LanguageProvider>
      <AppThemeProvider>
        <SessionTimeoutProvider>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="education" />
              <Stack.Screen name="health" />
              <Stack.Screen name="business" />
              <Stack.Screen name="housing" />
              <Stack.Screen name="emergency" />
              <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
              <Stack.Screen name="settings" options={{ presentation: 'card' }} />
            </Stack>
            <StatusBar style="auto" />
          </ThemeProvider>
        </SessionTimeoutProvider>
      </AppThemeProvider>
    </LanguageProvider>
  );
}
