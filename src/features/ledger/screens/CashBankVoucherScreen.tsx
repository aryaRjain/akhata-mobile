import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardBottomInset } from '../hooks/useKeyboardBottomInset';
import { useLedgerState } from '../LedgerStateContext';
import { AccountPickerModal } from '../components/AccountPickerModal';
import {
  CashBankLineItemModal,
  type CashBankLineDraft,
} from '../components/CashBankLineItemModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { FormBottomBar } from '../components/FormBottomBar';
import { BackArrowIcon, CalendarGlyph, ChevronDownIcon } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { SingleDatePickerModal } from '../components/SingleDatePickerModal';
import { TransactionListModal } from '../components/TransactionListModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { getDefaultDateForFinancialYear } from '../financialYears';
import { formatDisplayDate } from '../ledgerMath';
import { resolveListPickAction } from '../masterData';
import { summarizeCashBankLines } from '../receiptPayment';
import { formatPaiseFixed2, formatScaledInt } from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  AccountRecord,
  CalendarDay,
  CashBankLineItem,
  CashBankVoucher,
  CashBankVoucherKind,
  VoucherVerificationStatus,
} from '../types';

interface CashBankDraftState {
  editingId: string | null;
  docNumber: number | null;
  status: VoucherVerificationStatus;
  date: CalendarDay;
  bankCashAccount: AccountRecord | null;
  lines: CashBankLineItem[];
  narration: string;
}

function emptyCashBankDraft(today: CalendarDay): CashBankDraftState {
  return {
    editingId: null,
    docNumber: null,
    status: 'Non Verified',
    date: today,
    bankCashAccount: null,
    lines: [],
    narration: '',
  };
}

function recordToCashBankDraft(
  voucher: CashBankVoucher,
  accounts: AccountRecord[],
): CashBankDraftState {
  const matchedBank =
    accounts.find((a) => a.id === voucher.bankCashAccountId) ??
    ({
      id: voucher.bankCashAccountId,
      name: voucher.bankCashAccountName,
      nickName: '',
      syntheticNumber: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Bank & Cash A/c.',
      isFavorite: false,
      openingBalancePaise: 0,
    } satisfies AccountRecord);

  return {
    editingId: voucher.id,
    docNumber: voucher.docNumber,
    status: voucher.status,
    date: voucher.date,
    bankCashAccount: matchedBank,
    lines: voucher.lines.map((l) => ({ ...l })),
    narration: voucher.narration,
  };
}

function cashBankLinesEqual(a: CashBankLineItem[], b: CashBankLineItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => {
    const other = b[idx];
    return (
      item.id === other.id &&
      item.accountId === other.accountId &&
      item.amountPaise === other.amountPaise
    );
  });
}

function cashBankDraftsEqual(a: CashBankDraftState, b: CashBankDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.docNumber === b.docNumber &&
    a.status === b.status &&
    a.date === b.date &&
    (a.bankCashAccount?.id ?? null) === (b.bankCashAccount?.id ?? null) &&
    a.narration === b.narration &&
    cashBankLinesEqual(a.lines, b.lines)
  );
}

function emptyCashBankLineDraft(): CashBankLineDraft {
  return {
    editingLineId: null,
    account: null,
    amountText: '.00',
  };
}

function lineItemToCashBankDraft(
  line: CashBankLineItem,
  accounts: AccountRecord[],
): CashBankLineDraft {
  const matched =
    accounts.find((a) => a.id === line.accountId) ??
    ({
      id: line.accountId,
      name: line.accountName,
      nickName: '',
      syntheticNumber: '',
      phoneNumbers: [],
      gstNumber: '',
      group: 'Sundry Debtors',
      isFavorite: false,
      openingBalancePaise: 0,
    } satisfies AccountRecord);

  return {
    editingLineId: line.id,
    account: matched,
    amountText: formatScaledInt(line.amountPaise, 2, 2),
  };
}

interface CashBankVoucherScreenProps {
  kind: CashBankVoucherKind;
}

export function CashBankVoucherScreen({ kind }: CashBankVoucherScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const returnTarget = kind === 'Receipt' ? 'receipts' : 'payments';

  const {
    activeFinancialYear,
    accounts,
    vouchers,
    cashBankVouchers,
    pendingAccountReturn,
    setPendingAccountReturn,
    saveCashBank,
    deleteCashBank,
  } = useLedgerState();

  const initialToday = useMemo(
    () => getDefaultDateForFinancialYear(activeFinancialYear),
    [activeFinancialYear],
  );
  const [draft, setDraft] = useState<CashBankDraftState>(() =>
    emptyCashBankDraft(initialToday),
  );
  const [baseline, setBaseline] = useState<CashBankDraftState>(() =>
    emptyCashBankDraft(initialToday),
  );

  const [listModalOpen, setListModalOpen] = useState(false);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineDraft, setLineDraft] = useState<CashBankLineDraft>(emptyCashBankLineDraft);
  const [lineAccountPickerOpen, setLineAccountPickerOpen] = useState(false);
  const resumeLineModalRef = useRef(false);

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    cancelLabel: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const isDirty = useMemo(
    () => !cashBankDraftsEqual(draft, baseline),
    [draft, baseline],
  );
  const summary = useMemo(() => summarizeCashBankLines(draft.lines), [draft.lines]);

  // Restore draft / M-07 editor cleanly after returning from New Ledger + or read-only Statement
  useFocusEffect(
    useCallback(() => {
      if (pendingAccountReturn && pendingAccountReturn.target === returnTarget) {
        const chosen = pendingAccountReturn.account;
        const slot = pendingAccountReturn.slot ?? 'header';
        setPendingAccountReturn(null);
        setStatusBanner(null);
        if (slot === 'header' && chosen.group === 'Bank & Cash A/c.') {
          setDraft((prev) => ({ ...prev, bankCashAccount: chosen }));
        } else {
          resumeLineModalRef.current = false;
          setLineDraft((prev) => ({ ...prev, account: chosen }));
          setLineModalOpen(true);
        }
        return;
      }
      if (resumeLineModalRef.current) {
        resumeLineModalRef.current = false;
        setLineModalOpen(true);
      }
    }, [pendingAccountReturn, returnTarget, setPendingAccountReturn]),
  );

  const hasOpenModal = Boolean(
    notice ||
    confirmState ||
    lineAccountPickerOpen ||
    lineModalOpen ||
    bankPickerOpen ||
    dateModalOpen ||
    listModalOpen,
  );

  const navigationGuard = useUnsavedNavigationGuard({
    isDirty,
    hasOpenModal,
    fallbackHref: '/',
    onDismissTopModal: () => {
      if (notice) {
        setNotice(null);
        return;
      }
      if (confirmState) {
        setConfirmState(null);
        return;
      }
      if (lineAccountPickerOpen) {
        setLineAccountPickerOpen(false);
        return;
      }
      if (lineModalOpen) {
        setLineModalOpen(false);
        return;
      }
      if (bankPickerOpen) {
        setBankPickerOpen(false);
        return;
      }
      if (dateModalOpen) {
        setDateModalOpen(false);
        return;
      }
      if (listModalOpen) {
        setListModalOpen(false);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Changes',
        message: `Discard unsaved changes to this ${kind.toLowerCase()} voucher?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Discard',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          navigationGuard.confirmDiscardAndExit();
        },
      });
    },
  });

  const applyNewDraft = useCallback(() => {
    const clean = emptyCashBankDraft(getDefaultDateForFinancialYear(activeFinancialYear));
    setDraft(clean);
    setBaseline(clean);
    setStatusBanner(null);
  }, [activeFinancialYear]);

  const applyLoadedVoucher = useCallback(
    (voucher: CashBankVoucher) => {
      const loaded = recordToCashBankDraft(voucher, accounts);
      setDraft(loaded);
      setBaseline(loaded);
      setStatusBanner(null);
    },
    [accounts],
  );

  const handleNewPress = () => {
    if (isDirty) {
      setConfirmState({
        title: `New ${kind}?`,
        message: 'Discard your unsaved changes and start a blank voucher?',
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Discard',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          applyNewDraft();
        },
      });
      return;
    }
    applyNewDraft();
  };

  const handleSelectVoucherFromList = (picked: CashBankVoucher) => {
    setListModalOpen(false);
    const action = resolveListPickAction(draft.editingId, picked.id, isDirty);
    if (action === 'keep-current-draft') {
      return;
    }
    if (action === 'confirm-discard') {
      setConfirmState({
        title: 'Discard Unsaved Changes?',
        message: `Load ${picked.kind.toUpperCase()} / ${picked.docNumber} and discard current unsaved edits?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Load Voucher',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          applyLoadedVoucher(picked);
        },
      });
      return;
    }
    applyLoadedVoucher(picked);
  };

  const handleDeletePress = () => {
    if (!draft.editingId) {
      setNotice({
        title: `Delete ${kind}`,
        message: 'Open a saved voucher from List before deleting.',
      });
      return;
    }
    const targetId = draft.editingId;
    const badgeLabel = `${kind.toUpperCase()} / ${draft.docNumber ?? ''}`;
    setConfirmState({
      title: `Delete ${kind}?`,
      message: `Remove ${badgeLabel} from this session preview?`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteCashBank(targetId, kind);
        if (!res.ok) {
          setNotice({ title: `Delete ${kind}`, message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted ${badgeLabel}`);
      },
    });
  };

  const handleSavePress = async () => {
    const res = await saveCashBank({
      id: draft.editingId,
      kind,
      date: draft.date,
      bankCashAccount: draft.bankCashAccount,
      lines: draft.lines,
      narration: draft.narration,
    });
    if (!res.ok) {
      setNotice({ title: `Cannot Save ${kind}`, message: res.error });
      return;
    }
    const savedDraft = recordToCashBankDraft(res.voucher, accounts);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    setStatusBanner(
      `Saved ${kind.toUpperCase()} / ${res.voucher.docNumber} (${res.voucher.status})`,
    );
  };

  const handleOpenAddLine = () => {
    setLineDraft(emptyCashBankLineDraft());
    setLineModalOpen(true);
  };

  const handleOpenEditLine = (line: CashBankLineItem) => {
    setLineDraft(lineItemToCashBankDraft(line, accounts));
    setLineModalOpen(true);
  };

  const handleCommitLine = (committed: CashBankLineItem) => {
    setStatusBanner(null);
    setDraft((prev) => {
      const exists = prev.lines.some((l) => l.id === committed.id);
      const nextLines = exists
        ? prev.lines.map((l) => (l.id === committed.id ? committed : l))
        : [...prev.lines, committed];
      return { ...prev, lines: nextLines };
    });
    setLineModalOpen(false);
  };

  const handleRequestRemoveLine = () => {
    const targetId = lineDraft.editingLineId;
    if (!targetId) return;
    const accName = lineDraft.account?.name ?? 'this line';
    setConfirmState({
      title: 'Remove Line Item?',
      message: `Remove "${accName}" from this ${kind.toLowerCase()} voucher?`,
      cancelLabel: 'Keep Line',
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        setLineModalOpen(false);
        setStatusBanner(null);
        setDraft((prev) => ({
          ...prev,
          lines: prev.lines.filter((l) => l.id !== targetId),
        }));
      },
    });
  };

  const headerTitle = kind === 'Receipt' ? 'RECEIPT' : 'PAYMENT';
  const badgeText = `${headerTitle} / ${draft.docNumber ?? 'New'}`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Top Bar */}
      <View style={styles.topRow}>
        <Pressable
          onPress={navigationGuard.triggerBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.85 }]}>
          <BackArrowIcon size={24} color={LedgerColors.onAction} />
        </Pressable>
        <View style={styles.titleBlock}>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
          <View style={styles.badgeRow}>
            <View style={styles.docBadge}>
              <Text style={styles.docBadgeText}>{badgeText}</Text>
            </View>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>{draft.status}</Text>
            </View>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flexBody}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          showsVerticalScrollIndicator={false}>
          {statusBanner ? (
            <View style={styles.statusBanner}>
              <Text style={styles.statusBannerText}>{statusBanner}</Text>
            </View>
          ) : null}

          {/* Header Card: Voucher Date + Select Bank / Cash */}
          <View style={styles.headerCard}>
            <View style={styles.headerCardRow}>
              <Pressable
                onPress={() => setDateModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Voucher Date"
                style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.85 }]}>
                <CalendarGlyph />
                <Text style={styles.dateText}>{formatDisplayDate(draft.date)}</Text>
              </Pressable>

              <View style={styles.bankBtnWrap}>
                <Pressable
                  onPress={() => setBankPickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Select Bank / Cash"
                  style={({ pressed }) => [styles.bankBtn, pressed && { opacity: 0.85 }]}>
                  <Text
                    style={
                      draft.bankCashAccount ? styles.bankValue : styles.bankPlaceholder
                    }
                    numberOfLines={1}>
                    {draft.bankCashAccount
                      ? draft.bankCashAccount.name
                      : 'Select Bank / Cash'}
                  </Text>
                  <ChevronDownIcon />
                </Pressable>
                {draft.bankCashAccount ? (
                  <Pressable
                    onPress={() => {
                      setStatusBanner(null);
                      setDraft((prev) => ({ ...prev, bankCashAccount: null }));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear Bank / Cash"
                    style={styles.clearInlineBtn}>
                    <Text style={styles.clearInlineText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          {/* Account | Amount Table (hidden when empty) */}
          {draft.lines.length > 0 ? (
            <View style={styles.tableFrame}>
              <View style={styles.tableHeader}>
                <Text style={[styles.thText, styles.colAccount]}>Account</Text>
                <Text style={[styles.thText, styles.colAmount]}>Amount</Text>
              </View>

              {draft.lines.map((line, idx) => (
                <Pressable
                  key={line.id}
                  onPress={() => handleOpenEditLine(line)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${line.accountName}`}
                  style={({ pressed }) => [
                    styles.lineRow,
                    idx < draft.lines.length - 1 && styles.lineRowDivider,
                    pressed && styles.lineRowPressed,
                  ]}>
                  <Text style={[styles.accountCellText, styles.colAccount]} numberOfLines={2}>
                    {line.accountName}
                  </Text>
                  <Text style={[styles.amountCellText, styles.colAmount]}>
                    ₹ {formatPaiseFixed2(line.amountPaise)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Narration */}
          <Text style={styles.narrationLabel}>Narration</Text>
          <TextInput
            value={draft.narration}
            onChangeText={(text) => {
              setStatusBanner(null);
              setDraft((prev) => ({ ...prev, narration: text }));
            }}
            onFocus={() => {
              setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 120);
            }}
            placeholder="Narration"
            placeholderTextColor={LedgerColors.inkSecondary}
            multiline
            style={styles.narrationInput}
          />
        </ScrollView>

        {/* Bottom Summary Bar + + FAB + List / New / Delete / Save */}
        <View style={[styles.footerContainer, { paddingBottom: isKeyboardVisible ? 6 : insets.bottom }]}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryBar}>
              <Text style={styles.summaryCount}>Total ({summary.count})</Text>
              <Text style={styles.summaryAmount}>
                ₹ {formatPaiseFixed2(summary.totalAmountPaise)}
              </Text>
            </View>

            <Pressable
              onPress={handleOpenAddLine}
              accessibilityRole="button"
              accessibilityLabel="Add account line"
              style={({ pressed }) => [styles.addFab, pressed && { opacity: 0.85 }]}>
              <Text style={styles.addFabPlus}>+</Text>
            </Pressable>
          </View>

          <FormBottomBar
            onList={() => setListModalOpen(true)}
            onNew={handleNewPress}
            onDelete={handleDeletePress}
            onSave={handleSavePress}
            canDelete={Boolean(draft.editingId)}
          />
        </View>
      </KeyboardAvoidingView>

      {/* Date Picker */}
      <SingleDatePickerModal
        visible={dateModalOpen}
        title={`${kind} Date`}
        initialDate={draft.date}
        onCancel={() => setDateModalOpen(false)}
        onApply={(pickedDay) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, date: pickedDay }));
          setDateModalOpen(false);
        }}
      />

      {/* Header Bank / Cash Picker (M-01 restricted to Bank & Cash A/c.) */}
      <AccountPickerModal
        visible={bankPickerOpen}
        accounts={accounts}
        bankCashOnly
        onClose={() => setBankPickerOpen(false)}
        onSelect={(acc) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, bankCashAccount: acc }));
          setBankPickerOpen(false);
        }}
        onNewLedgerPress={() => {
          setBankPickerOpen(false);
          router.push({
            pathname: '/accounts',
            params: {
              returnTarget,
              slot: 'header',
              defaultGroup: 'Bank & Cash A/c.',
            },
          });
        }}
      />

      {/* M-07 Line Editor + Keypad */}
      <CashBankLineItemModal
        visible={lineModalOpen}
        draft={lineDraft}
        statementVouchers={vouchers}
        onChangeDraft={setLineDraft}
        onOpenAccountPicker={() => setLineAccountPickerOpen(true)}
        onOpenStatement={(acc) => {
          setLineModalOpen(false);
          resumeLineModalRef.current = true;
          router.push({
            pathname: '/reports/statement',
            params: { accountId: acc.id, previewOnly: '1' },
          });
        }}
        onCancel={() => setLineModalOpen(false)}
        onRequestRemove={handleRequestRemoveLine}
        onCommitLine={handleCommitLine}
      />

      {/* Line Account Picker (M-01 all groups) */}
      <AccountPickerModal
        visible={lineAccountPickerOpen}
        accounts={accounts}
        onClose={() => setLineAccountPickerOpen(false)}
        onSelect={(acc) => {
          setLineAccountPickerOpen(false);
          setLineDraft((prev) => ({ ...prev, account: acc }));
        }}
        onNewLedgerPress={() => {
          setLineAccountPickerOpen(false);
          setLineModalOpen(false);
          resumeLineModalRef.current = true;
          router.push({
            pathname: '/accounts',
            params: { returnTarget, slot: 'line' },
          });
        }}
      />

      {/* M-05 Saved List */}
      <TransactionListModal
        visible={listModalOpen}
        kind={kind}
        cashBankVouchers={cashBankVouchers}
        activeVoucherId={draft.editingId}
        onClose={() => setListModalOpen(false)}
        onSelectCashBank={handleSelectVoucherFromList}
      />

      <ConfirmModal
        visible={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        cancelLabel={confirmState?.cancelLabel}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        onCancel={() => {
          navigationGuard.cancelPendingNavigation();
          setConfirmState(null);
        }}
        onConfirm={() => confirmState?.onConfirm()}
      />

      <NoticeModal
        visible={notice !== null}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        onClose={() => setNotice(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 12,
  },
  backCircle: {
    width: LedgerMetrics.backButtonSize,
    height: LedgerMetrics.backButtonSize,
    borderRadius: LedgerMetrics.backButtonSize / 2,
    backgroundColor: LedgerColors.backButton,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    letterSpacing: 0.3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  docBadge: {
    backgroundColor: LedgerColors.action,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  docBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  statusChip: {
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  flexBody: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingBottom: 28,
  },
  statusBanner: {
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  statusBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  headerCard: {
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 10,
    marginBottom: 10,
  },
  headerCardRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dateBtn: {
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  bankBtnWrap: {
    flex: 1,
    minHeight: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
  },
  bankBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  bankValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  bankPlaceholder: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkSecondary,
  },
  clearInlineBtn: {
    width: 34,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearInlineText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  tableFrame: {
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    overflow: 'hidden',
    marginBottom: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.strongSurface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  thText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
  colAccount: {
    flex: 1,
    paddingRight: 8,
  },
  colAmount: {
    width: 112,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  emptyTableBox: {
    padding: 20,
    alignItems: 'center',
  },
  emptyTableText: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: LedgerColors.canvasSurface,
  },
  lineRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.dividerHairline,
  },
  lineRowPressed: {
    backgroundColor: LedgerColors.rowPressed,
  },
  accountCellText: {
    fontSize: 14,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  amountCellText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  narrationLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
    marginBottom: 4,
    marginLeft: 2,
  },
  narrationInput: {
    minHeight: LedgerMetrics.inputHeight,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: LedgerColors.inkPrimary,
    textAlignVertical: 'top',
  },
  footerContainer: {
    backgroundColor: LedgerColors.canvasSurface,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.dividerHairline,
    paddingTop: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  summaryBar: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: LedgerColors.totalHighlight,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryCount: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  summaryAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  addFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: LedgerColors.strongSurface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addFabPlus: {
    color: LedgerColors.onStrong,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 28,
  },
});
