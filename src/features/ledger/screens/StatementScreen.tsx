import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountPickerModal } from '../components/AccountPickerModal';
import { DateRangePickerModal } from '../components/DateRangePickerModal';
import { FooterActionIcon, FunnelGlyph, PersonGlyph } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import {
  computeAccountStatement,
  formatDisplayDate,
  formatIndianAmount,
  formatShortDate,
  formatSignedBalance,
} from '../ledgerMath';
import { useLedgerState } from '../LedgerStateContext';
import { sharePdfDocument } from '../printPdf';
import {
  buildStatementPdfSpec,
  buildStatementPrintHtml,
} from '../printTemplates';
import { LedgerColors, LedgerMetrics } from '../theme';
import type { CalendarDay, DateRange, StatementTab } from '../types';
import { useSafePullToRefresh } from '../useSafePullToRefresh';

function SideBadge({ side }: { side: 'Dr' | 'Cr' }) {
  return (
    <View
      style={[
        styles.sideBadge,
        side === 'Dr' ? styles.sideBadgeDr : styles.sideBadgeCr,
      ]}>
      <Text style={[styles.sideBadgeText, side === 'Cr' && styles.sideBadgeCrText]}>{side}</Text>
    </View>
  );
}

export function StatementScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    accountId?: string;
    previewOnly?: string;
    from?: string;
    to?: string;
  }>();
  const isReadOnlyPreview = params.previewOnly === '1';
  const { refreshControl, scrollProps } = useSafePullToRefresh();

  const {
    accounts,
    vouchers,
    selectedAccount,
    setSelectedAccountId,
    dateRange,
    setDateRange,
    refreshSampleData,
  } = useLedgerState();

  const initialPreviewRange: DateRange = useMemo(() => {
    if (params.from && params.to) {
      return {
        from: params.from as CalendarDay,
        to: params.to as CalendarDay,
      };
    }
    return dateRange;
  }, [params.from, params.to, dateRange]);

  const [previewRange, setPreviewRange] = useState<DateRange>(initialPreviewRange);
  const activeRange = isReadOnlyPreview ? previewRange : dateRange;
  const displayAccount = useMemo(
    () =>
      params.accountId
        ? accounts.find((a) => a.id === params.accountId) ?? null
        : selectedAccount,
    [params.accountId, accounts, selectedAccount],
  );

  const [activeTab, setActiveTab] = useState<StatementTab>('Pending');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    if (!params.accountId && !selectedAccount) {
      router.replace('/reports/ledger');
    }
  }, [params.accountId, selectedAccount, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notice) {
        setNotice(null);
        return true;
      }
      if (dateModalOpen) {
        setDateModalOpen(false);
        return true;
      }
      if (accountModalOpen) {
        setAccountModalOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [notice, dateModalOpen, accountModalOpen]);

  const statement = useMemo(() => {
    if (!displayAccount) return null;
    return computeAccountStatement(displayAccount, vouchers, activeRange, activeTab);
  }, [displayAccount, vouchers, activeRange, activeTab]);

  if (!displayAccount || !statement) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.emptyFallback}>
          <Text style={styles.emptyFallbackText}>No account selected.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const openingDisplay = formatSignedBalance(statement.openingBalancePaise);
  const closingDisplay = formatSignedBalance(statement.closingBalancePaise);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Account Bar Pill */}
      <View style={styles.topBarWrapper}>
        <View style={styles.topAccountPill}>
          <Pressable
            onPress={() => {
              if (!isReadOnlyPreview) {
                setAccountModalOpen(true);
              }
            }}
            style={styles.topAccountNameBtn}
            accessibilityRole="button"
            accessibilityLabel="Selected account">
            <Text style={styles.topAccountName} numberOfLines={2}>
              {displayAccount.name}
            </Text>
          </Pressable>
          <View style={styles.topAccountIcons}>
            {!isReadOnlyPreview ? (
              <Pressable
                onPress={() => setAccountModalOpen(true)}
                style={styles.topIconHit}
                accessibilityRole="button"
                accessibilityLabel="Switch account">
                <PersonGlyph color={LedgerColors.inkPrimary} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setDateModalOpen(true)}
              style={styles.topIconHit}
              accessibilityRole="button"
              accessibilityLabel="Filter date range">
              <FunnelGlyph color={LedgerColors.inkPrimary} />
            </Pressable>
          </View>
        </View>
        <Text style={styles.rangeCaption}>
          {formatDisplayDate(activeRange.from)} to {formatDisplayDate(activeRange.to)}
          {isReadOnlyPreview ? ' • Read-only statement' : ''}
        </Text>
      </View>

      {/* Pending / Verified Tabs */}
      <View style={styles.tabContainer}>
        {(['Pending', 'Verified'] as StatementTab[]).map((tab) => {
          const isActive = activeTab === tab;
          const count = tab === 'Pending' ? statement.pendingCount : statement.verifiedCount;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={styles.tabSlot}>
              <View style={[styles.tabPill, isActive && styles.tabPillActive]}>
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                  {tab} ({count})
                </Text>
              </View>
              {isActive ? <View style={styles.tabUnderline} /> : null}
            </Pressable>
          );
        })}
      </View>

      {/* Dark Olive Charcoal Table Header */}
      <View style={styles.tableHeader}>
        <Text style={[styles.tableHeaderText, styles.colDoc]}>Doc #</Text>
        <Text style={[styles.tableHeaderText, styles.colAccount]}>Account</Text>
        <Text style={[styles.tableHeaderText, styles.colAmount]}>Amount</Text>
      </View>

      {/* Scrollable Statement Rows */}
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={statement.rows}
        keyExtractor={(item) => item.id}
        refreshControl={refreshControl}
        {...scrollProps}
        ListHeaderComponent={
          <View style={styles.openingCard}>
            <Text style={styles.openingLabel}>Opening Balance</Text>
            <View style={styles.amountBadgeGroup}>
              <Text style={styles.amountValue}>{openingDisplay.formatted}</Text>
              <SideBadge side={openingDisplay.side} />
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No {activeTab.toLowerCase()} entries found for {formatDisplayDate(dateRange.from)} to{' '}
              {formatDisplayDate(dateRange.to)}.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.entryCard}>
            <Text style={styles.entryDate}>{formatShortDate(item.date)}</Text>
            <View style={styles.entryMiddle}>
              <Text style={styles.entryParty} numberOfLines={2}>
                {item.counterpartyName}
              </Text>
              <Text style={styles.entryVoucher}>{item.voucherLabel}</Text>
            </View>
            <View style={styles.amountBadgeGroup}>
              <Text style={styles.amountValue}>{formatIndianAmount(item.amountPaise)}</Text>
              <SideBadge side={item.side} />
            </View>
          </View>
        )}
      />

      {/* Fixed Bottom Summary & Action Bar */}
      <View style={styles.bottomDock}>
        <View style={styles.summaryCard}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total ({statement.rows.length})</Text>
            <View style={styles.totalSideBlock}>
              <Text style={styles.totalDrValue}>
                {formatIndianAmount(statement.periodDrPaise)}
              </Text>
              <SideBadge side="Dr" />
            </View>
            <View style={styles.totalSideBlock}>
              <Text style={styles.totalCrValue}>
                {formatIndianAmount(statement.periodCrPaise)}
              </Text>
              <SideBadge side="Cr" />
            </View>
          </View>

          <View style={styles.closingRow}>
            <Text style={styles.closingLabel}>Closing Balance</Text>
            <View style={styles.amountBadgeGroup}>
              <Text style={styles.closingValue}>{closingDisplay.formatted}</Text>
              <SideBadge side={closingDisplay.side} />
            </View>
          </View>
        </View>

        <View style={styles.actionBar}>
          <Pressable
            onPress={refreshSampleData}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
            <FooterActionIcon kind="refresh" />
            <Text style={styles.actionLabel}>Refresh</Text>
          </Pressable>

          <Pressable
            onPress={async () => {
              if (!statement) return;
              try {
                const now = new Date();
                const ts = [
                  String(now.getHours()).padStart(2, '0'),
                  String(now.getMinutes()).padStart(2, '0'),
                  String(now.getSeconds()).padStart(2, '0'),
                ].join('_');
                const safeParty = statement.account.name
                  .trim()
                  .replace(/\s+/g, '_')
                  .replace(/[^A-Za-z0-9_-]/g, '');
                await sharePdfDocument({
                  html: buildStatementPrintHtml(statement),
                  filename: `LedgerReport_${safeParty || 'Account'}_${ts}.pdf`,
                  orientation: 'portrait',
                  pageSize: 'a5',
                  pdfSpec: buildStatementPdfSpec(statement),
                });
              } catch (err) {
                setNotice({
                  title: 'Share PDF',
                  message:
                    err instanceof Error
                      ? err.message
                      : 'Unable to share the A2 PDF on this device.',
                });
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Share"
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
            <FooterActionIcon kind="pdf" />
            <Text style={styles.actionLabel}>Share</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setNotice({
                title: 'Save Statement',
                message: 'Saving or verifying statement entries is unavailable in this preview.',
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Save"
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
            <FooterActionIcon kind="save" />
            <Text style={styles.actionLabel}>Save</Text>
          </Pressable>

          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
            <FooterActionIcon kind="close" />
            <Text style={styles.actionLabel}>Close</Text>
          </Pressable>
        </View>
      </View>

      <AccountPickerModal
        visible={accountModalOpen}
        accounts={accounts}
        onClose={() => setAccountModalOpen(false)}
        onSelect={(acc) => {
          setSelectedAccountId(acc.id);
          setAccountModalOpen(false);
        }}
        onNewLedgerPress={() => {
          setAccountModalOpen(false);
          router.push({ pathname: '/accounts', params: { selectForReport: '1' } });
        }}
      />

      <DateRangePickerModal
        visible={dateModalOpen}
        initialRange={activeRange}
        onCancel={() => setDateModalOpen(false)}
        onApply={(nextRange) => {
          if (isReadOnlyPreview) {
            setPreviewRange(nextRange);
          } else {
            setDateRange(nextRange);
          }
          setDateModalOpen(false);
        }}
      />

      <NoticeModal
        visible={notice !== null}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        onClose={() => setNotice(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  emptyFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyFallbackText: {
    fontSize: 15,
    color: LedgerColors.inkSecondary,
  },
  topBarWrapper: {
    paddingHorizontal: LedgerMetrics.reportMarginH + 4,
    paddingTop: 8,
    paddingBottom: 6,
  },
  topAccountPill: {
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.inkPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
  },
  topAccountNameBtn: {
    flex: 1,
    justifyContent: 'center',
  },
  topAccountName: {
    fontSize: 16,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
    textAlign: 'center',
  },
  topAccountIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topIconHit: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeCaption: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: LedgerColors.canvasSurface,
    marginHorizontal: LedgerMetrics.reportMarginH,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    marginBottom: 4,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    position: 'relative',
  },
  tabPill: {
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 20,
  },
  tabPillActive: {
    backgroundColor: LedgerColors.selection,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  tabTextActive: {
    color: LedgerColors.onSelection,
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: LedgerColors.selection,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.strongSurface,
    marginHorizontal: LedgerMetrics.reportMarginH,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 8,
  },
  tableHeaderText: {
    color: LedgerColors.onStrong,
    fontSize: LedgerMetrics.fontTableHeader,
    fontWeight: '500',
  },
  colDoc: {
    width: 72,
  },
  colAccount: {
    flex: 1,
  },
  colAmount: {
    textAlign: 'right',
    minWidth: 90,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: LedgerMetrics.reportMarginH,
    paddingBottom: 12,
    gap: 8,
  },
  openingCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  openingLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  entryCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  entryDate: {
    width: 58,
    fontSize: 15,
    color: LedgerColors.inkPrimary,
    fontWeight: '400',
  },
  entryMiddle: {
    flex: 1,
    paddingRight: 8,
  },
  entryParty: {
    fontSize: 15,
    color: LedgerColors.inkPrimary,
    fontWeight: '400',
  },
  entryVoucher: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  amountBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  amountValue: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  sideBadge: {
    width: LedgerMetrics.badgeSize,
    height: LedgerMetrics.badgeSize,
    borderRadius: LedgerMetrics.badgeSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideBadgeDr: {
    backgroundColor: LedgerColors.debitBadge,
  },
  sideBadgeCr: {
    backgroundColor: LedgerColors.creditBadge,
  },
  sideBadgeText: {
    color: LedgerColors.onStrong,
    fontSize: 10,
    fontWeight: '700',
  },
  sideBadgeCrText: {
    color: LedgerColors.inkPrimary,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  emptyText: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  bottomDock: {
    backgroundColor: LedgerColors.canvasPrimary,
    paddingTop: 4,
  },
  summaryCard: {
    backgroundColor: LedgerColors.totalHighlight,
    marginHorizontal: LedgerMetrics.reportMarginH,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 14,
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
  },
  totalSideBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  totalDrValue: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  totalCrValue: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  closingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  closingLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
  },
  closingValue: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  actionBtn: {
    width: 68,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  actionLabel: {
    fontSize: LedgerMetrics.fontFooterAction,
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
  },
});
