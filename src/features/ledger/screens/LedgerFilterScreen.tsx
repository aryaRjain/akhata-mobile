import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountPickerModal } from '../components/AccountPickerModal';
import { DateRangePickerModal } from '../components/DateRangePickerModal';
import { CalendarGlyph, PersonGlyph } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { formatDisplayDate } from '../ledgerMath';
import { useLedgerState } from '../LedgerStateContext';
import { LedgerColors, LedgerMetrics } from '../theme';

export function LedgerFilterScreen() {
  const router = useRouter();
  const {
    accounts,
    selectedAccount,
    setSelectedAccountId,
    dateRange,
    setDateRange,
  } = useLedgerState();

  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  // Android hardware Back dismisses topmost modal first, otherwise pops back to Reports
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notice) {
        setNotice(null);
        return true;
      }
      if (dateModalOpen) {
        setDateModalOpen(false);
        return true;
      }
      if (accountModalOpen) {
        setAccountModalOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [notice, dateModalOpen, accountModalOpen]);

  const handleOpenReport = () => {
    if (!selectedAccount) {
      setNotice({
        title: 'Account Required',
        message: 'Please select an account using Select A/c. before viewing the statement.',
      });
      return;
    }
    router.push('/reports/statement');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        {/* Outlined Header Pill (S-13 has no top back arrow; uses device Back) */}
        <View style={styles.headerPill}>
          <Text style={styles.headerPillText}>A/c. Statement</Text>
        </View>

        {/* Date Range Picker Trigger */}
        <Pressable
          onPress={() => setDateModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Select date range"
          style={({ pressed }) => [styles.datePill, pressed && { opacity: 0.85 }]}>
          <Text style={styles.dateText}>
            {formatDisplayDate(dateRange.from)}
            {'  to  '}
            {formatDisplayDate(dateRange.to)}
          </Text>
          <CalendarGlyph />
        </Pressable>

        {/* Account Selector Field */}
        <Pressable
          onPress={() => setAccountModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open Ledger List"
          style={({ pressed }) => [styles.accountField, pressed && { opacity: 0.9 }]}>
          <Text
            style={[
              styles.accountFieldText,
              selectedAccount ? styles.accountFieldSelected : styles.accountFieldPlaceholder,
            ]}
            numberOfLines={1}>
            {selectedAccount ? selectedAccount.name : 'Select A/c.'}
          </Text>
          <PersonGlyph />
        </Pressable>

        {/* Primary Report Button */}
        <Pressable
          onPress={handleOpenReport}
          accessibilityRole="button"
          accessibilityLabel="Report"
          style={({ pressed }) => [styles.reportButton, pressed && { opacity: 0.9 }]}>
          <Text style={styles.reportButtonText}>Report</Text>
        </Pressable>
      </View>

      <DateRangePickerModal
        visible={dateModalOpen}
        initialRange={dateRange}
        onCancel={() => setDateModalOpen(false)}
        onApply={(nextRange) => {
          setDateRange(nextRange);
          setDateModalOpen(false);
        }}
      />

      <AccountPickerModal
        visible={accountModalOpen}
        accounts={accounts}
        onClose={() => setAccountModalOpen(false)}
        onSelect={(acc) => {
          setSelectedAccountId(acc.id);
          setAccountModalOpen(false);
        }}
        onNewLedgerPress={() => {
          setAccountModalOpen(false);
          router.push({ pathname: '/accounts', params: { selectForReport: '1' } });
        }}
      />

      <NoticeModal
        visible={notice !== null}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        onClose={() => setNotice(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: LedgerColors.canvasPrimary,
  },
  container: {
    flex: 1,
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingTop: 14,
  },
  headerPill: {
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: LedgerColors.inkPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerPillText: {
    fontSize: 18,
    fontWeight: '400',
    color: LedgerColors.inkPrimary,
  },
  datePill: {
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  dateText: {
    fontSize: 15,
    fontWeight: '400',
    color: LedgerColors.inkPrimary,
  },
  accountField: {
    height: LedgerMetrics.inputHeight,
    backgroundColor: LedgerColors.inputFill,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 42,
  },
  accountFieldText: {
    flex: 1,
    fontSize: 15,
    marginRight: 10,
  },
  accountFieldPlaceholder: {
    color: LedgerColors.inkSecondary,
  },
  accountFieldSelected: {
    color: LedgerColors.inkPrimary,
    fontWeight: '500',
  },
  reportButton: {
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reportButtonText: {
    fontSize: LedgerMetrics.fontButton,
    fontWeight: '600',
    color: LedgerColors.onAction,
  },
});
