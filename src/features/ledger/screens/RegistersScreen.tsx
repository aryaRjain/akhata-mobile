import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLedgerState } from '../LedgerStateContext';
import { getDefaultDateForFinancialYear } from '../financialYears';
import {
  formatDisplayDate,
  formatIndianAmount,
} from '../ledgerMath';
import { buildMonthlyRegisterRows } from '../postingEngine';
import { getFinancialYearMonths } from '../reportsMath';
import { LedgerColors, LedgerMetrics } from '../theme';
import { useSafePullToRefresh } from '../useSafePullToRefresh';

/**
 * S-15 Registers screen.
 * Displays the April-March FY month strip and all Sales, Purchase, Receipt,
 * Payment, JV, and Uchlak vouchers recorded in the selected month.
 */
export function RegistersScreen() {
  const {
    activeFinancialYear,
    txVouchers,
    cashBankVouchers,
    jvVouchers,
    uchlakVouchers,
  } = useLedgerState();
  const months = useMemo(
    () => getFinancialYearMonths(getDefaultDateForFinancialYear(activeFinancialYear)),
    [activeFinancialYear],
  );
  const { refreshControl, scrollProps } = useSafePullToRefresh();
  const [selectedKey, setSelectedKey] = useState<string>(months[0]?.key ?? '2026-04');

  const selectedMonth = useMemo(
    () => months.find((m) => m.key === selectedKey) ?? months[0],
    [months, selectedKey],
  );

  const rows = useMemo(
    () =>
      buildMonthlyRegisterRows(selectedKey, {
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
      }),
    [selectedKey, txVouchers, cashBankVouchers, jvVouchers, uchlakVouchers],
  );

  const totalPaise = useMemo(
    () => rows.reduce((sum, r) => sum + r.amountPaise, 0),
    [rows],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        {/* Outlined Header Pill matching S-13/S-15 */}
        <View style={styles.headerPill}>
          <Text style={styles.headerPillText}>Registers</Text>
        </View>

        {/* Horizontally scrollable April–March FY month tiles */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.monthScroll}
          contentContainerStyle={styles.monthRow}>
          {months.map((item) => {
            const active = item.key === selectedKey;
            return (
              <Pressable
                key={item.key}
                onPress={() => setSelectedKey(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.monthTile,
                  active && styles.monthTileActive,
                  pressed && { opacity: 0.85 },
                ]}>
                <Text
                  style={[
                    styles.monthTileText,
                    active && styles.monthTileTextActive,
                  ]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Register Rows or Empty State */}
        {rows.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {selectedMonth ? selectedMonth.label : 'Registers'}
            </Text>
            <Text style={styles.emptyBody}>
              No register entries for {selectedMonth ? selectedMonth.label : 'this month'}.
            </Text>
          </View>
        ) : (
          <>
            <ScrollView
              style={styles.rowsScroll}
              contentContainerStyle={styles.rowsContent}
              refreshControl={refreshControl}
              {...scrollProps}>
              {rows.map((row) => (
                <View key={`${row.voucherType}-${row.id}`} style={styles.rowCard}>
                  <View style={styles.rowTop}>
                    <View style={styles.typeBadge}>
                      <Text style={styles.typeBadgeText}>
                        {row.voucherType} #{row.docNumber}
                      </Text>
                    </View>
                    <Text style={styles.rowDate}>{formatDisplayDate(row.date)}</Text>
                  </View>
                  <View style={styles.rowBottom}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowAccount} numberOfLines={1}>
                        {row.accountName}
                      </Text>
                      <Text style={styles.rowStatus}>{row.statusLabel}</Text>
                    </View>
                    <Text style={styles.rowAmount}>
                      ₹ {formatIndianAmount(row.amountPaise)}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={styles.totalBar}>
              <Text style={styles.totalText}>Total ({rows.length})</Text>
              <Text style={styles.totalText}>₹ {formatIndianAmount(totalPaise)}</Text>
            </View>
          </>
        )}
      </View>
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
    marginBottom: 16,
  },
  headerPillText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  monthScroll: {
    maxHeight: 54,
    marginBottom: 18,
  },
  monthRow: {
    gap: 8,
    alignItems: 'center',
    paddingVertical: 4,
  },
  monthTile: {
    minWidth: 94,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthTileActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  monthTileText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  monthTileTextActive: {
    color: LedgerColors.onAction,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  rowsScroll: {
    flex: 1,
  },
  rowsContent: {
    gap: 8,
    paddingBottom: 12,
  },
  rowCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeBadge: {
    backgroundColor: LedgerColors.selection,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.onSelection,
  },
  rowDate: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowAccount: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  rowStatus: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  totalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  totalText: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
});
