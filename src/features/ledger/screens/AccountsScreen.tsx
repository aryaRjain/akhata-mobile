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
import { AccountPickerModal } from '../components/AccountPickerModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { FormBottomBar } from '../components/FormBottomBar';
import { BackArrowIcon, ChevronDownIcon } from '../components/LedgerIcons';
import {
  MasterListPickerModal,
  type MasterPickerOption,
} from '../components/MasterListPickerModal';
import { NoticeModal } from '../components/NoticeModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import {
  formatPaiseForInput,
  isAccountLinkedToVouchers,
  resolveListPickAction,
} from '../masterData';
import { LedgerColors, LedgerMetrics } from '../theme';
import {
  ACCOUNT_GROUPS,
  type AccountGroup,
  type AccountRecord,
  type BalanceSide,
} from '../types';

interface AccountDraftState {
  editingId: string | null;
  name: string;
  nickName: string;
  phoneNumbers: string[];
  gstNumber: string;
  group: AccountGroup | null;
  openingBalanceText: string;
  openingSide: BalanceSide;
  isFavorite: boolean;
}

function emptyAccountDraft(): AccountDraftState {
  return {
    editingId: null,
    name: '',
    nickName: '',
    phoneNumbers: [''],
    gstNumber: '',
    group: null,
    openingBalanceText: '0',
    openingSide: 'Dr',
    isFavorite: false,
  };
}

function recordToAccountDraft(acc: AccountRecord): AccountDraftState {
  const phones = acc.phoneNumbers.length > 0 ? [...acc.phoneNumbers] : [''];
  const side: BalanceSide = acc.openingBalancePaise < 0 ? 'Cr' : 'Dr';
  return {
    editingId: acc.id,
    name: acc.name,
    nickName: acc.nickName,
    phoneNumbers: phones,
    gstNumber: acc.gstNumber,
    group: acc.group,
    openingBalanceText: formatPaiseForInput(acc.openingBalancePaise, '0'),
    openingSide: side,
    isFavorite: acc.isFavorite,
  };
}

function accountDraftsEqual(a: AccountDraftState, b: AccountDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.name === b.name &&
    a.nickName === b.nickName &&
    a.gstNumber === b.gstNumber &&
    a.group === b.group &&
    a.openingBalanceText === b.openingBalanceText &&
    a.openingSide === b.openingSide &&
    a.isFavorite === b.isFavorite &&
    a.phoneNumbers.length === b.phoneNumbers.length &&
    a.phoneNumbers.every((p, idx) => p === b.phoneNumbers[idx])
  );
}

export function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const params = useLocalSearchParams<{
    selectForReport?: string;
    returnTarget?: string;
    slot?: string;
    defaultGroup?: string;
  }>();
  const isSelectForReport = params.selectForReport === '1';
  const txReturnTarget =
    params.returnTarget === 'sales' ||
    params.returnTarget === 'purchase' ||
    params.returnTarget === 'receipts' ||
    params.returnTarget === 'payments' ||
    params.returnTarget === 'jv' ||
    params.returnTarget === 'uchlak'
      ? params.returnTarget
      : null;
  const txReturnSlot: 'header' | 'line' =
    params.slot === 'header' ? 'header' : 'line';

  const {
    accounts,
    vouchers,
    txVouchers,
    cashBankVouchers,
    jvVouchers,
    uchlakVouchers,
    saveAccount,
    deleteAccount,
    setPendingAccountReturn,
  } = useLedgerState();

  const initialGroup =
    params.defaultGroup === 'Bank & Cash A/c.' ? 'Bank & Cash A/c.' : null;
  const [draft, setDraft] = useState<AccountDraftState>(() => ({
    ...emptyAccountDraft(),
    group: initialGroup,
  }));
  const [baseline, setBaseline] = useState<AccountDraftState>(() => ({
    ...emptyAccountDraft(),
    group: initialGroup,
  }));

  const [listModalOpen, setListModalOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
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
    () => !accountDraftsEqual(draft, baseline),
    [draft, baseline],
  );

  const groupOptions = useMemo<MasterPickerOption[]>(
    () =>
      ACCOUNT_GROUPS.map((grp) => ({
        id: grp,
        title: grp,
      })),
    [],
  );

  const applyNewDraft = useCallback(() => {
    const clean = emptyAccountDraft();
    setDraft(clean);
    setBaseline(clean);
    setStatusBanner(null);
  }, []);

  const applyRecordDraft = useCallback((acc: AccountRecord) => {
    const loaded = recordToAccountDraft(acc);
    setDraft(loaded);
    setBaseline(loaded);
    setStatusBanner(null);
  }, []);

  const hasOpenModal = Boolean(notice || confirmState || groupModalOpen || listModalOpen);

  const navigationGuard = useUnsavedNavigationGuard({
    isDirty,
    hasOpenModal,
    fallbackHref: isSelectForReport
      ? '/reports/ledger'
      : txReturnTarget === 'sales'
        ? '/transactions/sales'
        : txReturnTarget === 'purchase'
          ? '/transactions/purchase'
          : txReturnTarget === 'receipts'
            ? '/transactions/receipts'
            : txReturnTarget === 'payments'
              ? '/transactions/payments'
              : txReturnTarget === 'jv'
                ? '/transactions/jv'
                : txReturnTarget === 'uchlak'
                  ? '/transactions/uchlak'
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
      if (groupModalOpen) {
        setGroupModalOpen(false);
        return;
      }
      if (listModalOpen) {
        setListModalOpen(false);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Changes',
        message: 'Discard unsaved changes to this account?',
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
        title: 'Start New Account?',
        message: 'Discard your unsaved changes and start a blank account?',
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

  const handleSelectAccountFromList = (acc: AccountRecord) => {
    setListModalOpen(false);
    const action = resolveListPickAction(draft.editingId, acc.id, isDirty);
    if (action === 'keep-current-draft') {
      return;
    }
    if (action === 'confirm-discard') {
      setConfirmState({
        title: 'Discard Unsaved Changes?',
        message: `Load "${acc.name}" and discard your current unsaved edits?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Load Account',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          applyRecordDraft(acc);
        },
      });
      return;
    }
    applyRecordDraft(acc);
  };

  const handleDeletePress = () => {
    if (!draft.editingId) {
      setNotice({
        title: 'Delete Account',
        message: 'Select an existing account from List before deleting.',
      });
      return;
    }
    const targetId = draft.editingId;
    const targetName = draft.name.trim() || 'this account';
    if (
      isAccountLinkedToVouchers(
        targetId,
        vouchers,
        txVouchers,
        cashBankVouchers,
        jvVouchers,
        uchlakVouchers,
      )
    ) {
      setNotice({
        title: 'Cannot Delete Account',
        message:
          'This account has linked voucher entries in the preview and cannot be deleted.',
      });
      return;
    }
    setConfirmState({
      title: 'Delete Account?',
      message: `Remove "${targetName}" from the preview account list?`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteAccount(targetId);
        if (!res.ok) {
          setNotice({ title: 'Delete Account', message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted "${targetName}"`);
      },
    });
  };

  const handleSavePress = async () => {
    const res = await saveAccount(
      {
        id: draft.editingId,
        name: draft.name,
        nickName: draft.nickName,
        phoneNumbers: draft.phoneNumbers,
        gstNumber: draft.gstNumber,
        group: draft.group,
        openingBalanceText: draft.openingBalanceText,
        openingSide: draft.openingSide,
        isFavorite: draft.isFavorite,
      },
      { selectAfterSave: isSelectForReport },
    );

    if (!res.ok) {
      setNotice({ title: 'Cannot Save Account', message: res.error });
      return;
    }

    if (isSelectForReport) {
      const savedDraft = recordToAccountDraft(res.record);
      setDraft(savedDraft);
      setBaseline(savedDraft);
      navigationGuard.allowImmediateExit();
      return;
    }

    if (txReturnTarget) {
      const savedDraft = recordToAccountDraft(res.record);
      setDraft(savedDraft);
      setBaseline(savedDraft);
      setPendingAccountReturn({
        target: txReturnTarget,
        slot: txReturnSlot,
        account: res.record,
      });
      navigationGuard.allowImmediateExit();
      return;
    }

    const savedDraft = recordToAccountDraft(res.record);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    setStatusBanner(`Saved "${res.record.name}"`);
  };

  const handleAddPhone = () => {
    setStatusBanner(null);
    setDraft((prev) => ({
      ...prev,
      phoneNumbers: [...prev.phoneNumbers, ''],
    }));
  };

  const handlePhoneChange = (idx: number, text: string) => {
    setStatusBanner(null);
    setDraft((prev) => ({
      ...prev,
      phoneNumbers: prev.phoneNumbers.map((p, i) => (i === idx ? text : p)),
    }));
  };

  const handleRemovePhone = (idx: number) => {
    setStatusBanner(null);
    setDraft((prev) => {
      if (prev.phoneNumbers.length <= 1) {
        return { ...prev, phoneNumbers: [''] };
      }
      return {
        ...prev,
        phoneNumbers: prev.phoneNumbers.filter((_, i) => i !== idx),
      };
    });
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
          <Text style={styles.headerTitle}>Accounts</Text>
          <Text style={styles.headerSubtitle}>
            {isSelectForReport
              ? 'Save to select this account for report'
              : txReturnTarget
                ? `Save to select account for ${txReturnTarget}`
                : draft.editingId
                  ? 'Editing saved account'
                  : 'New account'}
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

        <Text style={styles.fieldLabel}>Name *</Text>
        <TextInput
          value={draft.name}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, name: text }));
          }}
          placeholder="Name"
          placeholderTextColor={LedgerColors.inkSecondary}
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Nick Name</Text>
        <TextInput
          value={draft.nickName}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, nickName: text }));
          }}
          placeholder="Nick Name"
          placeholderTextColor={LedgerColors.inkSecondary}
          style={styles.textInput}
        />

        <View style={styles.phoneHeaderRow}>
          <Text style={styles.fieldLabelNoTop}>Phone Numbers</Text>
          <Pressable
            onPress={handleAddPhone}
            accessibilityRole="button"
            accessibilityLabel="Add Phone"
            style={({ pressed }) => [styles.addPhoneBtn, pressed && { opacity: 0.88 }]}>
            <Text style={styles.addPhoneBtnText}>+ Add Phone</Text>
          </Pressable>
        </View>

        <View style={styles.phoneList}>
          {draft.phoneNumbers.map((phone, idx) => (
            <View key={idx} style={styles.phoneRow}>
              <TextInput
                value={phone}
                onChangeText={(text) => handlePhoneChange(idx, text)}
                placeholder={`Phone Number ${idx + 1}`}
                placeholderTextColor={LedgerColors.inkSecondary}
                keyboardType="phone-pad"
                style={styles.phoneInput}
              />
              {draft.phoneNumbers.length > 1 || phone.length > 0 ? (
                <Pressable
                  onPress={() => handleRemovePhone(idx)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove phone ${idx + 1}`}
                  style={styles.removePhoneBtn}>
                  <Text style={styles.removePhoneText}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>

        <Text style={styles.fieldLabel}>GST #</Text>
        <TextInput
          value={draft.gstNumber}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, gstNumber: text.toUpperCase() }));
          }}
          placeholder="GST #"
          placeholderTextColor={LedgerColors.inkSecondary}
          autoCapitalize="characters"
          maxLength={15}
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Select Group *</Text>
        <View style={styles.selectorWrapper}>
          <Pressable
            onPress={() => setGroupModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Select Group"
            style={({ pressed }) => [styles.selectorBtn, pressed && { opacity: 0.9 }]}>
            <Text
              style={[
                styles.selectorText,
                !draft.group && styles.selectorPlaceholder,
              ]}>
              {draft.group ?? 'Select Group'}
            </Text>
            <ChevronDownIcon />
          </Pressable>
          {draft.group ? (
            <Pressable
              onPress={() => {
                setStatusBanner(null);
                setDraft((prev) => ({ ...prev, group: null }));
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear Group"
              style={styles.clearButton}>
              <Text style={styles.clearButtonText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>Opening Balance</Text>
        <View style={styles.openingRow}>
          <TextInput
            value={draft.openingBalanceText}
            onChangeText={(text) => {
              setStatusBanner(null);
              setDraft((prev) => ({ ...prev, openingBalanceText: text }));
            }}
            placeholder="0"
            placeholderTextColor={LedgerColors.inkSecondary}
            keyboardType="decimal-pad"
            style={styles.openingInput}
          />
          <View style={styles.drCrSwitch}>
            {(['Dr', 'Cr'] as const).map((side) => {
              const active = draft.openingSide === side;
              return (
                <Pressable
                  key={side}
                  onPress={() => {
                    setStatusBanner(null);
                    setDraft((prev) => ({ ...prev, openingSide: side }));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Opening side ${side}`}
                  style={[styles.drCrBtn, active && styles.drCrBtnActive]}>
                  <Text
                    style={[
                      styles.drCrText,
                      active && styles.drCrTextActive,
                    ]}>
                    {side}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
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

      <AccountPickerModal
        visible={listModalOpen}
        accounts={accounts}
        onClose={() => setListModalOpen(false)}
        onSelect={handleSelectAccountFromList}
        onNewLedgerPress={() => {
          setListModalOpen(false);
          handleNewPress();
        }}
      />

      <MasterListPickerModal
        visible={groupModalOpen}
        title="Select Group"
        searchPlaceholder="Search Account Group"
        options={groupOptions}
        selectedId={draft.group}
        onClose={() => setGroupModalOpen(false)}
        onSelect={(option) => {
          setStatusBanner(null);
          setDraft((prev) => ({
            ...prev,
            group: option.id as AccountGroup,
          }));
          setGroupModalOpen(false);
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
  fieldLabelNoTop: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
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
  phoneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 6,
  },
  addPhoneBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhoneBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  phoneList: {
    gap: 8,
  },
  phoneRow: {
    height: LedgerMetrics.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 14,
    paddingRight: 4,
  },
  phoneInput: {
    flex: 1,
    fontSize: 16,
    color: LedgerColors.inkPrimary,
  },
  removePhoneBtn: {
    width: LedgerMetrics.clearHitSize,
    height: LedgerMetrics.inputHeight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removePhoneText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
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
  openingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  openingInput: {
    flex: 1,
    height: LedgerMetrics.inputHeight,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 14,
    fontSize: 16,
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  drCrSwitch: {
    height: LedgerMetrics.inputHeight,
    flexDirection: 'row',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    padding: 4,
    gap: 4,
  },
  drCrBtn: {
    minWidth: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
  },
  drCrBtnActive: {
    backgroundColor: LedgerColors.selection,
  },
  drCrText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  drCrTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
});
