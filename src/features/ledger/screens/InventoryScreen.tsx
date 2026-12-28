import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLedgerState } from '../LedgerStateContext';
import { BackArrowIcon } from '../components/LedgerIcons';
import {
  computeInventoryRows,
  formatPackingSizeLabel,
} from '../inventory';
import { LedgerColors, LedgerMetrics } from '../theme';
import { useSafePullToRefresh } from '../useSafePullToRefresh';

/**
 * Reports -> Inventory screen.
 * Shows one row per (productId, packDim1, packDim2) from committed Sales & Purchase vouchers.
 * Columns: Product | Packing Size | Available Boxes.
 */
export function InventoryScreen() {
  const router = useRouter();
  const { products, txVouchers, openingStockByKey } = useLedgerState();
  const [query, setQuery] = useState('');
  const { refreshControl, scrollProps } = useSafePullToRefresh();

  const allRows = useMemo(
    () => computeInventoryRows(products, txVouchers, openingStockByKey),
    [products, txVouchers, openingStockByKey],
  );

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((row) => {
      const sizeStr = `${row.packDim1}`;
      const hay = `${row.productName} ${row.shortCode} ${sizeStr}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allRows, query]);

  const totalBoxes = useMemo(
    () => visibleRows.reduce((sum, r) => sum + r.availableBoxes, 0),
    [visibleRows],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.85 }]}>
            <BackArrowIcon size={24} color={LedgerColors.onAction} />
          </Pressable>
          <View style={styles.headerPill}>
            <Text style={styles.headerPillText}>Inventory</Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchBar}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search product or packing size (e.g. 24x36)"
            placeholderTextColor={LedgerColors.inkSecondary}
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityLabel="Clear inventory search"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Table Frame */}
        <View style={styles.tableFrame}>
          <View style={styles.tableHeader}>
            <Text style={[styles.thText, styles.colProduct]}>Product</Text>
            <Text style={[styles.thText, styles.colSize]}>Packing Size</Text>
            <Text style={[styles.thText, styles.colBoxes]}>Available Boxes</Text>
          </View>

          {visibleRows.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No inventory items</Text>
              <Text style={styles.emptySub}>
                Save a Purchase or Sale with a valid Packing Size to see stock here.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={styles.rowsScroll}
              refreshControl={refreshControl}
              {...scrollProps}>
              {visibleRows.map((row, idx) => (
                <View
                  key={row.key}
                  style={[
                    styles.row,
                    idx < visibleRows.length - 1 && styles.rowDivider,
                  ]}>
                  <View style={styles.colProduct}>
                    <Text style={styles.productName} numberOfLines={2}>
                      {row.productName}
                    </Text>
                    {row.shortCode ? (
                      <Text style={styles.productMeta}>
                        #{row.shortCode}
                        {row.uom ? ` • ${row.uom}` : ''}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.cellText, styles.colSize]}>
                    {formatPackingSizeLabel(row.packDim1)}
                  </Text>
                  <Text
                    style={[
                      styles.boxesText,
                      styles.colBoxes,
                      row.availableBoxes === 0 && styles.boxesZero,
                    ]}>
                    {row.availableBoxes}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Total Footer */}
        <View style={styles.totalBar}>
          <Text style={styles.totalText}>Total ({visibleRows.length})</Text>
          <Text style={styles.totalText}>{totalBoxes} Boxes</Text>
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
    paddingTop: 12,
    paddingBottom: 12,
    gap: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backCircle: {
    width: LedgerMetrics.backButtonSize,
    height: LedgerMetrics.backButtonSize,
    borderRadius: LedgerMetrics.backButtonSize / 2,
    backgroundColor: LedgerColors.backButton,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerPill: {
    flex: 1,
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: LedgerColors.inkPrimary,
    backgroundColor: LedgerColors.inputFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerPillText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
  },
  clearBtn: {
    padding: 6,
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  tableFrame: {
    flex: 1,
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.strongSurface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  thText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
  colProduct: {
    flex: 1.6,
    paddingRight: 8,
  },
  colSize: {
    width: 96,
    textAlign: 'center',
  },
  colBoxes: {
    width: 84,
    textAlign: 'right',
  },
  rowsScroll: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.cardBorder,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  productMeta: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  cellText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  boxesText: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  boxesZero: {
    color: LedgerColors.inkSecondary,
  },
  emptyBox: {
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  emptySub: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  totalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  totalText: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
});
