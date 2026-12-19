import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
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
import type { ConnectionProfileId } from '../connectionProfiles';
import type { ActiveSessionInfo } from '../syncClient';
import {
  formatFinancialYearLabel,
  getDeleteYearEligibility,
  getFinancialYearRange,
} from '../financialYears';
import { formatDisplayDate } from '../ledgerMath';
import { AccountPickerModal } from '../components/AccountPickerModal';
import { AkhataSwitch } from '../components/AkhataSwitch';
import { BackupSettingsCard } from '../components/BackupSettingsCard';
import { ConfirmModal } from '../components/ConfirmModal';
import { BackArrowIcon, ChevronDownIcon } from '../components/LedgerIcons';
import {
  MasterListPickerModal,
  type MasterPickerOption,
} from '../components/MasterListPickerModal';
import { NoticeModal } from '../components/NoticeModal';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import {
  type AppSettingsDraft,
  CONFIRMED_PRINTER_OPTIONS,
  type PrinterOption,
  type SettingsCategoryFilter,
  areSettingsDraftsEqual,
  filterSettingsCatalog,
  settingsStateToDraft,
} from '../settingsAndPassword';
import { LedgerColors, LedgerMetrics } from '../theme';

const CATEGORY_CHIPS: SettingsCategoryFilter[] = [
  'All',
  'General',
  'Purchase',
  'Sales',
  'Connection',
];

export function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const {
    activeFinancialYear,
    financialYears,
    accounts,
    appSettings,
    saveAppSettings,
    switchFinancialYear,
    createNewFinancialYear,
    transferBalancesFromPreviousYear,
    transferStockFromPreviousYear,
    getDeleteFinancialYearInfo,
    deleteFinancialYear,
    connectionProfiles,
    activeServerUrl,
    authSession,
    amcStatus,
    syncStatus,
    syncError,
    pendingMutationCount,
    switchConnectionProfile,
    updateConnectionProfileUrl,
    testProfileConnection,
    signInToBusiness,
    signOutBusiness,
    redeemAmcLicenseKey,
    listSessions,
    revokeSession,
  } = useLedgerState();

  const sortedYears = useMemo(
    () =>
      Object.keys(financialYears)
        .map((k) => Number.parseInt(k, 10))
        .filter((y) => Number.isInteger(y))
        .sort((a, b) => a - b),
    [financialYears],
  );
  const activeBucket = financialYears[String(activeFinancialYear)];
  const prevYear = activeFinancialYear - 1;
  const hasPrevYear = Boolean(financialYears[String(prevYear)]);
  const balancesTransferred =
    activeBucket?.completedTransfers.balancesFromYear === prevYear;
  const stockTransferred =
    activeBucket?.completedTransfers.stockFromYear === prevYear;
  const activeFyRange = useMemo(
    () => getFinancialYearRange(activeFinancialYear),
    [activeFinancialYear],
  );
  const deleteEligibility = useMemo(
    () => getDeleteYearEligibility(financialYears, activeFinancialYear),
    [financialYears, activeFinancialYear],
  );

  const handleRequestDeleteYear = (targetYear: number) => {
    const info = getDeleteFinancialYearInfo(targetYear);
    if (!info.ok) {
      setNotice({ title: 'Delete Financial Year', message: info.error });
      return;
    }
    const { preview } = info;
    const message =
      preview.isFutureYear && preview.isEmpty
        ? `Delete empty future year ${preview.targetLabel}?\n\nThis removes the unused year from Financial Years.`
        : `Vouchers to be deleted (all 6 types): ${preview.voucherCount}\n` +
        `Transfer Balances (${preview.targetLabel} → ${preview.destLabel}): ${preview.balancesTransferred ? 'Completed' : 'Incomplete'}\n` +
        `Transfer Stock Inventory (${preview.targetLabel} → ${preview.destLabel}): ${preview.stockTransferred ? 'Completed' : 'Incomplete'}` +
        (preview.incompleteItems.length > 0 && !preview.isFutureYear
          ? `\n\nWARNING: Not yet carried forward to ${preview.destLabel}: ${preview.incompleteItems.join(' and ')}.`
          : '') +
        `\n\nThis permanently removes ${preview.targetLabel} and all its vouchers, openings, and transfer markers.`;

    setConfirmState({
      title: `Delete ${preview.targetLabel}?`,
      message,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete Year',
      destructive: true,
      onConfirm: async () => {
        setConfirmState(null);
        const res = await deleteFinancialYear(targetYear);
        if (!res.ok) {
          setNotice({ title: 'Delete Financial Year', message: res.error });
          return;
        }
        setStatusBanner(
          `Deleted ${preview.targetLabel}. Active year: ${formatFinancialYearLabel(res.nextActiveYear)}.`,
        );
      },
    });
  };

  const [draftSource, setDraftSource] = useState(appSettings);
  const [draft, setDraft] = useState<AppSettingsDraft>(() =>
    settingsStateToDraft(appSettings),
  );
  if (draftSource !== appSettings) {
    setDraftSource(appSettings);
    setDraft(settingsStateToDraft(appSettings));
  }

  const profileScopeKey = `${connectionProfiles.activeProfile}::${activeServerUrl}`;
  const [prevProfileScopeKey, setPrevProfileScopeKey] = useState(profileScopeKey);
  const [profileUrlInput, setProfileUrlInput] = useState<string>(activeServerUrl);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionTestResult, setConnectionTestResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  if (prevProfileScopeKey !== profileScopeKey) {
    setPrevProfileScopeKey(profileScopeKey);
    setProfileUrlInput(activeServerUrl);
    setConnectionTestResult(null);
  }

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [businessIdInput, setBusinessIdInput] = useState('');
  const [businessNameInput, setBusinessNameInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [amcKeyInput, setAmcKeyInput] = useState('');
  const [amcBusy, setAmcBusy] = useState(false);
  const [sessionsList, setSessionsList] = useState<ActiveSessionInfo[] | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [category, setCategory] = useState<SettingsCategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [cashAccountModalOpen, setCashAccountModalOpen] = useState(false);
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
    () => !areSettingsDraftsEqual(draft, appSettings),
    [draft, appSettings],
  );

  const visibleSettings = useMemo(
    () => filterSettingsCatalog(category, searchQuery),
    [category, searchQuery],
  );

  const printerOptions = useMemo<MasterPickerOption[]>(
    () =>
      CONFIRMED_PRINTER_OPTIONS.map((p) => ({
        id: p,
        title: p,
        subtitle: 'Confirmed default printer option',
      })),
    [],
  );

  const selectedCashAccount = useMemo(
    () => accounts.find((a) => a.id === draft.salesCashAccountId) ?? null,
    [accounts, draft.salesCashAccountId],
  );

  const hasOpenModal = Boolean(
    notice || confirmState || printerModalOpen || cashAccountModalOpen,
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
      if (printerModalOpen) {
        setPrinterModalOpen(false);
        return;
      }
      if (cashAccountModalOpen) {
        setCashAccountModalOpen(false);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Unsaved Settings',
        message: 'Discard unsaved changes to Settings?',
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
    if (!isDirty) return;
    const outcome = await saveAppSettings(draft);
    if (!outcome.ok) {
      setNotice({ title: 'Cannot Save Settings', message: outcome.error });
      return;
    }
    setDraft(settingsStateToDraft(outcome.settings));
    setStatusBanner('Settings saved for this session.');
  };

  const renderControl = (key: keyof AppSettingsDraft, title: string) => {
    if (key === 'printer') {
      return (
        <Pressable
          onPress={() => setPrinterModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={title}
          style={styles.dropdownTrigger}>
          <Text style={styles.dropdownText}>{draft.printer}</Text>
          <ChevronDownIcon />
        </Pressable>
      );
    }

    if (key === 'salesCashAccountId') {
      return (
        <View style={styles.accountSelectorRow}>
          <Pressable
            onPress={() => setCashAccountModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={title}
            style={styles.accountSelectorBtn}>
            <Text
              style={
                selectedCashAccount ? styles.dropdownText : styles.dropdownPlaceholder
              }
              numberOfLines={1}>
              {selectedCashAccount ? selectedCashAccount.name : 'Tap to select'}
            </Text>
            <ChevronDownIcon />
          </Pressable>
          {selectedCashAccount ? (
            <Pressable
              onPress={() => {
                setStatusBanner(null);
                setDraft((prev) => ({ ...prev, salesCashAccountId: null }));
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear Default Cash Account"
              style={styles.clearInlineBtn}>
              <Text style={styles.clearInlineText}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    if (key === 'invoiceCopiesText') {
      return (
        <TextInput
          value={draft.invoiceCopiesText}
          onChangeText={(text) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, invoiceCopiesText: text }));
          }}
          accessibilityLabel={title}
          placeholder="1"
          placeholderTextColor={LedgerColors.inkSecondary}
          keyboardType="number-pad"
          style={styles.copiesInput}
        />
      );
    }

    if (key === 'serverUrl') {
      return (
        <View style={styles.accountSelectorRow}>
          <TextInput
            value={draft.serverUrl}
            onChangeText={(text) => {
              setStatusBanner(null);
              setDraft((prev) => ({ ...prev, serverUrl: text }));
            }}
            accessibilityLabel={title}
            placeholder="http://localhost:8080 or 192.168.1.50:8080"
            placeholderTextColor={LedgerColors.inkSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[styles.copiesInput, { flex: 1, width: undefined, textAlign: 'left' }]}
          />
          {draft.serverUrl.trim().length > 0 ? (
            <Pressable
              onPress={() => {
                setStatusBanner(null);
                setDraft((prev) => ({ ...prev, serverUrl: '' }));
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear Server URL"
              style={styles.clearInlineBtn}>
              <Text style={styles.clearInlineText}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    const boolVal = Boolean(draft[key]);
    return (
      <View style={styles.switchWrap}>
        <Text style={styles.switchStateText}>{boolVal ? 'Yes' : 'No'}</Text>
        <AkhataSwitch
          value={boolVal}
          accessibilityLabel={`${title} toggle`}
          onValueChange={(val) => {
            setStatusBanner(null);
            setDraft((prev) => ({ ...prev, [key]: val }));
          }}
        />
      </View>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={navigationGuard.triggerBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.85 }]}>
          <BackArrowIcon size={24} color={LedgerColors.onAction} />
        </Pressable>
        <Text style={styles.headerTitle}>Settings</Text>
        <Pressable
          onPress={handleSavePress}
          disabled={!isDirty}
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: !isDirty }}
          style={({ pressed }) => [
            styles.saveBtn,
            !isDirty && styles.saveBtnDisabled,
            pressed && isDirty && { opacity: 0.85 },
          ]}>
          <Text style={[styles.saveText, !isDirty && styles.saveTextDisabled]}>Save</Text>
        </Pressable>
      </View>

      {/* Search & Category Filters */}
      <View style={styles.filterSection}>
        <View style={styles.searchBar}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search settings"
            placeholderTextColor={LedgerColors.inkSecondary}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityLabel="Clear settings search"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.chipWrap}>
          {CATEGORY_CHIPS.map((chip) => {
            const active = category === chip;
            return (
              <Pressable
                key={chip}
                onPress={() => setCategory(chip)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        {/* Settings List */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: isKeyboardVisible ? 20 : insets.bottom + 24 },
          ]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardShouldPersistTaps="handled">
        {statusBanner ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusBanner}</Text>
          </View>
        ) : null}

        {/* 1. Everyday Settings */}
        {visibleSettings.length === 0 && category !== 'Connection' ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No settings match your search.</Text>
          </View>
        ) : (
          visibleSettings.map((item) => (
            <View key={item.key} style={styles.settingCard}>
              <View style={styles.cardHeader}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>{item.category}</Text>
                </View>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSubtitle}>{item.subtitle}</Text>
              </View>
              <View style={styles.cardControl}>
                {renderControl(item.key, `${item.category} ${item.title}`)}
              </View>
            </View>
          ))
        )}

        {/* 2. Financial Years Section */}
        <View style={styles.fyCard}>
          <View style={styles.cardHeader}>
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>Financial Years</Text>
            </View>
            <Text style={styles.cardTitle}>
              Active: {formatFinancialYearLabel(activeFinancialYear)}
            </Text>
            <Text style={styles.cardSubtitle}>
              {formatDisplayDate(activeFyRange.from)} to {formatDisplayDate(activeFyRange.to)}
            </Text>
          </View>

          <View style={styles.fyChipsRow}>
            {sortedYears.map((yr) => {
              const active = yr === activeFinancialYear;
              return (
                <Pressable
                  key={yr}
                  onPress={async () => {
                    const res = await switchFinancialYear(yr);
                    if (!res.ok) {
                      setNotice({ title: 'Switch Financial Year', message: res.error });
                      return;
                    }
                    setStatusBanner(`Switched to ${formatFinancialYearLabel(yr)}.`);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {formatFinancialYearLabel(yr)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={async () => {
              const res = await createNewFinancialYear();
              if (!res.ok) {
                setNotice({ title: 'Create Financial Year', message: res.error });
                return;
              }
              setStatusBanner(
                res.created
                  ? `Created and opened ${formatFinancialYearLabel(res.year)}.`
                  : `Opened existing ${formatFinancialYearLabel(res.year)}.`,
              );
            }}
            accessibilityRole="button"
            accessibilityLabel="Create New Financial Year"
            style={styles.fyPrimaryBtn}>
            <Text style={styles.fyPrimaryBtnText}>Create New Financial Year</Text>
          </Pressable>

          {hasPrevYear ? (
            <View style={styles.fyTransferBox}>
              <View style={styles.fyTransferRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fyTransferTitle}>Transfer Balances</Text>
                  <Text style={styles.fyTransferSub}>
                    {formatFinancialYearLabel(prevYear)} →{' '}
                    {formatFinancialYearLabel(activeFinancialYear)}
                  </Text>
                </View>
                {balancesTransferred ? (
                  <View style={styles.fyDoneBadge}>
                    <Text style={styles.fyDoneBadgeText}>Completed</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={async () => {
                      const res = await transferBalancesFromPreviousYear(
                        prevYear,
                        activeFinancialYear,
                      );
                      if (!res.ok) {
                        setNotice({ title: 'Transfer Balances', message: res.error });
                        return;
                      }
                      setStatusBanner(
                        res.alreadyCompleted
                          ? 'Balances transfer already completed.'
                          : `Transferred party balances from ${formatFinancialYearLabel(prevYear)} to ${formatFinancialYearLabel(activeFinancialYear)}.`,
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Transfer Balances"
                    style={styles.fyActionBtn}>
                    <Text style={styles.fyActionBtnText}>Transfer</Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.fyTransferRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fyTransferTitle}>Transfer Stock Inventory</Text>
                  <Text style={styles.fyTransferSub}>
                    {formatFinancialYearLabel(prevYear)} →{' '}
                    {formatFinancialYearLabel(activeFinancialYear)}
                  </Text>
                </View>
                {stockTransferred ? (
                  <View style={styles.fyDoneBadge}>
                    <Text style={styles.fyDoneBadgeText}>Completed</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={async () => {
                      const res = await transferStockFromPreviousYear(
                        prevYear,
                        activeFinancialYear,
                      );
                      if (!res.ok) {
                        setNotice({ title: 'Transfer Stock Inventory', message: res.error });
                        return;
                      }
                      setStatusBanner(
                        res.alreadyCompleted
                          ? 'Stock inventory transfer already completed.'
                          : `Transferred stock inventory from ${formatFinancialYearLabel(prevYear)} to ${formatFinancialYearLabel(activeFinancialYear)}.`,
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Transfer Stock Inventory"
                    style={styles.fyActionBtn}>
                    <Text style={styles.fyActionBtnText}>Transfer</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}

          <View style={styles.fyDeleteBox}>
            <Pressable
              onPress={() => handleRequestDeleteYear(activeFinancialYear)}
              disabled={!deleteEligibility.canDelete}
              accessibilityRole="button"
              accessibilityLabel={`Delete Financial Year ${formatFinancialYearLabel(activeFinancialYear)}`}
              accessibilityState={{ disabled: !deleteEligibility.canDelete }}
              style={[
                styles.fyDeleteBtn,
                !deleteEligibility.canDelete && styles.fyDeleteBtnDisabled,
              ]}>
              <Text
                style={[
                  styles.fyDeleteBtnText,
                  !deleteEligibility.canDelete && styles.fyDeleteBtnTextDisabled,
                ]}>
                Delete Financial Year ({formatFinancialYearLabel(activeFinancialYear)})
              </Text>
            </Pressable>
            {!deleteEligibility.canDelete ? (
              <Text style={styles.fyDeleteReasonText}>{deleteEligibility.reason}</Text>
            ) : null}
          </View>
        </View>

        <BackupSettingsCard />

        {/* 3. Connection Profiles & Active Sessions (near bottom) */}
        {category === 'All' || category === 'Connection' ? (
          <View style={styles.fyCard}>
            <View style={styles.cardHeader}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>Connection Profiles</Text>
              </View>
              <Text style={styles.cardTitle}>
                Active Profile:{' '}
                {connectionProfiles.activeProfile === 'local'
                  ? 'Local Testing'
                  : 'Office Server'}
              </Text>
              <Text style={styles.cardSubtitle}>Server: {activeServerUrl}</Text>
            </View>

            <View style={styles.fyChipsRow}>
              {(
                [
                  { id: 'local', label: 'Local Testing' },
                  { id: 'office', label: 'Office Server' },
                ] as { id: ConnectionProfileId; label: string }[]
              ).map((prof) => {
                const active = connectionProfiles.activeProfile === prof.id;
                return (
                  <Pressable
                    key={prof.id}
                    onPress={() => {
                      if (active) return;
                      const performSwitch = async () => {
                        setConfirmState(null);
                        const res = await switchConnectionProfile(prof.id);
                        if (!res.ok) {
                          setNotice({ title: 'Switch Profile', message: res.error });
                          return;
                        }
                        setStatusBanner(`Switched to ${prof.label} profile.`);
                      };
                      if (isDirty) {
                        setConfirmState({
                          title: 'Unsaved Settings',
                          message:
                            'You have unsaved settings changes. Discard them and switch connection profile?',
                          cancelLabel: 'Stay Here',
                          confirmLabel: 'Discard & Switch',
                          destructive: true,
                          onConfirm: () => void performSwitch(),
                        });
                        return;
                      }
                      void performSwitch();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {prof.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={profileUrlInput}
              onChangeText={(text) => {
                setProfileUrlInput(text);
                setConnectionTestResult(null);
              }}
              placeholder={
                connectionProfiles.activeProfile === 'local'
                  ? 'http://localhost:4000 or http://192.168.1.x:4000'
                  : 'https://office.example.com'
              }
              placeholderTextColor={LedgerColors.inkSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.profileUrlInput}
            />

            <Text style={styles.profileHintText}>
              {connectionProfiles.activeProfile === 'local'
                ? 'Use http://localhost:4000 on laptop browser or http://<LAN_IP>:4000 on physical phone (same server & business DB).'
                : 'Office static IP or HTTPS hostname reaching the same business database (certificate verification enabled).'}
            </Text>

            <View style={styles.profileBtnRow}>
              <Pressable
                onPress={async () => {
                  const res = await updateConnectionProfileUrl(
                    connectionProfiles.activeProfile,
                    profileUrlInput,
                  );
                  if (!res.ok) {
                    setConnectionTestResult({ ok: false, text: res.error });
                    return;
                  }
                  setProfileUrlInput(res.url);
                  setStatusBanner(`Saved server address: ${res.url}`);
                }}
                accessibilityRole="button"
                accessibilityLabel="Save Server Address"
                style={styles.fyPrimaryBtnFlex}>
                <Text style={styles.fyPrimaryBtnText}>Save Address</Text>
              </Pressable>

              <Pressable
                disabled={testingConnection}
                onPress={async () => {
                  setTestingConnection(true);
                  setConnectionTestResult(null);
                  const res = await testProfileConnection(
                    connectionProfiles.activeProfile,
                    profileUrlInput,
                  );
                  setTestingConnection(false);
                  if (!res.ok) {
                    setConnectionTestResult({ ok: false, text: res.error });
                    return;
                  }
                  setConnectionTestResult({
                    ok: true,
                    text: `Connected (${res.latencyMs} ms) — ${res.url}`,
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel="Test Connection"
                style={styles.fyActionBtnTall}>
                <Text style={styles.fyActionBtnText}>
                  {testingConnection ? 'Testing...' : 'Test Connection'}
                </Text>
              </Pressable>
            </View>

            {connectionTestResult ? (
              <View
                style={[
                  styles.connTestBadge,
                  connectionTestResult.ok
                    ? styles.connTestOk
                    : styles.connTestErr,
                ]}>
                <Text
                  style={[
                    styles.connTestText,
                    !connectionTestResult.ok && styles.connTestErrText,
                  ]}>
                  {connectionTestResult.text}
                </Text>
              </View>
            ) : null}

            {/* Signed-in User & Read-Only Sync Status */}
            <View style={styles.syncDivider} />
            {authSession ? (
              <View style={styles.syncBox}>
                <View style={styles.profileBtnRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {authSession.businessName} ({authSession.businessId})
                    </Text>
                    <Text style={styles.cardSubtitle}>
                      Signed in as {authSession.username} ({authSession.role}) •{' '}
                      {syncStatus === 'synced'
                        ? 'Synced'
                        : syncStatus === 'pending'
                          ? `Pending (${pendingMutationCount})`
                          : syncStatus === 'offline'
                            ? 'Reconnecting'
                            : 'Needs attention'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={async () => {
                      await signOutBusiness();
                      setStatusBanner('Signed out.');
                    }}
                    style={styles.fyActionBtnTall}>
                    <Text style={styles.fyActionBtnText}>Sign Out</Text>
                  </Pressable>
                </View>

                {syncError ? (
                  <Text style={styles.connTestErrText}>{syncError}</Text>
                ) : null}

                {authSession.role === 'owner' ? (
                  <>
                    <View style={styles.syncDivider} />
                    <View style={styles.profileBtnRow}>
                      <Text style={[styles.cardTitle, { flex: 1 }]}>
                        Active Sessions
                      </Text>
                      <Pressable
                        disabled={sessionsLoading}
                        onPress={async () => {
                          setSessionsLoading(true);
                          const res = await listSessions();
                          setSessionsLoading(false);
                          if (!res.ok) {
                            setNotice({ title: 'Sessions', message: res.error });
                            return;
                          }
                          setSessionsList(res.sessions);
                        }}
                        style={styles.fyActionBtn}>
                        <Text style={styles.fyActionBtnText}>
                          {sessionsLoading ? 'Loading...' : 'Refresh Sessions'}
                        </Text>
                      </Pressable>
                    </View>
                    {sessionsList
                      ? sessionsList.map((sess) => (
                          <View key={sess.sessionId} style={styles.fyTransferRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.fyTransferTitle}>
                                {sess.username} ({sess.role})
                                {sess.isCurrent ? ' • This device' : ''}
                              </Text>
                              <Text style={styles.fyTransferSub} numberOfLines={1}>
                                {sess.deviceLabel}
                              </Text>
                            </View>
                            <Pressable
                              onPress={async () => {
                                const res = await revokeSession(sess.sessionId);
                                if (!res.ok) {
                                  setNotice({ title: 'Revoke Session', message: res.error });
                                  return;
                                }
                                setSessionsList((prev) =>
                                  prev
                                    ? prev.filter((s) => s.sessionId !== sess.sessionId)
                                    : null,
                                );
                                setStatusBanner('Session revoked.');
                              }}
                              style={styles.fyActionBtn}>
                              <Text style={styles.fyActionBtnText}>Revoke</Text>
                            </Pressable>
                          </View>
                        ))
                      : null}
                  </>
                ) : null}
              </View>
            ) : (
              <View style={styles.syncBox}>
                <Text style={styles.cardTitle}>Business Sign In & Sync</Text>
                <View style={styles.fyChipsRow}>
                  {(['login', 'register'] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setAuthMode(m)}
                      style={[styles.chip, authMode === m && styles.chipActive]}>
                      <Text
                        style={[
                          styles.chipText,
                          authMode === m && styles.chipTextActive,
                        ]}>
                        {m === 'login' ? 'Sign In' : 'Register Owner'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={businessIdInput}
                  onChangeText={setBusinessIdInput}
                  placeholder="Business ID (e.g. demo-biz)"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  autoCapitalize="none"
                  style={styles.profileUrlInput}
                />
                {authMode === 'register' ? (
                  <TextInput
                    value={businessNameInput}
                    onChangeText={setBusinessNameInput}
                    placeholder="Business Name"
                    placeholderTextColor={LedgerColors.inkSecondary}
                    style={styles.profileUrlInput}
                  />
                ) : null}
                <TextInput
                  value={usernameInput}
                  onChangeText={setUsernameInput}
                  placeholder="Username"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  autoCapitalize="none"
                  style={styles.profileUrlInput}
                />
                <TextInput
                  value={passwordInput}
                  onChangeText={setPasswordInput}
                  placeholder="Password"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  secureTextEntry
                  style={styles.profileUrlInput}
                />
                <Pressable
                  disabled={authBusy}
                  onPress={async () => {
                    setAuthBusy(true);
                    const res = await signInToBusiness({
                      mode: authMode,
                      businessId: businessIdInput.trim(),
                      businessName: businessNameInput.trim() || undefined,
                      username: usernameInput.trim(),
                      password: passwordInput,
                      role: authMode === 'register' ? 'owner' : undefined,
                    });
                    setAuthBusy(false);
                    if (!res.ok) {
                      setNotice({ title: 'Authentication', message: res.error });
                      return;
                    }
                    setPasswordInput('');
                    setStatusBanner(
                      `Signed in to ${res.session.businessName} on ${activeServerUrl}.`,
                    );
                  }}
                  style={styles.fyPrimaryBtn}>
                  <Text style={styles.fyPrimaryBtnText}>
                    {authBusy
                      ? 'Connecting...'
                      : authMode === 'register'
                        ? 'Create Business & Sign In'
                        : 'Sign In & Sync'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {/* 4. Annual AMC License — Last section on the entire Settings page */}
        {authSession ? (
          <View style={styles.fyCard}>
            <View style={styles.cardHeader}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>Annual AMC License</Text>
              </View>
              <Text style={styles.cardTitle}>
                Status:{' '}
                {amcStatus
                  ? amcStatus.isActive
                    ? 'Active'
                    : amcStatus.status === 'expired'
                      ? 'Expired'
                      : 'Unactivated'
                  : 'Checking...'}
              </Text>
              <Text style={styles.cardSubtitle}>
                Expiry Date: {amcStatus?.expiresAt ? amcStatus.expiresAt.slice(0, 10) : '—'}
              </Text>
            </View>

            {authSession.role === 'owner' ? (
              <View style={styles.profileBtnRow}>
                <TextInput
                  value={amcKeyInput}
                  onChangeText={setAmcKeyInput}
                  placeholder="Enter renewal key"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={[styles.profileUrlInput, { flex: 1 }]}
                />
                <Pressable
                  disabled={amcBusy}
                  onPress={async () => {
                    if (!amcKeyInput.trim()) {
                      setNotice({
                        title: 'AMC Renewal',
                        message: 'Please enter a valid AMC key.',
                      });
                      return;
                    }
                    setAmcBusy(true);
                    const res = await redeemAmcLicenseKey(amcKeyInput.trim());
                    setAmcBusy(false);
                    if (!res.ok) {
                      setNotice({ title: 'AMC Renewal', message: res.error });
                      return;
                    }
                    setAmcKeyInput('');
                    setStatusBanner(
                      `AMC active until ${res.amc.expiresAt?.slice(0, 10) ?? '—'}.`,
                    );
                  }}
                  style={styles.fyActionBtnTall}>
                  <Text style={styles.fyActionBtnText}>
                    {amcBusy ? 'Applying...' : 'Redeem Key'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <MasterListPickerModal
        visible={printerModalOpen}
        title="Default Printer"
        searchPlaceholder="Search printer"
        options={printerOptions}
        selectedId={draft.printer}
        onClose={() => setPrinterModalOpen(false)}
        onSelect={(opt) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, printer: opt.id as PrinterOption }));
          setPrinterModalOpen(false);
        }}
      />

      <AccountPickerModal
        visible={cashAccountModalOpen}
        accounts={accounts}
        onClose={() => setCashAccountModalOpen(false)}
        onSelect={(acc) => {
          setStatusBanner(null);
          setDraft((prev) => ({ ...prev, salesCashAccountId: acc.id }));
          setCashAccountModalOpen(false);
        }}
        onNewLedgerPress={() => {
          setCashAccountModalOpen(false);
          router.push('/accounts');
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 12,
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
  headerTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  saveBtn: {
    minWidth: 74,
    height: 40,
    borderRadius: 20,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  saveBtnDisabled: {
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  saveText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  saveTextDisabled: {
    color: LedgerColors.inkSecondary,
  },
  filterSection: {
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingBottom: 10,
    gap: 8,
  },
  searchBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 12,
    paddingRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
  },
  clearBtn: {
    width: 34,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: LedgerColors.selection,
    borderColor: LedgerColors.selection,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  chipTextActive: {
    color: LedgerColors.onSelection,
    fontWeight: '800',
  },
  scroll: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: LedgerMetrics.formMarginH,
    gap: 10,
  },
  statusBanner: {
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statusBannerText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
  },
  settingCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    gap: 3,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: LedgerColors.canvasPrimary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  cardSubtitle: {
    fontSize: 13,
    color: LedgerColors.inkSecondary,
  },
  cardControl: {
    alignItems: 'flex-start',
  },
  switchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  switchStateText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    minWidth: 28,
  },
  dropdownTrigger: {
    width: '100%',
    height: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownText: {
    fontSize: 15,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
    flex: 1,
  },
  dropdownPlaceholder: {
    fontSize: 15,
    color: LedgerColors.inkSecondary,
    flex: 1,
  },
  accountSelectorRow: {
    width: '100%',
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
  },
  accountSelectorBtn: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearInlineBtn: {
    width: 40,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearInlineText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  copiesInput: {
    width: 110,
    height: 48,
    borderRadius: LedgerMetrics.radiusInput,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  fyCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    padding: 14,
    gap: 10,
  },
  fyChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fyPrimaryBtn: {
    height: 44,
    borderRadius: 22,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  fyPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
  fyTransferBox: {
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.cardBorder,
  },
  fyTransferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fyTransferTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  fyTransferSub: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  fyActionBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: LedgerColors.selection,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fyActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: LedgerColors.onSelection,
  },
  fyDoneBadge: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: LedgerColors.totalHighlight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fyDoneBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: LedgerColors.inkPrimary,
  },
  fyDeleteBox: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.cardBorder,
  },
  fyDeleteBtn: {
    height: 42,
    borderRadius: 21,
    backgroundColor: LedgerColors.error,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  fyDeleteBtnDisabled: {
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  fyDeleteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fyDeleteBtnTextDisabled: {
    color: LedgerColors.inkSecondary,
  },
  fyDeleteReasonText: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    textAlign: 'center',
  },
  profileUrlInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    backgroundColor: LedgerColors.inputFill,
    paddingHorizontal: 12,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
  },
  profileHintText: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    lineHeight: 16,
  },
  profileBtnRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  fyPrimaryBtnFlex: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  fyActionBtnTall: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: LedgerColors.selection,
    justifyContent: 'center',
    alignItems: 'center',
  },
  connTestBadge: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  connTestOk: {
    backgroundColor: LedgerColors.totalHighlight,
    borderColor: LedgerColors.cardBorder,
  },
  connTestErr: {
    backgroundColor: '#FDECEC',
    borderColor: LedgerColors.error,
  },
  connTestText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  connTestErrText: {
    color: LedgerColors.error,
    fontSize: 13,
    fontWeight: '600',
  },
  syncDivider: {
    height: 1,
    backgroundColor: LedgerColors.cardBorder,
    marginVertical: 4,
  },
  syncBox: {
    gap: 10,
  },
});
