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
import { AkhataSwitch } from '../components/AkhataSwitch';
import { ConfirmModal } from '../components/ConfirmModal';
import { FormBottomBar } from '../components/FormBottomBar';
import { BackArrowIcon } from '../components/LedgerIcons';
import {
  MasterListPickerModal,
  type MasterPickerOption,
} from '../components/MasterListPickerModal';
import { NoticeModal } from '../components/NoticeModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { filterEmployees, resolveListPickAction } from '../masterData';
import { LedgerColors, LedgerMetrics } from '../theme';
import {
  EMPLOYEE_RIGHTS,
  type EmployeeRecord,
  type EmployeeRightCode,
} from '../types';

interface EmployeeDraftState {
  editingId: string | null;
  name: string;
  mobileNumber: string;
  isAdmin: boolean;
  isActive: boolean;
  allowUpdate: boolean;
  noOfDaysText: string;
  rights: EmployeeRightCode[];
}

function emptyEmployeeDraft(): EmployeeDraftState {
  return {
    editingId: null,
    name: '',
    mobileNumber: '',
    isAdmin: false,
    isActive: true,
    allowUpdate: false,
    noOfDaysText: '999',
    rights: [],
  };
}

function recordToEmployeeDraft(emp: EmployeeRecord): EmployeeDraftState {
  return {
    editingId: emp.id,
    name: emp.name,
    mobileNumber: emp.mobileNumber,
    isAdmin: emp.isAdmin,
    isActive: emp.isActive,
    allowUpdate: emp.allowUpdate,
    noOfDaysText: `${emp.noOfDays}`,
    rights: [...emp.rights],
  };
}

function draftsEqual(a: EmployeeDraftState, b: EmployeeDraftState): boolean {
  return (
    a.editingId === b.editingId &&
    a.name === b.name &&
    a.mobileNumber === b.mobileNumber &&
    a.isAdmin === b.isAdmin &&
    a.isActive === b.isActive &&
    a.allowUpdate === b.allowUpdate &&
    a.noOfDaysText === b.noOfDaysText &&
    a.rights.length === b.rights.length &&
    a.rights.every((r, idx) => r === b.rights[idx])
  );
}

export function EmployeeScreen() {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const { employees, saveEmployee, deleteEmployee } = useLedgerState();

  const [draft, setDraft] = useState<EmployeeDraftState>(emptyEmployeeDraft);
  const [baseline, setBaseline] = useState<EmployeeDraftState>(emptyEmployeeDraft);
  // Transient masked password field only — never persisted, stored, or logged
  const [passwordInput, setPasswordInput] = useState('');

  const [listModalOpen, setListModalOpen] = useState(false);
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
    () => !draftsEqual(draft, baseline) || passwordInput.length > 0,
    [draft, baseline, passwordInput],
  );

  const employeeOptions = useMemo<MasterPickerOption[]>(
    () =>
      filterEmployees(employees, '').map((emp) => ({
        id: emp.id,
        title: emp.name,
        subtitle: emp.mobileNumber ? `Mobile: ${emp.mobileNumber}` : 'No mobile number',
        badge: emp.isActive ? (emp.isAdmin ? 'Admin' : 'Active') : 'Inactive',
      })),
    [employees],
  );

  const clearStatus = () => setStatusBanner(null);

  const applyNewDraft = useCallback(() => {
    const clean = emptyEmployeeDraft();
    setDraft(clean);
    setBaseline(clean);
    setPasswordInput('');
    setStatusBanner(null);
  }, []);

  const applyRecordDraft = useCallback((emp: EmployeeRecord) => {
    const loaded = recordToEmployeeDraft(emp);
    setDraft(loaded);
    setBaseline(loaded);
    setPasswordInput('');
    setStatusBanner(null);
  }, []);

  const clearSensitiveFields = useCallback(() => {
    setPasswordInput('');
  }, []);

  const hasOpenModal = Boolean(notice || confirmState || listModalOpen);

  const navigationGuard = useUnsavedNavigationGuard({
    isDirty,
    hasOpenModal,
    onDismissTopModal: () => {
      if (notice) {
        setNotice(null);
        return;
      }
      if (confirmState) {
        setConfirmState(null);
        return;
      }
      if (listModalOpen) {
        setListModalOpen(false);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Changes',
        message: 'Discard unsaved changes to this employee?',
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Discard',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          navigationGuard.confirmDiscardAndExit();
        },
      });
    },
    onBeforeExit: clearSensitiveFields,
  });

  const handleNewPress = () => {
    if (isDirty) {
      setConfirmState({
        title: 'Start New Employee?',
        message: 'Discard your unsaved changes and start a blank employee record?',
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

  const handleSelectEmployeeFromList = (option: MasterPickerOption) => {
    const found = employees.find((e) => e.id === option.id);
    setListModalOpen(false);
    if (!found) return;
    const action = resolveListPickAction(draft.editingId, found.id, isDirty);
    if (action === 'keep-current-draft') {
      return;
    }
    if (action === 'confirm-discard') {
      setConfirmState({
        title: 'Discard Unsaved Changes?',
        message: `Load "${found.name}" and discard your current unsaved edits?`,
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Load Record',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          applyRecordDraft(found);
        },
      });
      return;
    }
    applyRecordDraft(found);
  };

  const handleDeletePress = () => {
    if (!draft.editingId) {
      setNotice({
        title: 'Delete Employee',
        message: 'Select an existing employee from List before deleting.',
      });
      return;
    }
    const targetName = draft.name.trim() || 'this employee';
    const targetId = draft.editingId;
    setConfirmState({
      title: 'Delete Employee?',
      message: `Remove "${targetName}" from the preview employee list?`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteEmployee(targetId);
        if (!res.ok) {
          setNotice({ title: 'Delete Employee', message: res.error });
          return;
        }
        applyNewDraft();
        setStatusBanner(`Deleted "${targetName}"`);
      },
    });
  };

  const handleSavePress = async () => {
    const res = await saveEmployee({
      id: draft.editingId,
      name: draft.name,
      mobileNumber: draft.mobileNumber,
      isAdmin: draft.isAdmin,
      isActive: draft.isActive,
      allowUpdate: draft.allowUpdate,
      noOfDaysText: draft.noOfDaysText,
      rights: draft.rights,
    });
    if (!res.ok) {
      setNotice({ title: 'Cannot Save Employee', message: res.error });
      return;
    }
    const savedDraft = recordToEmployeeDraft(res.record);
    setDraft(savedDraft);
    setBaseline(savedDraft);
    setPasswordInput('');
    setStatusBanner(`Saved "${res.record.name}"`);
  };

  const toggleRight = (code: EmployeeRightCode) => {
    clearStatus();
    setDraft((prev) => {
      const exists = prev.rights.includes(code);
      const nextRights = exists
        ? prev.rights.filter((r) => r !== code)
        : EMPLOYEE_RIGHTS.filter((r) => r === code || prev.rights.includes(r));
      return { ...prev, rights: nextRights };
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
          <Text style={styles.headerTitle}>Add / Edit Employee</Text>
          <Text style={styles.headerSubtitle}>
            {draft.editingId ? 'Editing saved employee' : 'New employee'}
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
            clearStatus();
            setDraft((prev) => ({ ...prev, name: text }));
          }}
          placeholder="Name"
          placeholderTextColor={LedgerColors.inkSecondary}
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Mobile Number</Text>
        <TextInput
          value={draft.mobileNumber}
          onChangeText={(text) => {
            clearStatus();
            setDraft((prev) => ({ ...prev, mobileNumber: text }));
          }}
          placeholder="Mobile Number"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="phone-pad"
          style={styles.textInput}
        />

        <Text style={styles.fieldLabel}>Password</Text>
        <TextInput
          value={passwordInput}
          onChangeText={(text) => {
            clearStatus();
            setPasswordInput(text);
          }}
          placeholder="Password"
          placeholderTextColor={LedgerColors.inkSecondary}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.textInput}
        />
        <Text style={styles.helperText}>
          Demo password is never saved; cleared on open, save, and exit.
        </Text>

        {/* Toggles card */}
        <View style={styles.toggleCard}>
          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Admin</Text>
              <Text style={styles.toggleSubtitle}>Default: No (demo setting)</Text>
            </View>
            <View style={styles.switchRight}>
              <Text style={styles.switchValue}>{draft.isAdmin ? 'Yes' : 'No'}</Text>
              <AkhataSwitch
                value={draft.isAdmin}
                accessibilityLabel="Admin"
                onValueChange={(val) => {
                  clearStatus();
                  setDraft((prev) => ({ ...prev, isAdmin: val }));
                }}
              />
            </View>
          </View>

          <View style={styles.toggleDivider} />

          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Active</Text>
              <Text style={styles.toggleSubtitle}>Default: Active</Text>
            </View>
            <View style={styles.switchRight}>
              <Text style={styles.switchValue}>
                {draft.isActive ? 'Active' : 'Inactive'}
              </Text>
              <AkhataSwitch
                value={draft.isActive}
                accessibilityLabel="Active"
                onValueChange={(val) => {
                  clearStatus();
                  setDraft((prev) => ({ ...prev, isActive: val }));
                }}
              />
            </View>
          </View>

          <View style={styles.toggleDivider} />

          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Allow Update</Text>
              <Text style={styles.toggleSubtitle}>Default: No (demo setting)</Text>
            </View>
            <View style={styles.switchRight}>
              <Text style={styles.switchValue}>
                {draft.allowUpdate ? 'Yes' : 'No'}
              </Text>
              <AkhataSwitch
                value={draft.allowUpdate}
                accessibilityLabel="Allow Update"
                onValueChange={(val) => {
                  clearStatus();
                  setDraft((prev) => ({ ...prev, allowUpdate: val }));
                }}
              />
            </View>
          </View>
        </View>

        <Text style={styles.fieldLabel}>No of Days</Text>
        <TextInput
          value={draft.noOfDaysText}
          onChangeText={(text) => {
            clearStatus();
            setDraft((prev) => ({ ...prev, noOfDaysText: text }));
          }}
          placeholder="999"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="number-pad"
          style={styles.textInput}
        />
        <Text style={styles.helperText}>Use 999 for all days</Text>

        <Text style={styles.fieldLabel}>Rights</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.rightsScroll}
          contentContainerStyle={styles.rightsRow}>
          {EMPLOYEE_RIGHTS.map((code) => {
            const active = draft.rights.includes(code);
            return (
              <Pressable
                key={code}
                onPress={() => toggleRight(code)}
                accessibilityRole="button"
                accessibilityLabel={`Right ${code}`}
                style={[styles.rightChip, active && styles.rightChipActive]}>
                <Text
                  style={[styles.rightChipText, active && styles.rightChipTextActive]}>
                  {code}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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

      <MasterListPickerModal
        visible={listModalOpen}
        title="Employees"
        searchPlaceholder="Search Employee Name or Mobile"
        options={employeeOptions}
        selectedId={draft.editingId}
        allowNumericToggle
        onClose={() => setListModalOpen(false)}
        onSelect={handleSelectEmployeeFromList}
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
  helperText: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 4,
    marginLeft: 2,
  },
  toggleCard: {
    marginTop: 14,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 14,
  },
  toggleRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  toggleTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  toggleSubtitle: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 1,
  },
  switchRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  switchValue: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    minWidth: 50,
    textAlign: 'right',
  },
  toggleDivider: {
    height: 1,
    backgroundColor: LedgerColors.dividerHairline,
  },
  rightsScroll: {
    marginTop: 4,
  },
  rightsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 4,
  },
  rightChip: {
    minWidth: 56,
    height: LedgerMetrics.primaryControlHeight,
    paddingHorizontal: 18,
    borderRadius: LedgerMetrics.radiusPill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightChipActive: {
    backgroundColor: LedgerColors.selection,
    borderColor: LedgerColors.selection,
  },
  rightChipText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  rightChipTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
});
