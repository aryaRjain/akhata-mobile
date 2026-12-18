import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  evaluatePackedLineItemDraft,
  formatPaiseFixed2,
} from '../salesPurchase';
import { getAvailableBoxesForProductSize, parsePackingDimension } from '../inventory';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  ProductRecord,
  SalesPurchaseLineItem,
  SalesPurchaseVoucher,
} from '../types';

export type LineNumericField = 'box' | 'dim1' | 'dim2' | 'rate';

export interface LineItemEditorDraft {
  editingLineId: string | null;
  product: Pick<ProductRecord, 'id' | 'description' | 'shortCode' | 'uom'> | null;
  boxText: string;
  dim1Text: string;
  dim2Text: string;
  rateText: string;
}

interface LineItemModalProps {
  visible: boolean;
  draft: LineItemEditorDraft;
  txVouchers: SalesPurchaseVoucher[];
  openingStockByKey?: Record<string, number>;
  onChangeDraft: (next: LineItemEditorDraft) => void;
  onOpenProductPicker: () => void;
  onCancel: () => void;
  onRequestRemove?: () => void;
  onCommitLine: (line: SalesPurchaseLineItem) => void;
}

/**
 * M-06 Line-Item Entry Modal + Numeric Calculator Keypad for SALES (S-07) & PURCHASE (S-08).
 * Fields: Box / Bag | Packing Size × Unit | Rate.
 * Amount = Box / Bag × Unit × Rate (half-up rounded once per line to paise).
 * Packing Size identifies stock only and does not enter the price calculation.
 */
export function LineItemModal({
  visible,
  draft,
  txVouchers,
  openingStockByKey = {},
  onChangeDraft,
  onOpenProductPicker,
  onCancel,
  onRequestRemove,
  onCommitLine,
}: LineItemModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent>
      {visible ? (
        <LineItemModalContent
          draft={draft}
          txVouchers={txVouchers}
          openingStockByKey={openingStockByKey}
          onChangeDraft={onChangeDraft}
          onOpenProductPicker={onOpenProductPicker}
          onCancel={onCancel}
          onRequestRemove={onRequestRemove}
          onCommitLine={onCommitLine}
        />
      ) : null}
    </Modal>
  );
}

function getFieldValue(draft: LineItemEditorDraft, field: LineNumericField): string {
  if (field === 'box') return draft.boxText;
  if (field === 'dim1') return draft.dim1Text;
  if (field === 'dim2') return draft.dim2Text;
  return draft.rateText;
}

function setFieldValue(
  draft: LineItemEditorDraft,
  field: LineNumericField,
  value: string,
): LineItemEditorDraft {
  if (field === 'box') return { ...draft, boxText: value };
  if (field === 'dim1') return { ...draft, dim1Text: value };
  if (field === 'dim2') return { ...draft, dim2Text: value };
  return { ...draft, rateText: value };
}

function defaultValueForField(field: LineNumericField): string {
  if (field === 'box') return '1';
  if (field === 'dim1' || field === 'dim2') return '';
  return '0.0';
}

function fieldDisplayLabel(field: LineNumericField): string {
  if (field === 'box') return 'Box / Bag';
  if (field === 'dim1') return 'Packing Size';
  if (field === 'dim2') return 'Unit';
  return 'Rate';
}

function maxDecimalsForField(field: LineNumericField): number {
  if (field === 'dim1' || field === 'dim2') return 0;
  return 2;
}

function LineItemModalContent({
  draft,
  txVouchers,
  openingStockByKey = {},
  onChangeDraft,
  onOpenProductPicker,
  onCancel,
  onRequestRemove,
  onCommitLine,
}: Omit<LineItemModalProps, 'visible'>) {
  const [activeField, setActiveField] = useState<LineNumericField>('dim1');
  const [replaceOnKey, setReplaceOnKey] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const calculation = useMemo(
    () =>
      evaluatePackedLineItemDraft({
        productId: draft.product?.id ?? null,
        boxText: draft.boxText,
        dim1Text: draft.dim1Text,
        dim2Text: draft.dim2Text,
        rateText: draft.rateText,
      }),
    [draft.product, draft.boxText, draft.dim1Text, draft.dim2Text, draft.rateText],
  );

  const availableBoxes = useMemo(
    () =>
      getAvailableBoxesForProductSize(
        txVouchers,
        draft.product?.id ?? null,
        draft.dim1Text,
        openingStockByKey,
      ),
    [txVouchers, draft.product, draft.dim1Text, openingStockByKey],
  );

  const focusField = (nextField: LineNumericField) => {
    setActiveField(nextField);
    setReplaceOnKey(nextField === 'box' || nextField === 'rate');
    setValidationError(null);
  };

  const handleDigitOrDot = (token: string) => {
    setValidationError(null);
    const isDim = activeField === 'dim1' || activeField === 'dim2';
    if (isDim && token === '.') {
      return;
    }

    const current = getFieldValue(draft, activeField);
    const maxDecimals = maxDecimalsForField(activeField);

    let next: string;
    if (isDim) {
      if (current.length >= 6) return;
      next = `${current}${token}`;
    } else if (replaceOnKey) {
      next = token === '.' ? '0.' : token;
      setReplaceOnKey(false);
    } else {
      if (token === '.' && current.includes('.')) {
        return;
      }
      if (current === '0' && token !== '.') {
        next = token;
      } else {
        const candidate = `${current}${token}`;
        const [, frac = ''] = candidate.split('.');
        if (frac.length > maxDecimals) {
          return;
        }
        next = candidate;
      }
    }
    onChangeDraft(setFieldValue(draft, activeField, next));
  };

  const handleBackspace = () => {
    setValidationError(null);
    setReplaceOnKey(false);
    const current = getFieldValue(draft, activeField);
    const isDim = activeField === 'dim1' || activeField === 'dim2';
    if (isDim) {
      onChangeDraft(setFieldValue(draft, activeField, current.slice(0, -1)));
      return;
    }
    if (current.length <= 1) {
      onChangeDraft(setFieldValue(draft, activeField, '0'));
      setReplaceOnKey(true);
      return;
    }
    onChangeDraft(setFieldValue(draft, activeField, current.slice(0, -1)));
  };

  const handleClearField = () => {
    setValidationError(null);
    setReplaceOnKey(activeField === 'box' || activeField === 'rate');
    onChangeDraft(setFieldValue(draft, activeField, defaultValueForField(activeField)));
  };

  const commitIfValid = () => {
    if (
      !calculation.valid ||
      !draft.product ||
      calculation.packDim1 === null ||
      calculation.packDim2 === null
    ) {
      setValidationError(calculation.error ?? 'Complete all required line fields.');
      return;
    }
    const id = draft.editingLineId ?? `line-${Date.now()}-${Math.round(Math.random() * 1000)}`;
    onCommitLine({
      id,
      productId: draft.product.id,
      productName: draft.product.description,
      shortCode: draft.product.shortCode,
      uom: draft.product.uom,
      boxScaled: calculation.boxScaled,
      packDim1: calculation.packDim1,
      packDim2: calculation.packDim2,
      qtyScaled: calculation.qtyScaled,
      ratePaise: calculation.ratePaise,
      unitsScaled: calculation.unitsScaled,
      amountPaise: calculation.amountPaise,
    });
  };

  const handleDone = () => {
    if (activeField === 'dim1') {
      if (parsePackingDimension(draft.dim1Text) === null) {
        setValidationError('Enter a positive whole number for Packing Size.');
        return;
      }
      focusField('dim2');
      return;
    }
    if (activeField === 'dim2') {
      if (parsePackingDimension(draft.dim2Text) === null) {
        setValidationError('Enter a positive whole number for Unit.');
        return;
      }
      focusField('rate');
      return;
    }
    commitIfValid();
  };

  const handleEnterAdvance = () => {
    if (activeField === 'box') {
      focusField('dim1');
      return;
    }
    if (activeField === 'dim1') {
      focusField('dim2');
      return;
    }
    if (activeField === 'dim2') {
      if (parsePackingDimension(draft.dim2Text) === null) {
        setValidationError('Enter a positive whole number for Unit.');
        return;
      }
      focusField('rate');
      return;
    }
    commitIfValid();
  };

  const activeText = getFieldValue(draft, activeField);

  return (
    <Pressable style={styles.backdrop} onPress={onCancel}>
      <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {/* Header Row */}
          <View style={styles.headerRow}>
            <Text style={styles.title}>
              {draft.editingLineId ? 'Edit Item' : 'Add Item'}
            </Text>
            <View style={styles.headerActions}>
              {draft.editingLineId && onRequestRemove ? (
                <Pressable
                  onPress={onRequestRemove}
                  accessibilityRole="button"
                  accessibilityLabel="Remove line item"
                  style={({ pressed }) => [styles.removeBtn, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.removeBtnText}>Remove</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel="Cancel line item"
                style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>

          {/* Product Trigger: Click for Product */}
          <Pressable
            onPress={() => {
              setValidationError(null);
              onOpenProductPicker();
            }}
            accessibilityRole="button"
            accessibilityLabel="Click for Product"
            style={({ pressed }) => [
              styles.productBtn,
              pressed && { opacity: 0.88 },
            ]}>
            <View style={styles.productTextWrap}>
              <Text
                style={
                  draft.product ? styles.productSelectedText : styles.productPlaceholder
                }
                numberOfLines={2}>
                {draft.product ? draft.product.description : 'Click for Product'}
              </Text>
              {draft.product ? (
                <Text style={styles.productMeta}>
                  #{draft.product.shortCode}
                  {draft.product.uom ? ` • ${draft.product.uom}` : ''}
                </Text>
              ) : null}
            </View>
            {availableBoxes !== null ? (
              <Text
                accessibilityLabel={`${availableBoxes} boxes available`}
                style={styles.stockCountText}>
                {availableBoxes}
              </Text>
            ) : null}
            <Text style={styles.productChevron}>›</Text>
          </Pressable>

          {/* Box / Bag | Packing Size × Unit | Rate Selector Row */}
          <View style={styles.fieldsRow}>
            <Pressable
              onPress={() => focusField('box')}
              accessibilityRole="button"
              accessibilityLabel="Box / Bag"
              style={[
                styles.fieldCard,
                styles.boxCard,
                activeField === 'box' && styles.fieldCardActive,
              ]}>
              <Text style={styles.fieldLabel}>Box / Bag</Text>
              <Text style={styles.fieldValue} numberOfLines={1}>
                {draft.boxText || '0'}
              </Text>
            </Pressable>

            <View style={[styles.fieldCard, styles.packingCard]}>
              <View style={styles.packingInputsRow}>
                <View style={styles.dimCol}>
                  <Text style={styles.fieldLabel}>Packing Size</Text>
                  <Pressable
                    onPress={() => focusField('dim1')}
                    accessibilityRole="button"
                    accessibilityLabel="Packing Size"
                    style={[
                      styles.dimBox,
                      activeField === 'dim1' && styles.dimBoxActive,
                    ]}>
                    <Text
                      style={
                        draft.dim1Text ? styles.dimBoxText : styles.dimBoxPlaceholder
                      }
                      numberOfLines={1}>
                      {draft.dim1Text || '___'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={styles.packingMultiply}>×</Text>
                <View style={styles.dimCol}>
                  <Text style={styles.fieldLabel}>Unit</Text>
                  <Pressable
                    onPress={() => focusField('dim2')}
                    accessibilityRole="button"
                    accessibilityLabel="Unit"
                    style={[
                      styles.dimBox,
                      activeField === 'dim2' && styles.dimBoxActive,
                    ]}>
                    <Text
                      style={
                        draft.dim2Text ? styles.dimBoxText : styles.dimBoxPlaceholder
                      }
                      numberOfLines={1}>
                      {draft.dim2Text || '___'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <Pressable
              onPress={() => focusField('rate')}
              accessibilityRole="button"
              accessibilityLabel="Rate"
              style={[
                styles.fieldCard,
                styles.rateCard,
                activeField === 'rate' && styles.fieldCardActive,
              ]}>
              <Text style={styles.fieldLabel}>Rate</Text>
              <Text style={styles.fieldValue} numberOfLines={1}>
                {draft.rateText || '0'}
              </Text>
            </Pressable>
          </View>

          {/* Amount Display & Active Entry Bar */}
          <View style={styles.amountSummaryBar}>
            <View style={styles.activeEntryGroup}>
              <Text style={styles.activeEntryLabel}>
                {fieldDisplayLabel(activeField)}:
              </Text>
              <Text style={styles.activeEntryValue}>{activeText || '0'}</Text>
              <Pressable
                onPress={handleBackspace}
                accessibilityRole="button"
                accessibilityLabel="Backspace"
                style={({ pressed }) => [styles.backspaceBtn, pressed && { opacity: 0.85 }]}>
                <Text style={styles.backspaceText}>⌫</Text>
              </Pressable>
            </View>
            <View style={styles.amountBox}>
              <Text style={styles.amountLabel}>Amount</Text>
              <Text style={styles.amountValue}>
                {formatPaiseFixed2(calculation.amountPaise)}
              </Text>
            </View>
          </View>

          <Text style={styles.assumptionNote}>
            Amount = Box / Bag × Unit × Rate, rounded half-up per line.
          </Text>

          {validationError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{validationError}</Text>
            </View>
          ) : null}

          {/* Custom 4x4 Numeric Calculator Keypad */}
          <View style={styles.keypadContainer}>
            <View style={styles.keypadLeft}>
              {[
                ['7', '8', '9'],
                ['4', '5', '6'],
                ['1', '2', '3'],
                ['', '0', '.'],
              ].map((row, rIdx) => (
                <View key={rIdx} style={styles.keypadRow}>
                  {row.map((keyLabel, cIdx) => {
                    if (keyLabel === '') {
                      return <View key={`blank-${cIdx}`} style={styles.digitKeySpacer} />;
                    }
                    return (
                      <Pressable
                        key={keyLabel}
                        onPress={() => handleDigitOrDot(keyLabel)}
                        accessibilityRole="button"
                        accessibilityLabel={`Keypad ${keyLabel}`}
                        style={({ pressed }) => [
                          styles.digitKey,
                          pressed && styles.keyPressed,
                        ]}>
                        <Text style={styles.digitKeyText}>{keyLabel}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            <View style={styles.keypadRight}>
              <Pressable
                onPress={handleClearField}
                accessibilityRole="button"
                accessibilityLabel="Clear field"
                style={({ pressed }) => [styles.actionKeyCircle, pressed && { opacity: 0.85 }]}>
                <Text style={styles.actionKeyText}>C</Text>
              </Pressable>
              <Pressable
                onPress={handleDone}
                accessibilityRole="button"
                accessibilityLabel="Done"
                style={({ pressed }) => [styles.actionKeyDone, pressed && { opacity: 0.88 }]}>
                <Text style={styles.actionKeyText}>Done</Text>
              </Pressable>
              <Pressable
                onPress={handleEnterAdvance}
                accessibilityRole="button"
                accessibilityLabel="Next or Enter"
                style={({ pressed }) => [styles.actionKeyEnter, pressed && { opacity: 0.88 }]}>
                <Text style={styles.enterArrowText}>↵</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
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
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '95%',
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 12,
  },
  scrollContent: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  removeBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: LedgerColors.error,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    color: LedgerColors.inkPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  productBtn: {
    minHeight: 54,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  productTextWrap: {
    flex: 1,
  },
  productSelectedText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  productPlaceholder: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
  },
  productMeta: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  productChevron: {
    fontSize: 22,
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
  },
  stockCountText: {
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
    marginRight: 2,
  },
  fieldsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  fieldCard: {
    flex: 1,
    minHeight: 60,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'space-between',
  },
  boxCard: {
    flex: 0.78,
  },
  packingCard: {
    flex: 1.48,
  },
  rateCard: {
    flex: 0.94,
  },
  packingInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dimCol: {
    flex: 1,
    gap: 2,
    alignItems: 'center',
  },
  dimBox: {
    width: '100%',
    minHeight: 28,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.canvasSurface,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  dimBoxActive: {
    backgroundColor: LedgerColors.totalHighlight,
    borderWidth: 2,
    borderColor: LedgerColors.inkPrimary,
  },
  dimBoxText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  dimBoxPlaceholder: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
  },
  packingMultiply: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  fieldCardActive: {
    backgroundColor: LedgerColors.totalHighlight,
    borderWidth: 2,
    borderColor: LedgerColors.inkPrimary,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  fieldValue: {
    fontSize: 17,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  amountSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  activeEntryGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeEntryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  activeEntryValue: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  backspaceBtn: {
    minWidth: 38,
    height: 32,
    borderRadius: 8,
    backgroundColor: LedgerColors.error,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  backspaceText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  amountBox: {
    alignItems: 'flex-end',
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: LedgerColors.dividerHairline,
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  amountValue: {
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  assumptionNote: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  errorBanner: {
    backgroundColor: '#FBEAEA',
    borderWidth: 1,
    borderColor: LedgerColors.error,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.error,
  },
  keypadContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  keypadLeft: {
    flex: 3,
    gap: 8,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  digitKeySpacer: {
    flex: 1,
    height: 48,
  },
  digitKey: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyPressed: {
    backgroundColor: LedgerColors.rowPressed,
  },
  digitKeyText: {
    fontSize: 21,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  keypadRight: {
    flex: 1,
    gap: 8,
  },
  actionKeyCircle: {
    height: 48,
    borderRadius: 24,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionKeyDone: {
    height: 48,
    borderRadius: 12,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionKeyEnter: {
    flex: 1,
    minHeight: 104,
    borderRadius: 12,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionKeyText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  enterArrowText: {
    fontSize: 22,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
});
