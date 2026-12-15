import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { filterJvVouchers, getJvMonthChips } from '../jvUchlak';
import { formatShortDate } from '../ledgerMath';
import { filterCashBankVouchers, getCashBankMonthChips } from '../receiptPayment';
import {
  filterTransactionVouchers,
  formatPaiseFixed2,
  getAvailableVoucherMonthChips,
} from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  CashBankVoucher,
  CashBankVoucherKind,
  JvVoucher,
  SalesPurchaseVoucher,
  TransactionVoucherKind,
  VoucherVerificationStatus,
} from '../types';

export type AnyListKind = TransactionVoucherKind | CashBankVoucherKind | 'JV';

interface TransactionListModalProps {
  visible: boolean;
  kind: AnyListKind;
  vouchers?: SalesPurchaseVoucher[];
  cashBankVouchers?: CashBankVoucher[];
  jvVouchers?: JvVoucher[];
  activeVoucherId: string | null;
  onClose: () => void;
  onSelect?: (voucher: SalesPurchaseVoucher) => void;
  onSelectCashBank?: (voucher: CashBankVoucher) => void;
  onSelectJv?: (voucher: JvVoucher) => void;
}

/**
 * M-05 Transaction List modal for S-07 SALES, S-08 PURCHASE, S-09 RECEIPT, S-10 PAYMENT, and S-11 JV.
 */
export function TransactionListModal({
  visible,
  kind,
  vouchers = [],
  cashBankVouchers = [],
  jvVouchers = [],
  activeVoucherId,
  onClose,
  onSelect,
  onSelectCashBank,
  onSelectJv,
}: TransactionListModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      {visible ? (
        <TransactionListContent
          kind={kind}
          vouchers={vouchers}
          cashBankVouchers={cashBankVouchers}
          jvVouchers={jvVouchers}
          activeVoucherId={activeVoucherId}
          onClose={onClose}
          onSelect={onSelect}
          onSelectCashBank={onSelectCashBank}
          onSelectJv={onSelectJv}
        />
      ) : null}
    </Modal>
  );
}

function TransactionListContent({
  kind,
  vouchers = [],
  cashBankVouchers = [],
  jvVouchers = [],
  activeVoucherId,
  onClose,
  onSelect,
  onSelectCashBank,
  onSelectJv,
}: Omit<TransactionListModalProps, 'visible'>) {
  const [monthChip, setMonthChip] = useState<string>('All');
  const [statusTab, setStatusTab] = useState<VoucherVerificationStatus>('Non Verified');

  const isCashBank = kind === 'Receipt' || kind === 'Payment';
  const isJv = kind === 'JV';

  const monthChips = useMemo(() => {
    if (isJv) {
      return getJvMonthChips(jvVouchers);
    }
    if (isCashBank) {
      return getCashBankMonthChips(cashBankVouchers.filter((v) => v.kind === kind));
    }
    return getAvailableVoucherMonthChips(vouchers.filter((v) => v.kind === kind));
  }, [isJv, isCashBank, jvVouchers, cashBankVouchers, vouchers, kind]);

  const filtered = useMemo(() => {
    if (isJv) {
      const res = filterJvVouchers(jvVouchers, { monthChip, status: statusTab });
      return {
        nonVerifiedCount: res.nonVerifiedCount,
        verifiedCount: res.verifiedCount,
        totalAmountPaise: res.totalAmountPaise,
        rows: res.rows.map((jv) => ({
          id: jv.id,
          docNumber: jv.docNumber,
          date: jv.date,
          accountTitle: jv.lines.map((l) => l.accountName).join(' / ') || 'Journal Entry',
          subtext: `${jv.lines.length} lines • Direct: ${jv.directTransfer ? 'YES' : 'NO'}`,
          totalAmountPaise: jv.totalDebitPaise,
          onPress: () => onSelectJv?.(jv),
        })),
      };
    }
    if (isCashBank) {
      const res = filterCashBankVouchers(cashBankVouchers, {
        kind: kind as CashBankVoucherKind,
        monthChip,
        status: statusTab,
      });
      return {
        nonVerifiedCount: res.nonVerifiedCount,
        verifiedCount: res.verifiedCount,
        totalAmountPaise: res.totalAmountPaise,
        rows: res.rows.map((cb) => ({
          id: cb.id,
          docNumber: cb.docNumber,
          date: cb.date,
          accountTitle: cb.bankCashAccountName,
          subtext: `${cb.lines.length} ${cb.lines.length === 1 ? 'entry' : 'entries'}`,
          totalAmountPaise: cb.totalAmountPaise,
          onPress: () => onSelectCashBank?.(cb),
        })),
      };
    }
    const res = filterTransactionVouchers(vouchers, {
      kind: kind as TransactionVoucherKind,
      monthChip,
      status: statusTab,
    });
    return {
      nonVerifiedCount: res.nonVerifiedCount,
      verifiedCount: res.verifiedCount,
      totalAmountPaise: res.totalAmountPaise,
      rows: res.rows.map((sp) => ({
        id: sp.id,
        docNumber: sp.docNumber,
        date: sp.date,
        accountTitle: sp.partyName,
        subtext: `${sp.lines.length} ${sp.lines.length === 1 ? 'item' : 'items'}${sp.clientDocNo ? ` • ${sp.clientDocNo}` : ''}`,
        totalAmountPaise: sp.totalAmountPaise,
        onPress: () => onSelect?.(sp),
      })),
    };
  }, [
    isJv,
    isCashBank,
    jvVouchers,
    cashBankVouchers,
    vouchers,
    kind,
    monthChip,
    statusTab,
    onSelectJv,
    onSelectCashBank,
    onSelect,
  ]);

  const prefix =
    kind === 'Sales'
      ? 'S'
      : kind === 'Purchase'
        ? 'P'
        : kind === 'Receipt'
          ? 'R'
          : kind === 'Payment'
            ? 'PAY'
            : 'JV';

  const modalTitle =
    kind === 'Sales'
      ? 'Sales Vouchers'
      : kind === 'Purchase'
        ? 'Purchase Vouchers'
        : kind === 'Receipt'
          ? 'Receipt Vouchers'
          : kind === 'Payment'
            ? 'Payment Vouchers'
            : 'JV Vouchers';

  return (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
        <Text style={styles.title}>{modalTitle}</Text>

        {/* Scrollable month chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.monthScroll}
          contentContainerStyle={styles.monthRow}>
          {monthChips.map((chip) => {
            const active = monthChip === chip;
            return (
              <Pressable
                key={chip}
                onPress={() => setMonthChip(chip)}
                accessibilityRole="button"
                style={[styles.monthChip, active && styles.monthChipActive]}>
                <Text
                  style={[
                    styles.monthChipText,
                    active && styles.monthChipTextActive,
                  ]}>
                  {chip}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Status Tabs: Non Verified (N) | Verified (N) */}
        <View style={styles.tabRow}>
          {(
            [
              { key: 'Non Verified', label: `Non Verified (${filtered.nonVerifiedCount})` },
              { key: 'Verified', label: `Verified (${filtered.verifiedCount})` },
            ] as const
          ).map((tab) => {
            const active = statusTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setStatusTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.tabPill, active && styles.tabPillActive]}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Dark Charcoal Table Header: Doc # | Account | Amount */}
        <View style={styles.tableHeader}>
          <Text style={[styles.headerCell, styles.colDoc]}>Doc #</Text>
          <Text style={[styles.headerCell, styles.colAccount]}>Account</Text>
          <Text style={[styles.headerCell, styles.colAmount]}>Amount</Text>
        </View>

        {/* Rows */}
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled">
          {filtered.rows.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No {statusTab.toLowerCase()} {kind.toLowerCase()} vouchers in {monthChip}.
              </Text>
            </View>
          ) : (
            filtered.rows.map((v) => {
              const isSelected = activeVoucherId === v.id;
              return (
                <Pressable
                  key={v.id}
                  onPress={v.onPress}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.rowCard,
                    isSelected && styles.rowCardSelected,
                    pressed && { opacity: 0.85 },
                  ]}>
                  <View style={styles.colDoc}>
                    <Text style={styles.docText}>
                      {prefix}-{v.docNumber}
                    </Text>
                    <Text style={styles.dateSubText}>{formatShortDate(v.date)}</Text>
                  </View>
                  <View style={styles.colAccount}>
                    <Text style={styles.accountName} numberOfLines={2}>
                      {v.accountTitle}
                    </Text>
                    <Text style={styles.itemCountSub}>{v.subtext}</Text>
                  </View>
                  <Text style={[styles.amountText, styles.colAmount]}>
                    {formatPaiseFixed2(v.totalAmountPaise)}
                  </Text>
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {/* Footer Summary: Total (N) + Back pill */}
        <View style={styles.footerRow}>
          <View style={styles.totalPill}>
            <Text style={styles.totalLabel}>Total ({filtered.rows.length})</Text>
            <Text style={styles.totalValue}>
              ₹ {formatPaiseFixed2(filtered.totalAmountPaise)}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backPill, pressed && { opacity: 0.85 }]}>
            <Text style={styles.backPillText}>Back</Text>
          </Pressable>
        </View>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: LedgerColors.modalScrim,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    height: '86%',
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    marginBottom: 8,
  },
  monthScroll: {
    maxHeight: 38,
    marginBottom: 8,
  },
  monthRow: {
    gap: 6,
    alignItems: 'center',
  },
  monthChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthChipActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  monthChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  monthChipTextActive: {
    color: LedgerColors.onAction,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  tabPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 18,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabPillActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  tabTextActive: {
    color: LedgerColors.onAction,
    fontWeight: '800',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.strongSurface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 6,
  },
  headerCell: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
  colDoc: {
    width: 64,
  },
  colAccount: {
    flex: 1,
    paddingHorizontal: 6,
  },
  colAmount: {
    width: 92,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: 6,
    paddingBottom: 10,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  rowCardSelected: {
    backgroundColor: LedgerColors.totalHighlight,
    borderColor: LedgerColors.inkPrimary,
  },
  docText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  dateSubText: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 1,
  },
  accountName: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  itemCountSub: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  amountText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  totalPill: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: LedgerColors.totalHighlight,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  totalValue: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  backPill: {
    minWidth: 82,
    minHeight: 46,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.strongSurface,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  backPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
});
