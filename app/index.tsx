import { AuthService } from '@/src/services/auth-service';
import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function Index() {
  const [target, setTarget] = useState<'/(tabs)' | '/(auth)' | null>(null);

  useEffect(() => {
    let cancelled = false;
    void AuthService.loadStoredSession()
      .then(() => {
        if (cancelled) return;
        setTarget(AuthService.isCitizenVerified() ? '/(tabs)' : '/(auth)');
      })
      .catch(() => {
        if (!cancelled) setTarget('/(auth)');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!target) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' }}>
        <ActivityIndicator size="large" color="#165B7E" />
      </View>
    );
  }

  return <Redirect href={target as any} />;
}
