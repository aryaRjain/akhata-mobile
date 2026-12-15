import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AkhataLogo,
  BackArrowIcon,
  ChevronRightIcon,
  MenuSymbolIcon,
} from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { LedgerColors, LedgerMetrics } from '../theme';

interface TransactionMenuItem {
  key: 'sales' | 'purchase' | 'receipts' | 'payments' | 'jv' | 'uchlak';
  label: string;
}

const TRANSACTION_MENU_ITEMS: TransactionMenuItem[] = [
  { key: 'sales', label: 'Sales' },
  { key: 'purchase', label: 'Purchase' },
  { key: 'receipts', label: 'Receipts' },
  { key: 'payments', label: 'Payments' },
  { key: 'jv', label: 'JV' },
  { key: 'uchlak', label: 'Uchlak' },
];

export function TransactionsMenuScreen() {
  const router = useRouter();
  const [noticeLabel, setNoticeLabel] = useState<string | null>(null);

  const handlePressItem = (item: TransactionMenuItem) => {
    if (item.key === 'sales') {
      router.push('/transactions/sales');
      return;
    }
    if (item.key === 'purchase') {
      router.push('/transactions/purchase');
      return;
    }
    if (item.key === 'receipts') {
      router.push('/transactions/receipts');
      return;
    }
    if (item.key === 'payments') {
      router.push('/transactions/payments');
      return;
    }
    if (item.key === 'jv') {
      router.push('/transactions/jv');
      return;
    }
    if (item.key === 'uchlak') {
      router.push('/transactions/uchlak');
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
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/');
              }
            }}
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
          {TRANSACTION_MENU_ITEMS.map((item) => (
            <View key={item.key}>
              <Pressable
                onPress={() => handlePressItem(item)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
                <View style={styles.rowLeft}>
                  <MenuSymbolIcon symbol={item.key} size={26} />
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
        message="Outside this preview — coming in the next increment."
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
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  backCircle: {
    width: LedgerMetrics.backButtonSize,
    height: LedgerMetrics.backButtonSize,
    borderRadius: LedgerMetrics.backButtonSize / 2,
    backgroundColor: LedgerColors.backButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  menuList: {
    width: '100%',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  menuRowPressed: {
    backgroundColor: LedgerColors.rowPressed,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  menuLabel: {
    fontSize: 18,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: LedgerColors.dividerHairline,
    marginLeft: 44,
  },
});
