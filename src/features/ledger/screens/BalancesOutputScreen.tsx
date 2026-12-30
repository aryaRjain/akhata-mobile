import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLedgerState } from '../LedgerStateContext';
import { DateRangePickerModal } from '../components/DateRangePickerModal';
import { FooterActionIcon, FunnelGlyph } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { formatDisplayDate, formatIndianAmount, formatSignedBalance } from '../ledgerMath';
import { sharePdfDocument } from '../printPdf';
import {
  buildBalancesPdfSpec,
  buildBalancesPrintHtml,
  computeBalancesGroupSummary,
} from '../printTemplates';
import {
  type BalancesSignFilter,
  computeBalancesReport,
  filterBalancesRows,
  formatBalanceCardAmount,
  getAvailableBalancesLetters,
  summarizeBalancesRows,
} from '../reportsMath';
import { LedgerColors, LedgerMetrics } from '../theme';
import { useSafePullToRefresh } from '../useSafePullToRefresh';
import type { AccountFilterChip } from '../types';

const GROUP_CHIPS: AccountFilterChip[] = ['All', 'Debtors', 'Creditors', 'Bank/Cash'];
const SIGN_FILTERS: BalancesSignFilter[] = ['All', '< 0', '> 0', '= 0'];

export function BalancesOutputScreen() {
  const router = useRouter();
  const {
    accounts,
    vouchers,
    balancesDateRange,
    setBalancesDateRange,
  } = useLedgerState();

  const [query, setQuery] = useState('');
  const [groupChip, setGroupChip] = useState<AccountFilterChip>('All');
  const [signFilter, setSignFilter] = useState<BalancesSignFilter>('All');
  const [letterFilter, setLetterFilter] = useState<string | null>(null);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  const listScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { refreshControl, scrollProps } = useSafePullToRefresh();
  const scrollYRef = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (scrollYRef.current > 0) {
        const y = scrollYRef.current;
        const timer = setTimeout(() => {
          listScrollRef.current?.scrollTo({ y, animated: false });
        }, 0);
        return () => clearTimeout(timer);
      }
      return undefined;
    }, []),
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notice) {
        setNotice(null);
        return true;
      }
      if (summaryModalOpen) {
        setSummaryModalOpen(false);
        return true;
      }
      if (dateModalOpen) {
        setDateModalOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [notice, summaryModalOpen, dateModalOpen]);

  const allBalanceRows = useMemo(
    () => computeBalancesReport(accounts, vouchers, balancesDateRange, 'All'),
    [accounts, vouchers, balancesDateRange],
  );

  const availableLetters = useMemo(() => {
    const preLetter = filterBalancesRows(allBalanceRows, {
      query,
      groupChip,
      signFilter,
      letterFilter: null,
    });
    return getAvailableBalancesLetters(preLetter);
  }, [allBalanceRows, query, groupChip, signFilter]);

  const visibleRows = useMemo(
    () =>
      filterBalancesRows(allBalanceRows, {
        query,
        groupChip,
        signFilter,
        letterFilter,
      }),
    [allBalanceRows, query, groupChip, signFilter, letterFilter],
  );

  const summary = useMemo(() => summarizeBalancesRows(visibleRows), [visibleRows]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Bar: Balances Pill + Date Funnel */}
      <View style={styles.topSection}>
        <View style={styles.topRow}>
          <View style={styles.titlePill}>
            <Text style={styles.titlePillText}>Balances</Text>
          </View>
          <Pressable
            onPress={() => setDateModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Filter balances date range"
            style={({ pressed }) => [styles.funnelBtn, pressed && { opacity: 0.8 }]}>
            <FunnelGlyph />
          </Pressable>
        </View>
        <Text style={styles.rangeCaption}>
          {formatDisplayDate(balancesDateRange.from)} to {formatDisplayDate(balancesDateRange.to)}
        </Text>

        {/* Search Box */}
        <View style={styles.searchBar}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search account"
            placeholderTextColor={LedgerColors.inkSecondary}
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityLabel="Clear search"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Group Filter Chips */}
        <View style={styles.chipWrap}>
          {GROUP_CHIPS.map((chip) => {
            const active = groupChip === chip;
            return (
              <Pressable
                key={chip}
                onPress={() => {
                  setGroupChip(chip);
                  setLetterFilter(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Sign Segmented Control: All | < 0 | > 0 | = 0 */}
        <View style={styles.signRow}>
          {SIGN_FILTERS.map((sf) => {
            const active = signFilter === sf;
            return (
              <Pressable
                key={sf}
                onPress={() => {
                  setSignFilter(sf);
                  setLetterFilter(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.signPill, active && styles.signPillActive]}>
                <Text style={[styles.signText, active && styles.signTextActive]}>
                  {sf}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Main Content: Table + A-Z Rail */}
      <View style={styles.bodyRow}>
        <View style={styles.listCol}>
          <View style={styles.tableHeader}>
            <Text style={[styles.thText, styles.colAccount]}>Account</Text>
            <Text style={[styles.thText, styles.colBalance]}>Balance</Text>
          </View>

          <ScrollView
            ref={listScrollRef}
            refreshControl={refreshControl}
            onScrollBeginDrag={scrollProps.onScrollBeginDrag}
            onScrollEndDrag={scrollProps.onScrollEndDrag}
            onMomentumScrollEnd={scrollProps.onMomentumScrollEnd}
            onScroll={(e) => {
              scrollYRef.current = e.nativeEvent.contentOffset.y;
              scrollProps.onScroll(e);
            }}
            scrollEventThrottle={16}
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled">
            {visibleRows.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No accounts match the active filters.</Text>
              </View>
            ) : (
              visibleRows.map((row) => {
                const display = formatBalanceCardAmount(row.closingBalancePaise);
                return (
                  <View key={row.account.id} style={styles.accountCard}>
                    <View style={styles.cardLeft}>
                      <Text style={styles.accountName} numberOfLines={2}>
                        {row.account.name}
                      </Text>
                      <Text style={styles.groupSub} numberOfLines={1}>
                        {row.account.group}
                      </Text>
                    </View>

                    <View style={styles.cardRight}>
                      <View style={styles.amountRow}>
                        <Text style={styles.balanceText}>{display.text}</Text>
                        {display.side ? (
                          <View
                            style={[
                              styles.sideBadge,
                              display.side === 'Dr' ? styles.sideBadgeDr : styles.sideBadgeCr,
                            ]}>
                            <Text
                              style={[
                                styles.sideBadgeText,
                                display.side === 'Cr' && styles.sideBadgeCrText,
                              ]}>
                              {display.side}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/reports/statement',
                            params: {
                              accountId: row.account.id,
                              from: balancesDateRange.from,
                              to: balancesDateRange.to,
                              previewOnly: '1',
                            },
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Ledger for ${row.account.name}`}
                        style={({ pressed }) => [
                          styles.ledgerPill,
                          pressed && { opacity: 0.85 },
                        ]}>
                        <Text style={styles.ledgerPillText}>Ledger</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>

        {/* A-Z Scrubber */}
        <View style={styles.rightRail}>
          <Pressable
            onPress={() => setLetterFilter(null)}
            accessibilityRole="button"
            accessibilityLabel="All letters"
            style={[styles.railAllBtn, letterFilter === null && styles.railBtnActive]}>
            <Text
              style={[
                styles.railAllText,
                letterFilter === null && styles.railTextActive,
              ]}>
              *
            </Text>
          </Pressable>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.railLetters}>
            {availableLetters.map((letter) => {
              const active = letterFilter === letter;
              return (
                <Pressable
                  key={letter}
                  onPress={() =>
                    setLetterFilter((prev) => (prev === letter ? null : letter))
                  }
                  style={[styles.letterBtn, active && styles.railBtnActive]}>
                  <Text
                    style={[
                      styles.letterText,
                      active && styles.railTextActive,
                    ]}>
                    {letter}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Docked Footer: Total (N), Dr, (Cr) + PDF | Summary | Close */}
      <View style={styles.footer}>
        <View style={styles.summaryBar}>
          <Text style={styles.totalCount}>Total ({summary.count})</Text>
          <View style={styles.totalFigures}>
            <View style={styles.totalSideItem}>
              <Text style={styles.totalDrText}>
                ₹ {formatIndianAmount(summary.totalDrPaise)}
              </Text>
              <View style={[styles.sideBadge, styles.sideBadgeDr]}>
                <Text style={styles.sideBadgeText}>Dr</Text>
              </View>
            </View>
            <View style={styles.totalSideItem}>
              <Text style={styles.totalCrText}>
                ({formatIndianAmount(summary.totalCrPaise)})
              </Text>
              <View style={[styles.sideBadge, styles.sideBadgeCr]}>
                <Text style={[styles.sideBadgeText, styles.sideBadgeCrText]}>Cr</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.actionBar}>
          <Pressable
            onPress={async () => {
              const reportInput = {
                rows: visibleRows,
                summary,
                range: balancesDateRange,
                groupChip,
                signFilter,
                query,
                orientation: 'landscape' as const,
              };
              try {
                await sharePdfDocument({
                  html: buildBalancesPrintHtml(reportInput),
                  filename: 'Balances-Report.pdf',
                  orientation: 'landscape',
                  pdfSpec: buildBalancesPdfSpec(reportInput),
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
            onPress={() => setSummaryModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Summary"
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
            <FooterActionIcon kind="list" />
            <Text style={styles.actionLabel}>Summary</Text>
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

      <DateRangePickerModal
        visible={dateModalOpen}
        initialRange={balancesDateRange}
        onCancel={() => setDateModalOpen(false)}
        onApply={(nextRange) => {
          setBalancesDateRange(nextRange);
          setDateModalOpen(false);
        }}
      />

      <Modal
        visible={summaryModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSummaryModalOpen(false)}>
        <View style={styles.summaryBackdrop}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Balances Summary</Text>
            <Text style={styles.summarySubtitle}>
              {formatDisplayDate(balancesDateRange.from)} to{' '}
              {formatDisplayDate(balancesDateRange.to)} • {summary.count} account(s)
            </Text>

            <ScrollView style={styles.summaryScroll}>
              {computeBalancesGroupSummary(visibleRows).map((g) => {
                const net = formatSignedBalance(g.netPaise);
                return (
                  <View key={g.group} style={styles.summaryGroupRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.summaryGroupName}>
                        {g.group} ({g.count})
                      </Text>
                      <Text style={styles.summaryGroupSub}>
                        Dr ₹ {formatIndianAmount(g.totalDrPaise)} | Cr ₹{' '}
                        {formatIndianAmount(g.totalCrPaise)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.summaryNetText,
                        net.side === 'Dr' ? styles.summaryDr : styles.summaryCr,
                      ]}>
                      ₹ {net.formatted} {net.side}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.summaryGrandBox}>
              <Text style={styles.summaryGrandLine}>
                Total Dr: ₹ {formatIndianAmount(summary.totalDrPaise)}
              </Text>
              <Text style={styles.summaryGrandLine}>
                Total Cr: ₹ {formatIndianAmount(summary.totalCrPaise)}
              </Text>
              {(() => {
                const netAll = formatSignedBalance(
                  summary.totalDrPaise - summary.totalCrPaise,
                );
                return (
                  <Text style={styles.summaryGrandNet}>
                    Net Position: ₹ {netAll.formatted} {netAll.side}
                  </Text>
                );
              })()}
            </View>

            <View style={styles.summaryActions}>
              <Pressable
                onPress={async () => {
                  const reportInput = {
                    rows: visibleRows,
                    summary,
                    range: balancesDateRange,
                    groupChip,
                    signFilter,
                    query,
                    orientation: 'landscape' as const,
                  };
                  try {
                    await sharePdfDocument({
                      html: buildBalancesPrintHtml(reportInput),
                      filename: 'Balances-Summary.pdf',
                      orientation: 'landscape',
                      pdfSpec: buildBalancesPdfSpec(reportInput),
                    });
                  } catch (err) {
                    setSummaryModalOpen(false);
                    setNotice({
                      title: 'Share PDF',
                      message:
                        err instanceof Error
                          ? err.message
                          : 'Unable to share the A2 PDF on this device.',
                    });
                  }
                }}
                style={styles.summaryPdfBtn}>
                <Text style={styles.summaryPdfBtnText}>Share</Text>
              </Pressable>
              <Pressable
                onPress={() => setSummaryModalOpen(false)}
                style={styles.summaryCloseBtn}>
                <Text style={styles.summaryCloseBtnText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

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
  topSection: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titlePill: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: LedgerColors.inkPrimary,
    backgroundColor: LedgerColors.inputFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titlePillText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  funnelBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rangeCaption: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  searchBar: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 12,
    paddingRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
  },
  clearBtn: {
    width: 34,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 15,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: LedgerColors.selection,
    borderColor: LedgerColors.selection,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  chipTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
  signRow: {
    flexDirection: 'row',
    gap: 6,
  },
  signPill: {
    flex: 1,
    height: 32,
    borderRadius: 16,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signPillActive: {
    backgroundColor: LedgerColors.strongSurface,
    borderColor: LedgerColors.strongSurface,
  },
  signText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  signTextActive: {
    color: LedgerColors.onStrong,
  },
  bodyRow: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 10,
    gap: 4,
  },
  listCol: {
    flex: 1,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.strongSurface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 6,
  },
  thText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
  colAccount: {
    flex: 1,
  },
  colBalance: {
    width: 110,
    textAlign: 'right',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: 8,
    paddingBottom: 14,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardLeft: {
    flex: 1,
  },
  accountName: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  groupSub: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  balanceText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  sideBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sideBadgeDr: {
    backgroundColor: LedgerColors.totalHighlight,
  },
  sideBadgeCr: {
    backgroundColor: LedgerColors.error,
  },
  sideBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  sideBadgeCrText: {
    color: '#FFFFFF',
  },
  ledgerPill: {
    minHeight: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ledgerPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  rightRail: {
    width: 28,
    alignItems: 'center',
    paddingTop: 2,
  },
  railAllBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  railAllText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  railLetters: {
    alignItems: 'center',
    gap: 3,
    paddingBottom: 8,
  },
  letterBtn: {
    width: 24,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  railBtnActive: {
    backgroundColor: LedgerColors.selection,
  },
  letterText: {
    fontSize: 11,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  railTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
  footer: {
    backgroundColor: LedgerColors.canvasSurface,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.dividerHairline,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 8,
  },
  summaryBar: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: LedgerColors.totalHighlight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  totalCount: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  totalFigures: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  totalSideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  totalDrText: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  totalCrText: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.error,
    fontVariant: ['tabular-nums'],
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 2,
  },
  actionBtn: {
    minWidth: 74,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  summaryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  summaryCard: {
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 16,
    maxHeight: '82%',
    gap: 10,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  summarySubtitle: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  summaryScroll: {
    maxHeight: 280,
  },
  summaryGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.cardBorder,
    gap: 8,
  },
  summaryGroupName: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  summaryGroupSub: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  summaryNetText: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  summaryDr: {
    color: '#2E6B2E',
  },
  summaryCr: {
    color: LedgerColors.error,
  },
  summaryGrandBox: {
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    padding: 10,
    gap: 3,
  },
  summaryGrandLine: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  summaryGrandNet: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    marginTop: 2,
  },
  summaryActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  summaryPdfBtn: {
    backgroundColor: LedgerColors.action,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  summaryPdfBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.onAction,
  },
  summaryCloseBtn: {
    backgroundColor: LedgerColors.inputFill,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  summaryCloseBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
});
