import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * StandaloneTabBar — identical docked design to CustomTabBar,
 * used by department layout screens outside (tabs)/ that still need the nav bar.
 */
export function StandaloneTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { isDarkMode } = useTheme();
  const { labels } = useLanguage();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  const activeColor = isDarkMode ? '#38BDF8' : '#176B87';
  const inactiveColor = isDarkMode ? '#64748B' : '#94A3B8';

  const tabItems = [
    { route: '/(tabs)/', icon: 'house.fill', label: labels.tabHome },
    { route: '/(tabs)/services', icon: 'square.grid.2x2.fill', label: labels.tabServices },
    { route: '/(tabs)/records', icon: 'map', label: labels.tabMaps, isCenter: true },
    { route: '/(tabs)/tracker', icon: 'doc.text.fill', label: labels.tabTracker },
    { route: '/(tabs)/profile', icon: 'person.crop.circle.fill', label: labels.tabProfile },
  ] as const;

  return (
    <View
      style={[
        styles.container,
        {
          height: 60 + bottomInset,
          paddingBottom: bottomInset,
        },
        isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
      ]}>
      {tabItems.map((item) => {
        const isCenter = 'isCenter' in item && item.isCenter;
        const isActive = item.route === '/(tabs)/'
          ? pathname === '/'
          : pathname.startsWith(item.route.replace('/(tabs)', ''));
        const color = isActive ? activeColor : inactiveColor;

        if (isCenter) {
          return (
            <TouchableOpacity
              key={item.route}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => router.push(item.route as any)}
              activeOpacity={0.85}
              style={styles.centerButtonContainer}>
              <View style={[styles.centerCircle, isDarkMode && { borderColor: '#1C2541' }]}>
                <IconSymbol name="shield.fill" size={28} color="#FFFFFF" />
              </View>
              <Text style={[styles.centerLabel, { color }]}>{item.label}</Text>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={item.route}
            accessibilityRole="button"
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.7}
            style={styles.tabItem}>
            <View style={styles.iconWrapper}>
              <IconSymbol name={item.icon as any} size={22} color={color} />
            </View>
            <Text style={[styles.tabLabel, { color }]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: 70,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  iconWrapper: {
    position: 'relative',
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  centerButtonContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 6,
    height: '100%',
  },
  centerCircle: {
    position: 'absolute',
    top: -30,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 12,
  },
  centerLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 25,
  },
});
