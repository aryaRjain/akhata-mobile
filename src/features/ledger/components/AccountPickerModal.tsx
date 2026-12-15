import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { filterAccounts, getAvailableIndexLetters } from '../ledgerMath';
import { LedgerColors, LedgerMetrics } from '../theme';
import type { AccountFilterChip, AccountRecord } from '../types';
import { SelectAllGridIcon, StarGlyph } from './LedgerIcons';

interface AccountPickerModalProps {
  visible: boolean;
  accounts: AccountRecord[];
  bankCashOnly?: boolean;
  onClose: () => void;
  onSelect: (account: AccountRecord) => void;
  onNewLedgerPress: () => void;
}

const GROUP_CHIPS: AccountFilterChip[] = ['All', 'Debtors', 'Creditors', 'Bank/Cash'];

export function AccountPickerModal({
  visible,
  accounts,
  bankCashOnly = false,
  onClose,
  onSelect,
  onNewLedgerPress,
}: AccountPickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      {visible ? (
        <AccountPickerContent
          accounts={accounts}
          bankCashOnly={bankCashOnly}
          onClose={onClose}
          onSelect={onSelect}
          onNewLedgerPress={onNewLedgerPress}
        />
      ) : null}
    </Modal>
  );
}

function AccountPickerContent({
  accounts,
  bankCashOnly = false,
  onClose,
  onSelect,
  onNewLedgerPress,
}: Omit<AccountPickerModalProps, 'visible'>) {
  const [query, setQuery] = useState('');
  const [numericKb, setNumericKb] = useState(false);
  const [groupChip, setGroupChip] = useState<AccountFilterChip>(
    bankCashOnly ? 'Bank/Cash' : 'All',
  );
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [letterFilter, setLetterFilter] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const effectiveGroupChip: AccountFilterChip = bankCashOnly ? 'Bank/Cash' : groupChip;

  const filteredAccounts = useMemo(
    () =>
      filterAccounts(accounts, {
        query,
        groupChip: effectiveGroupChip,
        favoritesOnly,
        letterFilter,
      }),
    [accounts, query, effectiveGroupChip, favoritesOnly, letterFilter],
  );

  const indexLetters = useMemo(() => {
    const base = accounts.filter((a) => {
      if (favoritesOnly && !a.isFavorite) return false;
      if (effectiveGroupChip === 'Debtors') return a.group === 'Sundry Debtors';
      if (effectiveGroupChip === 'Creditors') return a.group === 'Sundry Creditors';
      if (effectiveGroupChip === 'Bank/Cash') return a.group === 'Bank & Cash A/c.';
      return true;
    });
    return getAvailableIndexLetters(base);
  }, [accounts, favoritesOnly, effectiveGroupChip]);

  const handleSelectAllReset = () => {
    setQuery('');
    setGroupChip(bankCashOnly ? 'Bank/Cash' : 'All');
    setFavoritesOnly(false);
    setLetterFilter(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.mainRow}>
            {/* Left Content Column */}
            <View style={styles.leftColumn}>
              {/* Search Field + # KBToggle */}
              <View style={styles.searchBox}>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Name, nickname or phone"
                  placeholderTextColor={LedgerColors.inkSecondary}
                  keyboardType={numericKb ? 'number-pad' : 'default'}
                  style={styles.searchInput}
                />
                <Pressable
                  onPress={() => setNumericKb((v) => !v)}
                  accessibilityLabel="KBToggle"
                  style={[styles.kbToggle, numericKb && styles.kbToggleActive]}>
                  <Text style={styles.kbToggleText}>#</Text>
                </Pressable>
              </View>

              {/* New Ledger Button */}
              <Pressable
                onPress={onNewLedgerPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.newLedgerPill, pressed && { opacity: 0.9 }]}>
                <Text style={styles.newLedgerText}>New Ledger</Text>
                <View style={styles.newLedgerBadge}>
                  <Text style={styles.newLedgerBadgeText}>+</Text>
                </View>
              </Pressable>

              {/* Group Filter Chips */}
              {bankCashOnly ? (
                <View style={styles.chipWrap}>
                  <View style={[styles.chip, styles.chipActive]}>
                    <Text style={[styles.chipText, styles.chipTextActive]}>
                      Bank & Cash A/c. Only
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.chipWrap}>
                  {GROUP_CHIPS.map((chip) => {
                    const active = groupChip === chip;
                    return (
                      <Pressable
                        key={chip}
                        onPress={() => {
                          setGroupChip(chip);
                          setLetterFilter(null);
                        }}
                        style={[styles.chip, active && styles.chipActive]}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {chip}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Account Cards */}
              <ScrollView
                ref={scrollRef}
                style={styles.listScroll}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled">
                {filteredAccounts.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>No matching accounts</Text>
                  </View>
                ) : (
                  filteredAccounts.map((acc) => (
                    <Pressable
                      key={acc.id}
                      onPress={() => onSelect(acc)}
                      style={({ pressed }) => [
                        styles.accountCard,
                        pressed && { opacity: 0.85 },
                      ]}>
                      <Text style={styles.accountName} numberOfLines={2}>
                        {acc.name}
                      </Text>
                      <View style={styles.metaRow}>
                        <View style={styles.numberBadge}>
                          <Text style={styles.numberStar}>{acc.isFavorite ? '★' : '•'}</Text>
                          <Text style={styles.numberText}>{acc.syntheticNumber}</Text>
                        </View>
                        <Text style={styles.nickText} numberOfLines={1}>
                          {acc.nickName ? `${acc.nickName} • ` : ''}
                          {acc.group}
                        </Text>
                      </View>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>

            {/* Right Alphabet / Favorites Scrubber Rail */}
            <View style={styles.rightRail}>
              <Pressable
                onPress={handleSelectAllReset}
                accessibilityLabel="Select All"
                style={styles.railIconBtn}>
                <SelectAllGridIcon />
              </Pressable>
              <Pressable
                onPress={() => setFavoritesOnly((f) => !f)}
                accessibilityLabel="Star"
                style={styles.railIconBtn}>
                <StarGlyph active={favoritesOnly} />
              </Pressable>
              <ScrollView
                style={styles.letterScroll}
                contentContainerStyle={styles.letterScrollContent}
                showsVerticalScrollIndicator={false}>
                {indexLetters.map((letter) => {
                  const active = letterFilter === letter;
                  return (
                    <Pressable
                      key={letter}
                      onPress={() =>
                        setLetterFilter((prev) => (prev === letter ? null : letter))
                      }
                      style={[styles.letterBtn, active && styles.letterBtnActive]}>
                      <Text
                        style={[
                          styles.letterText,
                          active && styles.letterTextActive,
                        ]}>
                        {letter}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>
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
    paddingHorizontal: 14,
    paddingVertical: 28,
  },
  sheet: {
    width: '100%',
    maxWidth: 390,
    height: '86%',
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 12,
  },
  mainRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  leftColumn: {
    flex: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderBottomWidth: 1.5,
    borderBottomColor: LedgerColors.inkPrimary,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 54,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
    paddingVertical: 8,
  },
  kbToggle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: LedgerColors.strongSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  kbToggleActive: {
    backgroundColor: LedgerColors.strongSurface,
    borderWidth: 2,
    borderColor: LedgerColors.totalHighlight,
  },
  kbToggleText: {
    color: LedgerColors.onStrong,
    fontSize: 18,
    fontWeight: '700',
  },
  newLedgerPill: {
    height: 46,
    borderRadius: 23,
    backgroundColor: LedgerColors.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginBottom: 10,
    position: 'relative',
  },
  newLedgerText: {
    color: LedgerColors.onAction,
    fontSize: 15,
    fontWeight: '600',
  },
  newLedgerBadge: {
    position: 'absolute',
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: LedgerColors.strongSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newLedgerBadgeText: {
    color: LedgerColors.onStrong,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    marginBottom: 8,
  },
  chip: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: LedgerColors.cardNeutral,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: LedgerColors.selection,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  chipTextActive: {
    color: LedgerColors.onSelection,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: 8,
    paddingBottom: 12,
  },
  accountCard: {
    backgroundColor: LedgerColors.cardSurface,
    borderRadius: LedgerMetrics.radiusCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  accountName: {
    fontSize: 15,
    fontWeight: '500',
    color: LedgerColors.inkPrimary,
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  numberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
  },
  numberStar: {
    fontSize: 11,
    color: LedgerColors.inkPrimary,
  },
  numberText: {
    fontSize: 12,
    color: LedgerColors.inkPrimary,
  },
  nickText: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
  },
  emptyCard: {
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: LedgerMetrics.radiusCard,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: LedgerColors.inkSecondary,
  },
  rightRail: {
    width: 42,
    alignItems: 'center',
    paddingTop: 2,
  },
  railIconBtn: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  letterScroll: {
    flex: 1,
    width: '100%',
  },
  letterScrollContent: {
    alignItems: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  letterBtn: {
    width: 30,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterBtnActive: {
    backgroundColor: LedgerColors.selection,
  },
  letterText: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
  },
  letterTextActive: {
    color: LedgerColors.onSelection,
  },
});
