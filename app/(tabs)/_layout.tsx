import { HeaderBar } from '@/src/components/common/HeaderBar';
import { CustomTabBar } from '@/src/components/navigation/CustomTabBar';
import { useLanguage } from '@/src/context/LanguageContext';
import { AuthService } from '@/src/services/auth-service';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';

export default function TabLayout() {
  const { labels } = useLanguage();

  if (!AuthService.canAccessTabs()) {
    AuthService.clearCurrentUser();
    return <Redirect href={'/(auth)' as any} />;
  }

  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        header: () => (
          <HeaderBar
            subtitle="Caloocan Government Services"
          />
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: labels.tabHome,
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: labels.tabServices,
        }}
      />
      <Tabs.Screen
        name="records"
        options={{
          title: labels.tabMaps,
        }}
      />
      <Tabs.Screen
        name="tracker"
        options={{
          title: labels.tabTracker,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: labels.tabProfile,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Notifications',
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: 'Health Map',
          href: null, // hidden from tab bar — navigate via router.push('/(tabs)/alerts')
        }}
      />
    </Tabs>
  );
}
