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
  evaluateCashBankLineDraft,
  formatM07BalanceDisplay,
  getPreviewAccountBalancePaise,
} from '../receiptPayment';
import { formatPaiseFixed2 } from '../salesPurchase';
import { LedgerColors, LedgerMetrics } from '../theme';
import type {
  AccountRecord,
  CashBankLineItem,
  VoucherEntry,
} from '../types';

export interface CashBankLineDraft {
  editingLineId: string | null;
  account: AccountRecord | null;
  amountText: string;
}

interface CashBankLineItemModalProps {
  visible: boolean;
  draft: CashBankLineDraft;
  statementVouchers: VoucherEntry[];
  onChangeDraft: (next: CashBankLineDraft) => void;
  onOpenAccountPicker: () => void;
  onOpenStatement: (account: AccountRecord) => void;
  onCancel: () => void;
  onRequestRemove?: () => void;
  onCommitLine: (line: CashBankLineItem) => void;
}

/**
 * M-07 Receipt / Payment Line-Item Modal + Custom Numeric Keypad.
 * Includes Click for Account, Amount (.00), Balance display, Statement link,
 * Cancel, confirmed Remove, and inline positive-amount validation.
 */
export function CashBankLineItemModal({
  visible,
  draft,
  statementVouchers,
  onChangeDraft,
  onOpenAccountPicker,
  onOpenStatement,
  onCancel,
  onRequestRemove,
  onCommitLine,
}: CashBankLineItemModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent>
      {visible ? (
        <CashBankLineItemContent
          draft={draft}
          statementVouchers={statementVouchers}
          onChangeDraft={onChangeDraft}
          onOpenAccountPicker={onOpenAccountPicker}
          onOpenStatement={onOpenStatement}
          onCancel={onCancel}
          onRequestRemove={onRequestRemove}
          onCommitLine={onCommitLine}
        />
      ) : null}
    </Modal>
  );
}

function CashBankLineItemContent({
  draft,
  statementVouchers,
  onChangeDraft,
  onOpenAccountPicker,
  onOpenStatement,
  onCancel,
  onRequestRemove,
  onCommitLine,
}: Omit<CashBankLineItemModalProps, 'visible'>) {
  const [replaceOnKey, setReplaceOnKey] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const evaluation = useMemo(
    () =>
      evaluateCashBankLineDraft({
        accountId: draft.account?.id ?? null,
        amountText: draft.amountText,
      }),
    [draft.account, draft.amountText],
  );

  const accountBalancePaise = useMemo(
    () => getPreviewAccountBalancePaise(draft.account, statementVouchers),
    [draft.account, statementVouchers],
  );

  const handleDigitOrDot = (token: string) => {
    setValidationError(null);
    const current = draft.amountText;
    let next: string;
    if (replaceOnKey) {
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
        if (frac.length > 2) {
          return;
        }
        next = candidate;
      }
    }
    onChangeDraft({ ...draft, amountText: next });
  };

  const handleBackspace = () => {
    setValidationError(null);
    setReplaceOnKey(false);
    const current = draft.amountText;
    if (current.length <= 1) {
      onChangeDraft({ ...draft, amountText: '.00' });
      setReplaceOnKey(true);
      return;
    }
    onChangeDraft({ ...draft, amountText: current.slice(0, -1) });
  };

  const handleClear = () => {
    setValidationError(null);
    setReplaceOnKey(true);
    onChangeDraft({ ...draft, amountText: '.00' });
  };

  const handleDone = () => {
    if (!evaluation.valid || !draft.account) {
      setValidationError(evaluation.error ?? 'Complete all required line fields.');
      return;
    }
    const id = draft.editingLineId ?? `cb-line-${Date.now()}-${Math.round(Math.random() * 1000)}`;
    onCommitLine({
      id,
      accountId: draft.account.id,
      accountName: draft.account.name,
      amountPaise: evaluation.amountPaise,
    });
  };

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
              {draft.editingLineId ? 'Edit Account Line' : 'Add Account Line'}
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

          {/* Click for Account */}
          <Pressable
            onPress={() => {
              setValidationError(null);
              onOpenAccountPicker();
            }}
            accessibilityRole="button"
            accessibilityLabel="Click for Account"
            style={({ pressed }) => [styles.accountBtn, pressed && { opacity: 0.88 }]}>
            <View style={styles.accountTextWrap}>
              <Text
                style={
                  draft.account ? styles.accountSelectedText : styles.accountPlaceholder
                }
                numberOfLines={2}>
                {draft.account ? draft.account.name : 'Click for Account'}
              </Text>
              {draft.account ? (
                <Text style={styles.accountMeta}>{draft.account.group}</Text>
              ) : null}
            </View>
            <Text style={styles.accountChevron}>›</Text>
          </Pressable>

          {/* Balance & Statement Shortcut Row */}
          <View style={styles.balanceRow}>
            <View style={styles.balanceTextWrap}>
              <Text style={styles.balanceLabel}>Balance</Text>
              <Text style={styles.balanceValue}>
                {formatM07BalanceDisplay(accountBalancePaise)}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                if (!draft.account) {
                  setValidationError('Select an account first to view its statement.');
                  return;
                }
                onOpenStatement(draft.account);
              }}
              accessibilityRole="button"
              accessibilityLabel="Statement"
              style={({ pressed }) => [styles.statementBtn, pressed && { opacity: 0.88 }]}>
              <Text style={styles.statementBtnText}>Statement</Text>
            </Pressable>
          </View>

          {/* Amount Display Bar */}
          <View style={styles.amountBar}>
            <View style={styles.activeEntryGroup}>
              <Text style={styles.amountLabel}>Amount:</Text>
              <Text style={styles.amountInputText}>{draft.amountText || '.00'}</Text>
              <Pressable
                onPress={handleBackspace}
                accessibilityRole="button"
                accessibilityLabel="Backspace"
                style={({ pressed }) => [styles.backspaceBtn, pressed && { opacity: 0.85 }]}>
                <Text style={styles.backspaceText}>⌫</Text>
              </Pressable>
            </View>
            <View style={styles.parsedAmountBox}>
              <Text style={styles.parsedLabel}>Line Total</Text>
              <Text style={styles.parsedValue}>
                ₹ {formatPaiseFixed2(evaluation.amountPaise)}
              </Text>
            </View>
          </View>

          {validationError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{validationError}</Text>
            </View>
          ) : null}

          {/* Custom 4x4 Numeric Keypad */}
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
                onPress={handleClear}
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
                onPress={handleDone}
                accessibilityRole="button"
                accessibilityLabel="Enter"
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
  accountBtn: {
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
  accountTextWrap: {
    flex: 1,
  },
  accountSelectedText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  accountPlaceholder: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
  },
  accountMeta: {
    fontSize: 11,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  accountChevron: {
    fontSize: 22,
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  balanceTextWrap: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.error,
  },
  balanceValue: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.error,
    fontVariant: ['tabular-nums'],
  },
  statementBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statementBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  amountBar: {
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
  amountLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  amountInputText: {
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
  parsedAmountBox: {
    alignItems: 'flex-end',
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: LedgerColors.dividerHairline,
  },
  parsedLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  parsedValue: {
    fontSize: 16,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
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
