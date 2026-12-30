import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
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
import { ConfirmModal } from '../components/ConfirmModal';
import { FormBottomBar } from '../components/FormBottomBar';
import {
  BackArrowIcon,
  ChevronDownIcon,
  StarGlyph,
} from '../components/LedgerIcons';
import {
  MasterListPickerModal,
  type MasterPickerOption,
} from '../components/MasterListPickerModal';
import { NoticeModal } from '../components/NoticeModal';
import { ProductPickerModal } from '../components/ProductPickerModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { formatPaiseForInput, resolveListPickAction } from '../masterData';
import { isProductLinkedToTransactions } from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import { type ProductRecord, UOM_OPTIONS } from '../types';

interface ProductDraftState {
  editingId: string | null;
  description: string;
  printName: string;
  shortCode: string;
  minimumRateText: string;
  uom: string | null;
  openingBalance: string;
  isFavorite: boolean;
  customerIds: string[];
}

const UOM_LABELS: Record<string, string> = {
  CTN: 'Carton',
  DOZ: 'Dozen',
  DRM: 'Drum',
  FTS: 'Feet',
  GGR: 'Great Gross',
  GMS: 'Grams',
};

function emptyProductDraft(): ProductDraftState {
  return {
    editingId: null,
    description: '',
    printName: '',
    shortCode: '0',
    minimumRateText: '0.0',
    uom: null,
    openingBalance: '0',
    isFavorite: false,
    customerIds: [],
  };
}

function recordToProductDraft(prod: ProductRecord): ProductDraftState {
  return {
    editingId: prod.id,
    description: prod.description,
    printName: prod.printName,
    shortCode: prod.shortCode,
    minimumRateText:
      prod.minimumRatePaise === 0
        ? '0.0'
        : formatPaiseForInput(prod.minimumRatePaise, '0.0'),
    uom: prod.uom,
    openingBalance: prod.openingBalance,
    isFavorite: prod.isFavorite,
    customerIds: [...prod.customerIds],
  };
}

function productDraftsEqual(a: ProductDraftState, b: ProductDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.description === b.description &&
    a.printName === b.printName &&
    a.shortCode === b.shortCode &&
    a.minimumRateText === b.minimumRateText &&
    a.uom === b.uom &&
    a.openingBalance === b.openingBalance &&
    a.isFavorite === b.isFavorite
  );
}

export function ProductsScreen() {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const params = useLocalSearchParams<{ returnTarget?: string }>();
  const txReturnTarget =
    params.returnTarget === 'sales' || params.returnTarget === 'purchase'
      ? params.returnTarget
      : null;

  const {
    products,
    accounts,
    txVouchers,
    selectedAccountId,
    saveProduct,
    deleteProduct,
    setPendingProductReturn,
  } = useLedgerState();

  const [draft, setDraft] = useState<ProductDraftState>(emptyProductDraft);
  const [baseline, setBaseline] = useState<ProductDraftState>(emptyProductDraft);
  const [descNumericKb, setDescNumericKb] = useState(false);

  const [listModalOpen, setListModalOpen] = useState(false);
  const [uomModalOpen, setUomModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    cancelLabel: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const isDirty = useMemo(
    () => !productDraftsEqual(draft, baseline),
    [draft, baseline],
  );

  const uomOptions = useMemo<MasterPickerOption[]>(
    () =>
      UOM_OPTIONS.map((code) => ({
        id: code,
        title: code,
        subtitle: UOM_LABELS[code] ?? code,
      })),
    [],
  );

  const applyNewDraft = useCallback(() => {
    const clean = emptyProductDraft();
    setDraft(clean);
    setBaseline(clean);
    setStatusBanner(null);
  }, []);

  const applyRecordDraft = useCallback((prod: ProductRecord) => {
    const loaded = recordToProductDraft(prod);
    setDraft(loaded);
    setBaseline(loaded);
    setStatusBanner(null);
  }, []);

  const hasOpenModal = Boolean(notice || confirmState || uomModalOpen || listModalOpen);

  const navigationGuard = useUnsavedNavigationGuard({
    isDirty,
    hasOpenModal,
    fallbackHref:
      txReturnTarget === 'sales'
        ? '/transactions/sales'
        : txReturnTarget === 'purchase'
          ? '/transactions/purchase'
          : '/',
    onDismissTopModal: () => {
      if (notice) {
        setNotice(null);
        return;
      }
      if (confirmState) {
        setConfirmState(null);
        return;
      }
      if (uomModalOpen) {
        setUomModalOpen(false);
        return;
      }
      if (listModalOpen) {
        setListModalOpen(false);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Changes',
        message: 'Discard unsaved changes to this product?',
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

  const handleNewPress = () => {
    if (isDirty) {
      setConfirmState({
        title: 'Start New Product?',
        message: 'Discard your unsaved changes and start a blank product?',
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

  const handleSelectProductFromList = (prod: ProductRecord) => {
    setListModalOpen(false);
    const action = resolveListPickAction(draft.editingId, prod.id, isDirty);
    if (action === 'keep-current-draft') {
      return;
    }
    if (action === 'confirm-discard') {
      setConfirmState({
        title: 'Discard Unsaved Changes?',
        message: `Load "${prod.description}" and discard your current unsaved edits?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Load Product',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          applyRecordDraft(prod);
        },
      });
      return;
    }
    applyRecordDraft(prod);
  };

  const handleDeletePress = () => {
    if (!draft.editingId) {
      setNotice({
        title: 'Delete Product',
        message: 'Select an existing product from List before deleting.',
      });
      return;
    }
    const targetName = draft.description.trim() || 'this product';
    const targetId = draft.editingId;
    if (isProductLinkedToTransactions(targetId, txVouchers)) {
      setNotice({
        title: 'Cannot Delete Product',
        message:
          'This product is referenced by a Sales or Purchase voucher and cannot be deleted.',
      });
      return;
    }
    setConfirmState({
      title: 'Delete Product?',
      message: `Remove "${targetName}" from the preview product catalog?`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteProduct(targetId);
        if (!res.ok) {
          setNotice({ title: 'Delete Product', message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted "${targetName}"`);
      },
    });
  };

  const handleSavePress = async () => {
    const res = await saveProduct({
      id: draft.editingId,
      description: draft.description,
      printName: draft.printName,
      shortCode: draft.shortCode,
      minimumRateText: draft.minimumRateText,
      uom: draft.uom,
      openingBalance: draft.openingBalance,
      isFavorite: draft.isFavorite,
      customerIds: draft.customerIds,
    });
    if (!res.ok) {
      setNotice({ title: 'Cannot Save Product', message: res.error });
      return;
    }
    const savedDraft = recordToProductDraft(res.record);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    if (txReturnTarget) {
      setPendingProductReturn({ target: txReturnTarget, product: res.record });
      navigationGuard.allowImmediateExit();
      return;
    }
    setStatusBanner(`Saved "${res.record.description}"`);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={navigationGuard.triggerBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.85 }]}>
          <BackArrowIcon size={24} color={LedgerColors.onAction} />
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Products</Text>
          <Text style={styles.headerSubtitle}>
            {txReturnTarget
              ? `Save to use this product in ${txReturnTarget === 'sales' ? 'Sales' : 'Purchase'}`
              : draft.editingId
                ? 'Editing saved product'
                : 'New product'}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        <ScrollView
          style={styles.formScroll}
          contentContainerStyle={styles.formContent}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardShouldPersistTaps="handled">
        {statusBanner ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusBanner}</Text>
          </View>
        ) : null}

        <Text style={styles.fieldLabel}>Description *</Text>
        <View style={styles.descriptionRow}>
          <TextInput
            value={draft.description}
            onChangeText={(text) => {
              setStatusBanner(null);
              setDraft((prev) => ({ ...prev, description: text }));
            }}
            placeholder="Description...."
            placeholderTextColor={LedgerColors.inkSecondary}
            keyboardType={descNumericKb ? 'number-pad' : 'default'}
            style={styles.descriptionInput}
          />
          <Pressable
            onPress={() => {
              setStatusBanner(null);
              setDraft((prev) => ({ ...prev, isFavorite: !prev.isFavorite }));
            }}
            accessibilityRole="button"
            accessibilityLabel="Toggle favorite product"
            style={styles.iconBtn}>
            <StarGlyph active={draft.isFavorite} />
          </Pressable>
          <Pressable
            onPress={() => setDescNumericKb((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Toggle numeric keyboard"
            style={[styles.kbBtn, descNumericKb && styles.kbBtnActive]}>
            <Text style={styles.kbBtnText}>#</Text>
          </Pressable>
        </View>

        <Text style={styles.fieldLabel}>Print Name</Text>
        <TextInput
          value={draft.printName}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, printName: text }));
          }}
          placeholder="Print Name"
          placeholderTextColor={LedgerColors.inkSecondary}
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Short Code</Text>
        <TextInput
          value={draft.shortCode}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, shortCode: text }));
          }}
          placeholder="0"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="number-pad"
          textAlign="right"
          style={[styles.textInput, styles.rightAlignedInput]}
        />

        <Text style={styles.fieldLabel}>Minimum Rate</Text>
        <TextInput
          value={draft.minimumRateText}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, minimumRateText: text }));
          }}
          placeholder="0.0"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="decimal-pad"
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Select UoM</Text>
        <View style={styles.selectorWrapper}>
          <Pressable
            onPress={() => setUomModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Select UoM"
            style={({ pressed }) => [styles.selectorBtn, pressed && { opacity: 0.9 }]}>
            <Text
              style={[
                styles.selectorText,
                !draft.uom && styles.selectorPlaceholder,
              ]}>
              {draft.uom
                ? `${draft.uom} — ${UOM_LABELS[draft.uom] ?? draft.uom}`
                : 'Select UoM'}
            </Text>
            <ChevronDownIcon />
          </Pressable>
          {draft.uom ? (
            <Pressable
              onPress={() => {
                setStatusBanner(null);
                setDraft((prev) => ({ ...prev, uom: null }));
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear UoM"
              style={styles.clearButton}>
              <Text style={styles.clearButtonText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>Opening Balance</Text>
        <TextInput
          value={draft.openingBalance}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, openingBalance: text }));
          }}
          placeholder="0"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="decimal-pad"
          style={styles.textInput}
        />
      </ScrollView>

      <View style={{ paddingBottom: isKeyboardVisible ? 6 : insets.bottom }}>
        <FormBottomBar
          onList={() => setListModalOpen(true)}
          onNew={handleNewPress}
          onDelete={handleDeletePress}
          onSave={handleSavePress}
          canDelete={Boolean(draft.editingId)}
        />
        </View>
      </KeyboardAvoidingView>

      <ProductPickerModal
        visible={listModalOpen}
        products={products}
        accounts={accounts}
        defaultCustomerId={selectedAccountId}
        onClose={() => setListModalOpen(false)}
        onSelect={handleSelectProductFromList}
        onNewProductPress={() => {
          setListModalOpen(false);
          handleNewPress();
        }}
      />

      <MasterListPickerModal
        visible={uomModalOpen}
        title="Select UoM"
        searchPlaceholder="Search unit of measure"
        options={uomOptions}
        selectedId={draft.uom}
        onClose={() => setUomModalOpen(false)}
        onSelect={(option) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, uom: option.id }));
          setUomModalOpen(false);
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 14,
  },
  backCircle: {
    width: LedgerMetrics.backButtonSize,
    height: LedgerMetrics.backButtonSize,
    borderRadius: LedgerMetrics.backButtonSize / 2,
    backgroundColor: LedgerColors.backButton,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  headerSubtitle: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
    marginTop: 1,
  },
  formScroll: {
    flex: 1,
  },
  formContent: {
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingBottom: 24,
  },
  statusBanner: {
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  statusBannerText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
    marginBottom: 4,
    marginTop: LedgerMetrics.fieldGapV,
  },
  descriptionRow: {
    height: LedgerMetrics.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 14,
    paddingRight: 6,
    gap: 4,
  },
  descriptionInput: {
    flex: 1,
    fontSize: 16,
    color: LedgerColors.inkPrimary,
    paddingVertical: 6,
  },
  iconBtn: {
    width: LedgerMetrics.clearHitSize,
    height: LedgerMetrics.clearHitSize,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kbBtn: {
    width: 40,
    height: 40,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kbBtnActive: {
    backgroundColor: LedgerColors.selection,
  },
  kbBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  textInput: {
    height: LedgerMetrics.inputHeight,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 14,
    fontSize: 16,
    color: LedgerColors.inkPrimary,
  },
  rightAlignedInput: {
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  selectorWrapper: {
    height: LedgerMetrics.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
  },
  selectorBtn: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  selectorText: {
    fontSize: 16,
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
    flex: 1,
  },
  selectorPlaceholder: {
    color: LedgerColors.inkSecondary,
    fontWeight: '400',
  },
  clearButton: {
    width: LedgerMetrics.clearHitSize,
    height: LedgerMetrics.inputHeight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 16,
    color: LedgerColors.inkPrimary,
    fontWeight: '700',
  },
  helperText: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 5,
    marginLeft: 2,
  },
});
