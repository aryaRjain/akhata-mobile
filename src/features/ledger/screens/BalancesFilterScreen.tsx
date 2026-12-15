import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateRangePickerModal } from '../components/DateRangePickerModal';
import { CalendarGlyph } from '../components/LedgerIcons';
import { formatDisplayDate } from '../ledgerMath';
import { useLedgerState } from '../LedgerStateContext';
import { LedgerColors, LedgerMetrics } from '../theme';

/**
 * S-16 Balances (Filter) screen.
 * Defaults to a one-year lookback range and opens Balances Output (S-17).
 */
export function BalancesFilterScreen() {
  const router = useRouter();
  const { balancesDateRange, setBalancesDateRange } = useLedgerState();
  const [dateModalOpen, setDateModalOpen] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dateModalOpen) {
        setDateModalOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [dateModalOpen]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.headerPill}>
          <Text style={styles.headerPillText}>Balances</Text>
        </View>

        <Pressable
          onPress={() => setDateModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Select balances date range"
          style={({ pressed }) => [styles.datePill, pressed && { opacity: 0.85 }]}>
          <Text style={styles.dateText}>
            {formatDisplayDate(balancesDateRange.from)}
            {'  to  '}
            {formatDisplayDate(balancesDateRange.to)}
          </Text>
          <CalendarGlyph />
        </Pressable>

        <Pressable
          onPress={() => router.push('/reports/balances/output')}
          accessibilityRole="button"
          accessibilityLabel="Report"
          style={({ pressed }) => [styles.reportBtn, pressed && { opacity: 0.88 }]}>
          <Text style={styles.reportBtnText}>Report</Text>
        </Pressable>
      </View>

      <DateRangePickerModal
        visible={dateModalOpen}
        initialRange={balancesDateRange}
        onCancel={() => setDateModalOpen(false)}
        onApply={(nextRange) => {
          setBalancesDateRange(nextRange);
          setDateModalOpen(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  container: {
    flex: 1,
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 18,
  },
  headerPill: {
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: LedgerColors.inkPrimary,
    backgroundColor: LedgerColors.inputFill,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerPillText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  datePill: {
    height: LedgerMetrics.inputHeight,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  dateText: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  reportBtn: {
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reportBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.onAction,
  },
});
