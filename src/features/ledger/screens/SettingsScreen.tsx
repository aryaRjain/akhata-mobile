import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLedgerState } from '../LedgerStateContext';
import { AccountPickerModal } from '../components/AccountPickerModal';
import { AkhataSwitch } from '../components/AkhataSwitch';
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
  const { accounts, appSettings, saveAppSettings } = useLedgerState();

  const [draft, setDraft] = useState<AppSettingsDraft>(() =>
    settingsStateToDraft(appSettings),
  );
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

      {/* Settings List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        {statusBanner ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusBanner}</Text>
          </View>
        ) : null}

        {visibleSettings.length === 0 ? (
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
      </ScrollView>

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
});
