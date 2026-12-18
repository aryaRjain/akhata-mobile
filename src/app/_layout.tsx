import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerStateProvider } from '@/features/ledger/LedgerStateContext';
import { AuthAndAmcGate } from '@/features/ledger/components/AuthAndAmcGate';
import { LedgerColors } from '@/features/ledger/theme';
import { expo } from '../../app.json';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <LedgerStateProvider>
        <Head>
          <title>{expo.name}</title>
          <meta name="theme-color" content={LedgerColors.canvasPrimary} />
        </Head>
        <StatusBar style="dark" />
        <AuthAndAmcGate>
          <Stack
            screenOptions={{
              headerShown: false,
              title: expo.name,
              contentStyle: { backgroundColor: LedgerColors.canvasPrimary },
              animation: 'slide_from_right',
            }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="employee" />
            <Stack.Screen name="products" />
            <Stack.Screen name="accounts" />
            <Stack.Screen name="change-password" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="transactions/index" />
            <Stack.Screen name="transactions/sales" />
            <Stack.Screen name="transactions/purchase" />
            <Stack.Screen name="transactions/receipts" />
            <Stack.Screen name="transactions/payments" />
            <Stack.Screen name="transactions/jv" />
            <Stack.Screen name="transactions/uchlak" />
            <Stack.Screen name="reports/index" />
            <Stack.Screen name="reports/ledger" />
            <Stack.Screen name="reports/statement" />
            <Stack.Screen name="reports/registers" />
            <Stack.Screen name="reports/balances/index" />
            <Stack.Screen name="reports/balances/output" />
          </Stack>
        </AuthAndAmcGate>
      </LedgerStateProvider>
    </SafeAreaProvider>
  );
}
