import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BackArrowIcon,
  AkhataLogo,
  ChevronRightIcon,
  MenuSymbolIcon,
} from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { LedgerColors, LedgerMetrics } from '../theme';

interface ReportsMenuItem {
  key: string;
  label: string;
  symbol: 'ledger' | 'registers' | 'balances';
}

const REPORTS_MENU_ITEMS: ReportsMenuItem[] = [
  { key: 'ledger', label: 'Ledger', symbol: 'ledger' },
  { key: 'registers', label: 'Registers', symbol: 'registers' },
  { key: 'balances', label: 'Balances', symbol: 'balances' },
  { key: 'inventory', label: 'Inventory', symbol: 'registers' },
];

export function ReportsScreen() {
  const router = useRouter();
  const [noticeLabel, setNoticeLabel] = useState<string | null>(null);

  const handlePressItem = (item: ReportsMenuItem) => {
    if (item.key === 'ledger') {
      router.push('/reports/ledger');
      return;
    }
    if (item.key === 'registers') {
      router.push('/reports/registers');
      return;
    }
    if (item.key === 'balances') {
      router.push('/reports/balances');
      return;
    }
    if (item.key === 'inventory') {
      router.push('/reports/inventory');
      return;
    }
    setNoticeLabel(item.label);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.8 }]}>
            <BackArrowIcon />
          </Pressable>
        </View>

        <View style={styles.logoBlock}>
          <AkhataLogo size={94} />
        </View>

        <View style={styles.menuList}>
          {REPORTS_MENU_ITEMS.map((item) => (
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
    paddingTop: 12,
    paddingBottom: 28,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  backCircle: {
    width: LedgerMetrics.backButtonSize,
    height: LedgerMetrics.backButtonSize,
    borderRadius: LedgerMetrics.backButtonSize / 2,
    backgroundColor: LedgerColors.backButton,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoBlock: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 46,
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
