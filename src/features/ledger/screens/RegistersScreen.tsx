import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLocalTodayCalendarDay } from '../ledgerMath';
import { getFinancialYearMonths } from '../reportsMath';
import { LedgerColors, LedgerMetrics } from '../theme';

/**
 * S-15 Registers screen.
 * Reproduces the observed April-March month strip and empty register output state;
 * populated register rows remain unresolved in Phase 1/2 discovery.
 */
export function RegistersScreen() {
  const months = useMemo(
    () => getFinancialYearMonths(getLocalTodayCalendarDay()),
    [],
  );
  const [selectedKey, setSelectedKey] = useState<string>(months[0]?.key ?? '2026-04');

  const selectedMonth = useMemo(
    () => months.find((m) => m.key === selectedKey) ?? months[0],
    [months, selectedKey],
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

        {/* Observed Empty Output State */}
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>
            {selectedMonth ? selectedMonth.label : 'Registers'}
          </Text>
          <Text style={styles.emptyBody}>
            No register entries shown for this month. Populated register rows remain
            unresolved in Phase 1/2 discovery.
          </Text>
        </View>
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
});
