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
import { BackArrowIcon, CalendarGlyph, ChevronDownIcon, FooterActionIcon } from '../components/LedgerIcons';
import { LineItemModal, type LineItemEditorDraft } from '../components/LineItemModal';
import { NoticeModal } from '../components/NoticeModal';
import { ProductPickerModal } from '../components/ProductPickerModal';
import { SingleDatePickerModal } from '../components/SingleDatePickerModal';
import { TransactionListModal } from '../components/TransactionListModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { getDefaultDateForFinancialYear } from '../financialYears';
import { hasValidPackingSize } from '../inventory';
import { formatDisplayDate } from '../ledgerMath';
import { resolveListPickAction } from '../masterData';
import { sharePdfDocument } from '../printPdf';
import {
  buildSalesPurchasePdfSpec,
  buildSalesPurchasePrintHtml,
} from '../printTemplates';
import {
  formatLineBoxDisplay,
  formatLinePackingSizeDisplay,
  formatPaiseFixed2,
  formatRateDisplay,
  formatScaledInt,
  formatTotalUnitsDisplay,
  summarizeSalesPurchaseLines,
} from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  AccountRecord,
  CalendarDay,
  ProductRecord,
  SalesPurchaseLineItem,
  SalesPurchaseVoucher,
  TransactionVoucherKind,
  VoucherVerificationStatus,
} from '../types';

interface VoucherDraftState {
  editingId: string | null;
  docNumber: number | null;
  status: VoucherVerificationStatus;
  date: CalendarDay;
  party: AccountRecord | null;
  clientDocNo: string;
  clientDocDate: CalendarDay | null;
  lines: SalesPurchaseLineItem[];
  narration: string;
}

function emptyVoucherDraft(today: CalendarDay): VoucherDraftState {
  return {
    editingId: null,
    docNumber: null,
    status: 'Non Verified',
    date: today,
    party: null,
    clientDocNo: '',
    clientDocDate: null,
    lines: [],
    narration: '',
  };
}

function recordToVoucherDraft(
  voucher: SalesPurchaseVoucher,
  accounts: AccountRecord[],
): VoucherDraftState {
  const matchedParty =
    accounts.find((a) => a.id === voucher.partyId) ??
    ({
      id: voucher.partyId,
      name: voucher.partyName,
      nickName: '',
      syntheticNumber: '',
      phoneNumbers: [],
      gstNumber: '',
      group: voucher.kind === 'Sales' ? 'Sundry Debtors' : 'Sundry Creditors',
      isFavorite: false,
      openingBalancePaise: 0,
    } satisfies AccountRecord);

  return {
    editingId: voucher.id,
    docNumber: voucher.docNumber,
    status: voucher.status,
    date: voucher.date,
    party: matchedParty,
    clientDocNo: voucher.clientDocNo,
    clientDocDate: voucher.clientDocDate,
    lines: voucher.lines.map((l) => ({ ...l })),
    narration: voucher.narration,
  };
}

function lineItemsEqual(a: SalesPurchaseLineItem[], b: SalesPurchaseLineItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => {
    const other = b[idx];
    return (
      item.id === other.id &&
      item.productId === other.productId &&
      item.boxScaled === other.boxScaled &&
      item.qtyScaled === other.qtyScaled &&
      item.ratePaise === other.ratePaise &&
      item.amountPaise === other.amountPaise
    );
  });
}

function voucherDraftsEqual(a: VoucherDraftState, b: VoucherDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.docNumber === b.docNumber &&
    a.status === b.status &&
    a.date === b.date &&
    (a.party?.id ?? null) === (b.party?.id ?? null) &&
    a.clientDocNo === b.clientDocNo &&
    a.clientDocDate === b.clientDocDate &&
    a.narration === b.narration &&
    lineItemsEqual(a.lines, b.lines)
  );
}

function emptyLineEditorDraft(): LineItemEditorDraft {
  return {
    editingLineId: null,
    product: null,
    boxText: '1',
    dim1Text: '',
    dim2Text: '',
    rateText: '0.0',
  };
}

function lineItemToEditorDraft(line: SalesPurchaseLineItem): LineItemEditorDraft {
  return {
    editingLineId: line.id,
    product: {
      id: line.productId,
      description: line.productName,
      shortCode: line.shortCode,
      uom: line.uom,
    },
    boxText: formatScaledInt(line.boxScaled, 2, 0),
    dim1Text: hasValidPackingSize(line) ? `${line.packDim1}` : '',
    dim2Text: hasValidPackingSize(line) ? `${line.packDim2}` : '',
    rateText: formatScaledInt(line.ratePaise, 2, 1),
  };
}

interface SalesPurchaseScreenProps {
  kind: TransactionVoucherKind;
}

export function SalesPurchaseScreen({ kind }: SalesPurchaseScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const returnTarget = kind === 'Sales' ? 'sales' : 'purchase';

  const {
    activeFinancialYear,
    openingStockByKey,
    accounts,
    products,
    txVouchers,
    appSettings,
    pendingAccountReturn,
    pendingProductReturn,
    setPendingAccountReturn,
    setPendingProductReturn,
    saveTxVoucher,
    deleteTxVoucher,
  } = useLedgerState();

  const defaultWalkInParty = useMemo(() => {
    if (
      kind !== 'Sales' ||
      !appSettings.walkInCustomer ||
      !appSettings.salesCashAccountId
    ) {
      return null;
    }
    return accounts.find((a) => a.id === appSettings.salesCashAccountId) ?? null;
  }, [accounts, appSettings.salesCashAccountId, appSettings.walkInCustomer, kind]);

  const initialToday = useMemo(
    () => getDefaultDateForFinancialYear(activeFinancialYear),
    [activeFinancialYear],
  );
  const [draft, setDraft] = useState<VoucherDraftState>(() => ({
    ...emptyVoucherDraft(initialToday),
    party: defaultWalkInParty,
  }));
  const [baseline, setBaseline] = useState<VoucherDraftState>(() => ({
    ...emptyVoucherDraft(initialToday),
    party: defaultWalkInParty,
  }));
  const [activeTab, setActiveTab] = useState<VoucherVerificationStatus>('Non Verified');

  const [listModalOpen, setListModalOpen] = useState(false);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [dateTarget, setDateTarget] = useState<'voucher' | 'clientDoc' | null>(null);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineDraft, setLineDraft] = useState<LineItemEditorDraft>(emptyLineEditorDraft);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const resumeLineAfterProductRef = useRef(false);

  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    cancelLabel: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const isDirty = useMemo(() => !voucherDraftsEqual(draft, baseline), [draft, baseline]);
  const summary = useMemo(() => summarizeSalesPurchaseLines(draft.lines), [draft.lines]);

  // Apply selections returned from New Ledger + or New Product + without disturbing voucher draft
  useFocusEffect(
    useCallback(() => {
      if (pendingAccountReturn && pendingAccountReturn.target === returnTarget) {
        const chosen = pendingAccountReturn.account;
        setPendingAccountReturn(null);
        setStatusBanner(null);
        setDraft((prev) => ({ ...prev, party: chosen }));
      }
      if (pendingProductReturn && pendingProductReturn.target === returnTarget) {
        const chosenProd = pendingProductReturn.product;
        setPendingProductReturn(null);
        resumeLineAfterProductRef.current = false;
        setLineDraft((prev) => ({
          ...prev,
          product: {
            id: chosenProd.id,
            description: chosenProd.description,
            shortCode: chosenProd.shortCode,
            uom: chosenProd.uom,
          },
        }));
        setLineModalOpen(true);
      } else if (resumeLineAfterProductRef.current) {
        resumeLineAfterProductRef.current = false;
        setLineModalOpen(true);
      }
    }, [
      pendingAccountReturn,
      pendingProductReturn,
      returnTarget,
      setPendingAccountReturn,
      setPendingProductReturn,
    ]),
  );

  const hasOpenModal = Boolean(
    notice ||
    confirmState ||
    productModalOpen ||
    lineModalOpen ||
    partyModalOpen ||
    dateTarget ||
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
      if (productModalOpen) {
        setProductModalOpen(false);
        return;
      }
      if (lineModalOpen) {
        setLineModalOpen(false);
        return;
      }
      if (partyModalOpen) {
        setPartyModalOpen(false);
        return;
      }
      if (dateTarget) {
        setDateTarget(null);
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
    const clean: VoucherDraftState = {
      ...emptyVoucherDraft(getDefaultDateForFinancialYear(activeFinancialYear)),
      party: defaultWalkInParty,
    };
    setDraft(clean);
    setBaseline(clean);
    setActiveTab('Non Verified');
    setStatusBanner(null);
  }, [activeFinancialYear, defaultWalkInParty]);

  const applyLoadedVoucher = useCallback(
    (voucher: SalesPurchaseVoucher) => {
      const loaded = recordToVoucherDraft(voucher, accounts);
      setDraft(loaded);
      setBaseline(loaded);
      setActiveTab(voucher.status);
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

  const handleSelectVoucherFromList = (picked: SalesPurchaseVoucher) => {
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
        const res = await deleteTxVoucher(targetId, kind);
        if (!res.ok) {
          setNotice({ title: `Delete ${kind}`, message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted ${badgeLabel}`);
      },
    });
  };

  const handleSharePress = async () => {
    try {
      const input = {
        kind,
        docNumber: draft.docNumber,
        date: draft.date,
        partyName: draft.party?.name ?? '',
        clientDocNo: draft.clientDocNo,
        clientDocDate: draft.clientDocDate,
        lines: draft.lines,
        narration: draft.narration,
        totalUnitsScaled: summary.totalUnitsScaled,
        totalAmountPaise: summary.totalAmountPaise,
      };
      const html = buildSalesPurchasePrintHtml({
        ...input,
        copies: appSettings.invoiceCopies,
        printer: appSettings.printer,
      });
      const prefix = kind === 'Sales' ? 'Invoice' : 'Purchase';
      const docPart = draft.docNumber
        ? String(draft.docNumber).padStart(5, '0')
        : 'Draft';
      await sharePdfDocument({
        html,
        filename: `${prefix}-${docPart}.pdf`,
        orientation: 'portrait',
        pdfSpec: buildSalesPurchasePdfSpec(input),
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
  };

  const handleSavePress = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const res = await saveTxVoucher({
        id: draft.editingId,
        kind,
        date: draft.date,
        party: draft.party,
        clientDocNo: draft.clientDocNo,
        clientDocDate: draft.clientDocDate,
        lines: draft.lines,
        narration: draft.narration,
        existingStatus: draft.status,
      });
      if (!res.ok) {
        setNotice({ title: `Cannot Save ${kind}`, message: res.error });
        return;
      }
      applyNewDraft();
      setStatusBanner(kind === 'Sales' ? 'Sale saved' : 'Purchase saved');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleOpenAddLine = () => {
    setLineDraft(emptyLineEditorDraft());
    setLineModalOpen(true);
  };

  const handleOpenEditLine = (line: SalesPurchaseLineItem) => {
    setLineDraft(lineItemToEditorDraft(line));
    setLineModalOpen(true);
  };

  const handleCommitLine = (committed: SalesPurchaseLineItem) => {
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
    const itemName = lineDraft.product?.description ?? 'this item';
    setConfirmState({
      title: 'Remove Line Item?',
      message: `Remove "${itemName}" from this voucher?`,
      cancelLabel: 'Keep Item',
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

  const handleSelectProduct = (prod: ProductRecord) => {
    setProductModalOpen(false);
    setLineDraft((prev) => ({
      ...prev,
      product: {
        id: prod.id,
        description: prod.description,
        shortCode: prod.shortCode,
        uom: prod.uom,
      },
    }));
  };

  const headerTitle = kind === 'Sales' ? 'SALES' : 'PURCHASE';
  const badgeText = `${headerTitle} / ${draft.docNumber ?? 'New'}`;
  const partyPlaceholder = kind === 'Sales' ? 'Select Customer' : 'Select Party';

  const nonVerifiedCount = draft.status === 'Non Verified' ? draft.lines.length : 0;
  const verifiedCount = draft.status === 'Verified' ? draft.lines.length : 0;
  const visibleLines = activeTab === draft.status ? draft.lines : [];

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

          {/* Voucher Header Card */}
          <View style={styles.headerCard}>
            <View style={styles.headerCardRow}>
              {/* Voucher Date */}
              <Pressable
                onPress={() => setDateTarget('voucher')}
                accessibilityRole="button"
                accessibilityLabel="Voucher Date"
                style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.85 }]}>
                <CalendarGlyph />
                <Text style={styles.dateText}>{formatDisplayDate(draft.date)}</Text>
              </Pressable>

              {/* Customer / Party Selector */}
              <View style={styles.partyBtnWrap}>
                <Pressable
                  onPress={() => setPartyModalOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={partyPlaceholder}
                  style={({ pressed }) => [styles.partyBtn, pressed && { opacity: 0.85 }]}>
                  <Text
                    style={draft.party ? styles.partyValue : styles.partyPlaceholder}
                    numberOfLines={1}>
                    {draft.party ? draft.party.name : partyPlaceholder}
                  </Text>
                  <ChevronDownIcon />
                </Pressable>
                {draft.party ? (
                  <Pressable
                    onPress={() => {
                      setStatusBanner(null);
                      setDraft((prev) => ({ ...prev, party: null }));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Clear ${partyPlaceholder}`}
                    style={styles.clearInlineBtn}>
                    <Text style={styles.clearInlineText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Purchase Extra Fields: Client DocNo + Client Doc Date */}
            {kind === 'Purchase' ? (
              <View style={styles.purchaseExtraRow}>
                <TextInput
                  value={draft.clientDocNo}
                  onChangeText={(text) => {
                    setStatusBanner(null);
                    setDraft((prev) => ({ ...prev, clientDocNo: text }));
                  }}
                  placeholder="Client DocNo"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  style={styles.clientDocInput}
                />
                <View style={styles.clientDateWrap}>
                  <Pressable
                    onPress={() => setDateTarget('clientDoc')}
                    accessibilityRole="button"
                    accessibilityLabel="Client Doc Date"
                    style={({ pressed }) => [styles.clientDateBtn, pressed && { opacity: 0.85 }]}>
                    <CalendarGlyph />
                    <Text
                      style={
                        draft.clientDocDate
                          ? styles.clientDateValue
                          : styles.clientDatePlaceholder
                      }
                      numberOfLines={1}>
                      {draft.clientDocDate
                        ? formatDisplayDate(draft.clientDocDate)
                        : 'Client Doc Date'}
                    </Text>
                  </Pressable>
                  {draft.clientDocDate ? (
                    <Pressable
                      onPress={() => {
                        setStatusBanner(null);
                        setDraft((prev) => ({ ...prev, clientDocDate: null }));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Clear Client Doc Date"
                      style={styles.clearInlineBtn}>
                      <Text style={styles.clearInlineText}>✕</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>

          {/* Non Verified / Verified Tabs */}
          <View style={styles.tabsRow}>
            {(
              [
                { key: 'Non Verified', label: `Non Verified (${nonVerifiedCount})` },
                { key: 'Verified', label: `Verified (${verifiedCount})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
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

          {/* Line-Item Table Frame (hidden when empty) */}
          {visibleLines.length > 0 ? (
            <View style={styles.tableFrame}>
              <View style={styles.tableHeader}>
                <Text style={[styles.thText, styles.colProduct]}>Product</Text>
                <Text style={[styles.thText, styles.colBox]}>Box / Bag</Text>
                <Text style={[styles.thText, styles.colPacking]}>Size × Unit</Text>
                <Text style={[styles.thText, styles.colRate]}>Rate</Text>
                <Text style={[styles.thText, styles.colAmount]}>Amount</Text>
              </View>

              {visibleLines.map((line, index) => (
                <Pressable
                  key={line.id}
                  onPress={() => handleOpenEditLine(line)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${line.productName}`}
                  style={({ pressed }) => [
                    styles.lineRow,
                    index < visibleLines.length - 1 && styles.lineRowDivider,
                    pressed && styles.lineRowPressed,
                  ]}>
                  <View style={styles.colProduct}>
                    <Text style={styles.productCellTitle} numberOfLines={3}>
                      {line.productName}
                    </Text>
                    <Text style={styles.productCellSub}>
                      #{line.shortCode}
                      {line.uom ? ` • ${line.uom}` : ''}
                    </Text>
                  </View>
                  <Text style={[styles.cellNum, styles.colBox]}>
                    {formatLineBoxDisplay(line)}
                  </Text>
                  <Text style={[styles.cellNum, styles.colPacking]}>
                    {formatLinePackingSizeDisplay(line)}
                  </Text>
                  <Text style={[styles.cellNum, styles.colRate]}>
                    {formatRateDisplay(line.ratePaise)}
                  </Text>
                  <Text style={[styles.cellAmount, styles.colAmount]}>
                    {formatPaiseFixed2(line.amountPaise)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Narration Field (kept reachable cleanly above docked footer) */}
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

        {/* Bottom Summary Bar + + FAB + 5-Action Footer */}
        <View style={[styles.footerContainer, { paddingBottom: isKeyboardVisible ? 6 : insets.bottom }]}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryBar}>
            <Text style={styles.summaryCount}>Total ({summary.count})</Text>
            <Text style={styles.summaryQty}>
              {formatTotalUnitsDisplay(summary.totalUnitsScaled)}
            </Text>
            <Text style={styles.summaryAmount}>
              ₹ {formatPaiseFixed2(summary.totalAmountPaise)}
            </Text>
          </View>

          <Pressable
            onPress={handleOpenAddLine}
            accessibilityRole="button"
            accessibilityLabel="Add line item"
            style={({ pressed }) => [styles.addFab, pressed && { opacity: 0.85 }]}>
            <Text style={styles.addFabPlus}>+</Text>
          </Pressable>
        </View>

        <View style={styles.actionBar}>
          <Pressable
            onPress={() => setListModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="List"
            style={({ pressed }) => [styles.footerBtn, pressed && styles.footerPressed]}>
            <FooterActionIcon kind="list" />
            <Text style={styles.footerBtnLabel}>List</Text>
          </Pressable>

          <Pressable
            onPress={handleDeletePress}
            accessibilityRole="button"
            accessibilityLabel="Delete"
            style={({ pressed }) => [
              styles.footerBtn,
              !draft.editingId && styles.footerDisabled,
              pressed && styles.footerPressed,
            ]}>
            <FooterActionIcon
              kind="delete"
              color={draft.editingId ? LedgerColors.error : LedgerColors.inkSecondary}
            />
            <Text
              style={[
                styles.footerBtnLabel,
                draft.editingId ? styles.deleteLabel : styles.disabledLabel,
              ]}>
              Delete
            </Text>
          </Pressable>

          <Pressable
            onPress={handleNewPress}
            accessibilityRole="button"
            accessibilityLabel="New"
            style={({ pressed }) => [styles.footerBtn, pressed && styles.footerPressed]}>
            <FooterActionIcon kind="new" />
            <Text style={styles.footerBtnLabel}>New</Text>
          </Pressable>

          <Pressable
            onPress={handleSharePress}
            accessibilityRole="button"
            accessibilityLabel="Share"
            style={({ pressed }) => [styles.footerBtn, pressed && styles.footerPressed]}>
            <FooterActionIcon kind="print" />
            <Text style={styles.footerBtnLabel}>Share</Text>
          </Pressable>

          <Pressable
            onPress={handleSavePress}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityLabel="Save"
            accessibilityState={{ disabled: isSaving }}
            style={({ pressed }) => [
              styles.footerSaveBtn,
              isSaving && styles.footerDisabled,
              pressed && styles.footerPressed,
            ]}>
            <FooterActionIcon kind="save" color={LedgerColors.onAction} />
            <Text style={styles.footerSaveLabel}>Save</Text>
          </Pressable>
        </View>
        </View>
      </KeyboardAvoidingView>

      {/* Single Date Picker (M-04 style) */}
      <SingleDatePickerModal
        visible={dateTarget !== null}
        title={dateTarget === 'clientDoc' ? 'Client Doc Date' : `${kind} Date`}
        initialDate={
          dateTarget === 'clientDoc'
            ? draft.clientDocDate ?? draft.date
            : draft.date
        }
        onCancel={() => setDateTarget(null)}
        onApply={(pickedDay) => {
          setStatusBanner(null);
          if (dateTarget === 'clientDoc') {
            setDraft((prev) => ({ ...prev, clientDocDate: pickedDay }));
          } else {
            setDraft((prev) => ({ ...prev, date: pickedDay }));
          }
          setDateTarget(null);
        }}
      />

      {/* Party / Customer Account Picker (M-01) */}
      <AccountPickerModal
        visible={partyModalOpen}
        accounts={accounts}
        onClose={() => setPartyModalOpen(false)}
        onSelect={(acc) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, party: acc }));
          setPartyModalOpen(false);
        }}
        onNewLedgerPress={() => {
          setPartyModalOpen(false);
          router.push({ pathname: '/accounts', params: { returnTarget } });
        }}
      />

      {/* Line-Item Editor + Keypad (M-06) */}
      <LineItemModal
        visible={lineModalOpen}
        draft={lineDraft}
        txVouchers={txVouchers}
        openingStockByKey={openingStockByKey}
        onChangeDraft={setLineDraft}
        onOpenProductPicker={() => setProductModalOpen(true)}
        onCancel={() => setLineModalOpen(false)}
        onRequestRemove={handleRequestRemoveLine}
        onCommitLine={handleCommitLine}
      />

      {/* Product Picker (M-02) */}
      <ProductPickerModal
        visible={productModalOpen}
        products={products}
        accounts={accounts}
        defaultCustomerId={draft.party?.id ?? null}
        strictCustomerFilter
        onClose={() => setProductModalOpen(false)}
        onSelect={handleSelectProduct}
        onNewProductPress={() => {
          setProductModalOpen(false);
          setLineModalOpen(false);
          resumeLineAfterProductRef.current = true;
          router.push({ pathname: '/products', params: { returnTarget } });
        }}
      />

      {/* Saved Vouchers List (M-05) */}
      <TransactionListModal
        visible={listModalOpen}
        kind={kind}
        vouchers={txVouchers}
        activeVoucherId={draft.editingId}
        onClose={() => setListModalOpen(false)}
        onSelect={handleSelectVoucherFromList}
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
    gap: 8,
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
  partyBtnWrap: {
    flex: 1,
    minHeight: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
  },
  partyBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  partyValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  partyPlaceholder: {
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
  purchaseExtraRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  clientDocInput: {
    flex: 1,
    height: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 10,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
  },
  clientDateWrap: {
    flex: 1,
    height: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.canvasSurface,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
  },
  clientDateBtn: {
    flex: 1,
    height: 48,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clientDateValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  clientDatePlaceholder: {
    flex: 1,
    fontSize: 13,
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
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  thText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.onStrong,
  },
  colProduct: {
    flex: 1.7,
    paddingRight: 6,
  },
  colBox: {
    width: 36,
    textAlign: 'right',
  },
  colPacking: {
    width: 72,
    textAlign: 'right',
  },
  colRate: {
    width: 64,
    textAlign: 'right',
  },
  colAmount: {
    width: 78,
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
    paddingHorizontal: 10,
    paddingVertical: 11,
    backgroundColor: LedgerColors.canvasSurface,
  },
  lineRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: LedgerColors.dividerHairline,
  },
  lineRowPressed: {
    backgroundColor: LedgerColors.rowPressed,
  },
  productCellTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  productCellSub: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  cellNum: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  cellAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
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
    paddingHorizontal: 10,
    paddingTop: 8,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryBar: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: LedgerColors.totalHighlight,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  summaryCount: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  summaryQty: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  summaryAmount: {
    fontSize: 15,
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
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingBottom: 6,
  },
  footerBtn: {
    flex: 1,
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: 10,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  footerSaveBtn: {
    flex: 1,
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: 10,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  footerDisabled: {
    opacity: 0.55,
  },
  footerPressed: {
    opacity: 0.78,
  },
  footerBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  deleteLabel: {
    color: LedgerColors.error,
  },
  disabledLabel: {
    color: LedgerColors.inkSecondary,
  },
  footerSaveLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
});
