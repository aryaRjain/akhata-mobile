import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AkhataLogo,
  ChevronRightIcon,
  MenuSymbolIcon,
} from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { LedgerColors, LedgerMetrics } from '../theme';
import { useSafePullToRefresh } from '../useSafePullToRefresh';

interface HomeMenuItem {
  key: string;
  label: string;
  symbol: 'employee' | 'products' | 'accounts' | 'transactions' | 'reports' | 'password' | 'settings';
  inScope: boolean;
}

const HOME_MENU_ITEMS: HomeMenuItem[] = [
  { key: 'employee', label: 'Employee', symbol: 'employee', inScope: true },
  { key: 'products', label: 'Products', symbol: 'products', inScope: true },
  { key: 'accounts', label: 'Accounts', symbol: 'accounts', inScope: true },
  { key: 'transactions', label: 'Transactions', symbol: 'transactions', inScope: true },
  { key: 'reports', label: 'Reports', symbol: 'reports', inScope: true },
  { key: 'change-password', label: 'Change Password', symbol: 'password', inScope: true },
  { key: 'settings', label: 'Settings', symbol: 'settings', inScope: true },
];

export function HomeScreen() {
  const router = useRouter();
  const [noticeLabel, setNoticeLabel] = useState<string | null>(null);
  const { refreshControl, scrollProps } = useSafePullToRefresh();

  const handlePressItem = (item: HomeMenuItem) => {
    if (item.key === 'employee') {
      router.push('/employee');
      return;
    }
    if (item.key === 'products') {
      router.push('/products');
      return;
    }
    if (item.key === 'accounts') {
      router.push('/accounts');
      return;
    }
    if (item.key === 'transactions') {
      router.push('/transactions');
      return;
    }
    if (item.key === 'reports') {
      router.push('/reports');
      return;
    }
    if (item.key === 'change-password') {
      router.push('/change-password');
      return;
    }
    if (item.key === 'settings') {
      router.push('/settings');
      return;
    }
    setNoticeLabel(item.label);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        {...scrollProps}>
        <View style={styles.logoBlock}>
          <AkhataLogo size={94} />
          <Text style={styles.brandTitle}>Akhata</Text>
        </View>

        <View style={styles.menuList}>
          {HOME_MENU_ITEMS.map((item) => (
            <View key={item.key}>
              <Pressable
                onPress={() => handlePressItem(item)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                <View style={styles.rowLeft}>
                  <MenuSymbolIcon symbol={item.symbol} size={26} />
                  <Text style={styles.menuLabel}>{item.label}</Text>
                </View>
                <ChevronRightIcon />
              </Pressable>
              <View style={styles.divider} />
            </View>
          ))}
        </View>
      </ScrollView>

      <NoticeModal
        visible={noticeLabel !== null}
        title={noticeLabel ?? ''}
        message="Outside this preview"
        onClose={() => setNoticeLabel(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  scroll: {
    flex: 1,
  },
  container: {
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 28,
    paddingBottom: 28,
  },
  logoBlock: {
    alignItems: 'center',
    marginBottom: 42,
  },
  brandTitle: {
    marginTop: 12,
    fontSize: LedgerMetrics.fontTitle,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  menuList: {
    width: '100%',
  },
  menuRow: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  menuRowPressed: {
    backgroundColor: LedgerColors.rowPressed,
    borderRadius: 8,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  menuLabel: {
    fontSize: LedgerMetrics.fontMenu,
    color: LedgerColors.inkPrimary,
    fontWeight: '400',
  },
  divider: {
    height: 1,
    backgroundColor: LedgerColors.dividerHairline,
    marginHorizontal: 4,
  },
});
