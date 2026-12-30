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
import { ConfirmModal } from '../components/ConfirmModal';
import { FormBottomBar } from '../components/FormBottomBar';
import { JvLineItemModal, type JvLineDraft } from '../components/JvLineItemModal';
import { BackArrowIcon, CalendarGlyph } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { SingleDatePickerModal } from '../components/SingleDatePickerModal';
import { TransactionListModal } from '../components/TransactionListModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { summarizeJvLines } from '../jvUchlak';
import { getDefaultDateForFinancialYear } from '../financialYears';
import { formatDisplayDate } from '../ledgerMath';
import { resolveListPickAction } from '../masterData';
import { formatPaiseFixed2, formatScaledInt } from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  AccountRecord,
  CalendarDay,
  JvLineItem,
  JvVoucher,
  VoucherVerificationStatus,
} from '../types';

interface JvDraftState {
  editingId: string | null;
  docNumber: number | null;
  status: VoucherVerificationStatus;
  date: CalendarDay;
  directTransfer: boolean;
  lines: JvLineItem[];
  narration: string;
}

function emptyJvDraft(today: CalendarDay): JvDraftState {
  return {
    editingId: null,
    docNumber: null,
    status: 'Non Verified',
    date: today,
    directTransfer: false,
    lines: [],
    narration: '',
  };
}

function recordToJvDraft(voucher: JvVoucher): JvDraftState {
  return {
    editingId: voucher.id,
    docNumber: voucher.docNumber,
    status: voucher.status,
    date: voucher.date,
    directTransfer: voucher.directTransfer,
    lines: voucher.lines.map((l) => ({ ...l })),
    narration: voucher.narration,
  };
}

function jvLinesEqual(a: JvLineItem[], b: JvLineItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => {
    const other = b[idx];
    return (
      item.id === other.id &&
      item.accountId === other.accountId &&
      item.side === other.side &&
      item.amountPaise === other.amountPaise
    );
  });
}

function jvDraftsEqual(a: JvDraftState, b: JvDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.docNumber === b.docNumber &&
    a.status === b.status &&
    a.date === b.date &&
    a.directTransfer === b.directTransfer &&
    a.narration === b.narration &&
    jvLinesEqual(a.lines, b.lines)
  );
}

function emptyJvLineDraft(): JvLineDraft {
  return {
    editingLineId: null,
    account: null,
    debitText: '0.0',
    creditText: '0.0',
    initialFocusSide: 'Debit',
  };
}

function lineItemToJvDraft(line: JvLineItem, accounts: AccountRecord[]): JvLineDraft {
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

  const formattedAmt = formatScaledInt(line.amountPaise, 2, 1);
  return {
    editingLineId: line.id,
    account: matched,
    debitText: line.side === 'Debit' ? formattedAmt : '0.0',
    creditText: line.side === 'Credit' ? formattedAmt : '0.0',
    initialFocusSide: line.side,
  };
}

export function JvScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const {
    activeFinancialYear,
    accounts,
    vouchers,
    jvVouchers,
    pendingAccountReturn,
    setPendingAccountReturn,
    saveJv,
    deleteJv,
  } = useLedgerState();

  const initialToday = useMemo(
    () => getDefaultDateForFinancialYear(activeFinancialYear),
    [activeFinancialYear],
  );
  const [draft, setDraft] = useState<JvDraftState>(() => emptyJvDraft(initialToday));
  const [baseline, setBaseline] = useState<JvDraftState>(() => emptyJvDraft(initialToday));

  const [listModalOpen, setListModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineDraft, setLineDraft] = useState<JvLineDraft>(emptyJvLineDraft);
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

  const isDirty = useMemo(() => !jvDraftsEqual(draft, baseline), [draft, baseline]);
  const summary = useMemo(() => summarizeJvLines(draft.lines), [draft.lines]);

  // Restore M-08 and JV draft after returning from Statement or New Ledger +
  useFocusEffect(
    useCallback(() => {
      if (pendingAccountReturn && pendingAccountReturn.target === 'jv') {
        const chosen = pendingAccountReturn.account;
        setPendingAccountReturn(null);
        setStatusBanner(null);
        resumeLineModalRef.current = false;
        setLineDraft((prev) => ({ ...prev, account: chosen }));
        setLineModalOpen(true);
        return;
      }
      if (resumeLineModalRef.current) {
        resumeLineModalRef.current = false;
        setLineModalOpen(true);
      }
    }, [pendingAccountReturn, setPendingAccountReturn]),
  );

  const hasOpenModal = Boolean(
    notice ||
    confirmState ||
    lineAccountPickerOpen ||
    lineModalOpen ||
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
        message: 'Discard unsaved changes to this JV voucher?',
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
    const clean = emptyJvDraft(getDefaultDateForFinancialYear(activeFinancialYear));
    setDraft(clean);
    setBaseline(clean);
    setStatusBanner(null);
  }, [activeFinancialYear]);

  const applyLoadedVoucher = useCallback((voucher: JvVoucher) => {
    const loaded = recordToJvDraft(voucher);
    setDraft(loaded);
    setBaseline(loaded);
    setStatusBanner(null);
  }, []);

  const handleNewPress = () => {
    if (isDirty) {
      setConfirmState({
        title: 'New JV?',
        message: 'Discard your unsaved changes and start a blank JV voucher?',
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

  const handleSelectVoucherFromList = (picked: JvVoucher) => {
    setListModalOpen(false);
    const action = resolveListPickAction(draft.editingId, picked.id, isDirty);
    if (action === 'keep-current-draft') {
      return;
    }
    if (action === 'confirm-discard') {
      setConfirmState({
        title: 'Discard Unsaved Changes?',
        message: `Load JV / ${picked.docNumber} and discard current unsaved edits?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Load JV',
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
        title: 'Delete JV',
        message: 'Open a saved JV voucher from List before deleting.',
      });
      return;
    }
    const targetId = draft.editingId;
    const badgeLabel = `JV / ${draft.docNumber ?? ''}`;
    setConfirmState({
      title: 'Delete JV?',
      message: `Remove ${badgeLabel} from this session preview?`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteJv(targetId);
        if (!res.ok) {
          setNotice({ title: 'Delete JV', message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted ${badgeLabel}`);
      },
    });
  };

  const handleSavePress = async () => {
    const res = await saveJv({
      id: draft.editingId,
      date: draft.date,
      directTransfer: draft.directTransfer,
      lines: draft.lines,
      narration: draft.narration,
    });
    if (!res.ok) {
      setNotice({ title: 'Cannot Save JV', message: res.error });
      return;
    }
    const savedDraft = recordToJvDraft(res.voucher);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    setStatusBanner(`Saved JV / ${res.voucher.docNumber} (${res.voucher.status})`);
  };

  const handleCommitLine = (committed: JvLineItem) => {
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
      message: `Remove "${accName}" from this JV voucher?`,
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

  const badgeText = `JV / ${draft.docNumber ?? 'New'}`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <Pressable
          onPress={navigationGuard.triggerBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.85 }]}>
          <BackArrowIcon size={24} color={LedgerColors.onAction} />
        </Pressable>
        <View style={styles.titleBlock}>
          <Text style={styles.headerTitle}>JV</Text>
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

          {/* Header Card: Date + Direct Transfer YES / NO */}
          <View style={styles.headerCard}>
            <View style={styles.headerCardRow}>
              <Pressable
                onPress={() => setDateModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="JV Date"
                style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.85 }]}>
                <CalendarGlyph />
                <Text style={styles.dateText}>{formatDisplayDate(draft.date)}</Text>
              </Pressable>

              <View style={styles.directTransferWrap}>
                <Text style={styles.directTransferLabel}>Direct Transfer</Text>
                <View style={styles.directSwitchRow}>
                  <Pressable
                    onPress={() => {
                      setStatusBanner(null);
                      setDraft((prev) => ({ ...prev, directTransfer: true }));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Direct Transfer YES"
                    style={[
                      styles.dtChip,
                      draft.directTransfer && styles.dtYesActive,
                    ]}>
                    <Text
                      style={[
                        styles.dtChipText,
                        draft.directTransfer && styles.dtYesTextActive,
                      ]}>
                      YES
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setStatusBanner(null);
                      setDraft((prev) => ({ ...prev, directTransfer: false }));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Direct Transfer NO"
                    style={[
                      styles.dtChip,
                      !draft.directTransfer && styles.dtNoActive,
                    ]}>
                    <Text
                      style={[
                        styles.dtChipText,
                        !draft.directTransfer && styles.dtNoTextActive,
                      ]}>
                      NO
                    </Text>
                  </Pressable>
                </View>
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
                  onPress={() => {
                    setLineDraft(lineItemToJvDraft(line, accounts));
                    setLineModalOpen(true);
                  }}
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
                  <View style={[styles.amountCellWrap, styles.colAmount]}>
                    <Text style={styles.amountCellText}>
                      ₹ {formatPaiseFixed2(line.amountPaise)}
                    </Text>
                    <View
                      style={[
                        styles.sideBadge,
                        line.side === 'Debit' ? styles.sideBadgeDr : styles.sideBadgeCr,
                      ]}>
                      <Text
                        style={[
                          styles.sideBadgeText,
                          line.side === 'Credit' && styles.sideBadgeCrText,
                        ]}>
                        {line.side === 'Debit' ? 'Dr' : 'Cr'}
                      </Text>
                    </View>
                  </View>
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

        {/* Bottom Summary Strip + + FAB + List / New / Delete / Save */}
        <View style={[styles.footerContainer, { paddingBottom: isKeyboardVisible ? 6 : insets.bottom }]}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryBar}>
              <Text style={styles.summaryCount}>Total ({summary.count})</Text>
              <View style={styles.summaryTotals}>
                <Text style={styles.summaryValue}>
                  Dr {formatPaiseFixed2(summary.totalDebitPaise)}
                </Text>
                <Text style={styles.summaryValue}>
                  Cr {formatPaiseFixed2(summary.totalCreditPaise)}
                </Text>
                {summary.differencePaise > 0 ? (
                  <Text style={styles.diffText}>
                    Diff: ₹ {formatPaiseFixed2(summary.differencePaise)}
                  </Text>
                ) : null}
              </View>
            </View>

            <Pressable
              onPress={() => {
                setLineDraft(emptyJvLineDraft());
                setLineModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Add JV line"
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

      <SingleDatePickerModal
        visible={dateModalOpen}
        title="JV Date"
        initialDate={draft.date}
        onCancel={() => setDateModalOpen(false)}
        onApply={(pickedDay) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, date: pickedDay }));
          setDateModalOpen(false);
        }}
      />

      <JvLineItemModal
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
            params: { returnTarget: 'jv', slot: 'line' },
          });
        }}
      />

      <TransactionListModal
        visible={listModalOpen}
        kind="JV"
        jvVouchers={jvVouchers}
        activeVoucherId={draft.editingId}
        onClose={() => setListModalOpen(false)}
        onSelectJv={handleSelectVoucherFromList}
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
    justifyContent: 'space-between',
    flexWrap: 'wrap',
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
  directTransferWrap: {
    flex: 1,
    minWidth: 170,
    alignItems: 'flex-end',
    gap: 4,
  },
  directTransferLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  directSwitchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dtChip: {
    minWidth: 52,
    height: 36,
    borderRadius: 18,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  dtYesActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  dtNoActive: {
    backgroundColor: LedgerColors.error,
    borderColor: LedgerColors.error,
  },
  dtChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  dtYesTextActive: {
    color: LedgerColors.onAction,
    fontWeight: '800',
  },
  dtNoTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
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
    minWidth: 124,
    alignItems: 'flex-end',
    textAlign: 'right',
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
  amountCellWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  amountCellText: {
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryCount: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  summaryTotals: {
    alignItems: 'flex-end',
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  diffText: {
    fontSize: 11,
    fontWeight: '800',
    color: LedgerColors.error,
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
