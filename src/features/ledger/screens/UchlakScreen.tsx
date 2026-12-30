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
import {
  BackArrowIcon,
  CalendarGlyph,
  ChevronDownIcon,
  FooterActionIcon,
} from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { SingleDatePickerModal } from '../components/SingleDatePickerModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { summarizeUchlakTabLines } from '../jvUchlak';
import { getDefaultDateForFinancialYear } from '../financialYears';
import { formatPaiseFixed2, formatScaledInt } from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  AccountRecord,
  CalendarDay,
  CashBankLineItem,
  UchlakTab,
  UchlakVoucher,
} from '../types';

interface UchlakDraftState {
  editingId: string | null;
  docNumber: number | null;
  date: CalendarDay;
  bankCashAccount: AccountRecord | null;
  jamaLines: CashBankLineItem[];
  udharLines: CashBankLineItem[];
  narration: string;
}

function emptyUchlakDraft(today: CalendarDay): UchlakDraftState {
  return {
    editingId: null,
    docNumber: null,
    date: today,
    bankCashAccount: null,
    jamaLines: [],
    udharLines: [],
    narration: '',
  };
}

function recordToUchlakDraft(
  voucher: UchlakVoucher,
  accounts: AccountRecord[],
): UchlakDraftState {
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
    date: voucher.date,
    bankCashAccount: matchedBank,
    jamaLines: voucher.jamaLines.map((l) => ({ ...l })),
    udharLines: voucher.udharLines.map((l) => ({ ...l })),
    narration: voucher.narration,
  };
}

function linesEqual(a: CashBankLineItem[], b: CashBankLineItem[]): boolean {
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

function uchlakDraftsEqual(a: UchlakDraftState, b: UchlakDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.docNumber === b.docNumber &&
    a.date === b.date &&
    (a.bankCashAccount?.id ?? null) === (b.bankCashAccount?.id ?? null) &&
    a.narration === b.narration &&
    linesEqual(a.jamaLines, b.jamaLines) &&
    linesEqual(a.udharLines, b.udharLines)
  );
}

function emptyLineDraft(): CashBankLineDraft {
  return {
    editingLineId: null,
    account: null,
    amountText: '.00',
  };
}

function lineToDraft(line: CashBankLineItem, accounts: AccountRecord[]): CashBankLineDraft {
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

export function UchlakScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const {
    activeFinancialYear,
    accounts,
    vouchers,
    pendingAccountReturn,
    setPendingAccountReturn,
    saveUchlak,
  } = useLedgerState();

  const initialToday = useMemo(
    () => getDefaultDateForFinancialYear(activeFinancialYear),
    [activeFinancialYear],
  );
  const [draft, setDraft] = useState<UchlakDraftState>(() => emptyUchlakDraft(initialToday));
  const [baseline, setBaseline] = useState<UchlakDraftState>(() =>
    emptyUchlakDraft(initialToday),
  );
  const [activeTab, setActiveTab] = useState<UchlakTab>('Jama');

  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineDraft, setLineDraft] = useState<CashBankLineDraft>(emptyLineDraft);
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

  const isDirty = useMemo(() => !uchlakDraftsEqual(draft, baseline), [draft, baseline]);

  const activeLines = activeTab === 'Jama' ? draft.jamaLines : draft.udharLines;
  const tabSummary = useMemo(() => summarizeUchlakTabLines(activeLines), [activeLines]);

  useFocusEffect(
    useCallback(() => {
      if (pendingAccountReturn && pendingAccountReturn.target === 'uchlak') {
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
    }, [pendingAccountReturn, setPendingAccountReturn]),
  );

  const hasOpenModal = Boolean(
    notice ||
    confirmState ||
    lineAccountPickerOpen ||
    lineModalOpen ||
    bankPickerOpen ||
    dateModalOpen,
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
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Changes',
        message: 'Discard unsaved changes to this Uchlak A/c voucher?',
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

  const handleSavePress = async () => {
    const res = await saveUchlak({
      id: draft.editingId,
      date: draft.date,
      bankCashAccount: draft.bankCashAccount,
      jamaLines: draft.jamaLines,
      udharLines: draft.udharLines,
      narration: draft.narration,
    });
    if (!res.ok) {
      setNotice({ title: 'Cannot Save Uchlak A/c', message: res.error });
      return;
    }
    const savedDraft = recordToUchlakDraft(res.voucher, accounts);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    setStatusBanner(
      `Saved Uchlak #${res.voucher.docNumber} (Jama: ${res.voucher.jamaLines.length}, Udhar: ${res.voucher.udharLines.length})`,
    );
  };

  const handleCommitLine = (committed: CashBankLineItem) => {
    setStatusBanner(null);
    setDraft((prev) => {
      const targetKey = activeTab === 'Jama' ? 'jamaLines' : 'udharLines';
      const current = prev[targetKey];
      const exists = current.some((l) => l.id === committed.id);
      const next = exists
        ? current.map((l) => (l.id === committed.id ? committed : l))
        : [...current, committed];
      return { ...prev, [targetKey]: next };
    });
    setLineModalOpen(false);
  };

  const handleRequestRemoveLine = () => {
    const targetId = lineDraft.editingLineId;
    if (!targetId) return;
    const accName = lineDraft.account?.name ?? 'this line';
    setConfirmState({
      title: `Remove ${activeTab} Entry?`,
      message: `Remove "${accName}" from ${activeTab}?`,
      cancelLabel: 'Keep Entry',
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        setLineModalOpen(false);
        setStatusBanner(null);
        setDraft((prev) => {
          const targetKey = activeTab === 'Jama' ? 'jamaLines' : 'udharLines';
          return {
            ...prev,
            [targetKey]: prev[targetKey].filter((l) => l.id !== targetId),
          };
        });
      },
    });
  };

  const badgeText = `null / ${draft.docNumber ?? 'New'}`;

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
          <Text style={styles.headerTitle}>Uchlak A/c</Text>
          <View style={styles.badgeRow}>
            <View style={styles.docBadge}>
              <Text style={styles.docBadgeText}>{badgeText}</Text>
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

          {/* Header Card: Literal YYYY-MM-DD Date + Select Bank / Cash */}
          <View style={styles.headerCard}>
            <View style={styles.headerCardRow}>
              <Pressable
                onPress={() => setDateModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Uchlak Date"
                style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.85 }]}>
                <CalendarGlyph />
                <Text style={styles.dateText}>{draft.date}</Text>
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

          {/* Jama | Udhar Tabs */}
          <View style={styles.tabsRow}>
            {(['Jama', 'Udhar'] as const).map((tab) => {
              const active = activeTab === tab;
              const count = tab === 'Jama' ? draft.jamaLines.length : draft.udharLines.length;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setActiveTab(tab)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.tabPill, active && styles.tabPillActive]}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Account | Jama (or Udhar) Table (hidden when empty) */}
          {activeLines.length > 0 ? (
            <View style={styles.tableFrame}>
              <View style={styles.tableHeader}>
                <Text style={[styles.thText, styles.colAccount]}>Account</Text>
                <Text style={[styles.thText, styles.colAmount]}>{activeTab}</Text>
              </View>

              {activeLines.map((line, idx) => (
                <Pressable
                  key={line.id}
                  onPress={() => {
                    setLineDraft(lineToDraft(line, accounts));
                    setLineModalOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${line.accountName}`}
                  style={({ pressed }) => [
                    styles.lineRow,
                    idx < activeLines.length - 1 && styles.lineRowDivider,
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

        {/* Bottom Total Strip + + Button + Single Centered Save Pill */}
        <View style={[styles.footerContainer, { paddingBottom: isKeyboardVisible ? 6 : insets.bottom }]}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryBar}>
              <Text style={styles.summaryCount}>
                {activeTab} Total ({tabSummary.count})
              </Text>
              <Text style={styles.summaryAmount}>
                ₹ {formatPaiseFixed2(tabSummary.totalPaise)}
              </Text>
            </View>

            <Pressable
              onPress={() => {
                setLineDraft(emptyLineDraft());
                setLineModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Add ${activeTab} row`}
              style={({ pressed }) => [styles.addFab, pressed && { opacity: 0.85 }]}>
              <Text style={styles.addFabPlus}>+</Text>
            </Pressable>
          </View>

          <View style={styles.centeredSaveRow}>
            <Pressable
              onPress={handleSavePress}
              accessibilityRole="button"
              accessibilityLabel="Save"
              style={({ pressed }) => [styles.centeredSaveBtn, pressed && { opacity: 0.85 }]}>
              <FooterActionIcon kind="save" color={LedgerColors.onAction} />
              <Text style={styles.centeredSaveLabel}>Save</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <SingleDatePickerModal
        visible={dateModalOpen}
        title="Uchlak Date"
        initialDate={draft.date}
        onCancel={() => setDateModalOpen(false)}
        onApply={(pickedDay) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, date: pickedDay }));
          setDateModalOpen(false);
        }}
      />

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
              returnTarget: 'uchlak',
              slot: 'header',
              defaultGroup: 'Bank & Cash A/c.',
            },
          });
        }}
      />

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
            params: { returnTarget: 'uchlak', slot: 'line' },
          });
        }}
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
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  tabPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 20,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  tabPillActive: {
    backgroundColor: LedgerColors.action,
    borderColor: LedgerColors.action,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  tabTextActive: {
    color: LedgerColors.onAction,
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
    marginBottom: 8,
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
  centeredSaveRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 8,
  },
  centeredSaveBtn: {
    minWidth: 136,
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
  },
  centeredSaveLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
});
