import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LedgerColors, LedgerMetrics } from '../theme';

export interface MasterPickerOption {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
}

interface MasterListPickerModalProps {
  visible: boolean;
  title: string;
  searchPlaceholder: string;
  options: MasterPickerOption[];
  selectedId?: string | null;
  emptyText?: string;
  allowNumericToggle?: boolean;
  onClose: () => void;
  onSelect: (option: MasterPickerOption) => void;
}

/**
 * Reusable M-03 searchable picker dialog used for:
 * - Employee List (S-04)
 * - Select UoM (S-05)
 * - Select Group (S-06)
 */
export function MasterListPickerModal({
  visible,
  title,
  searchPlaceholder,
  options,
  selectedId,
  emptyText = 'No matching entries',
  allowNumericToggle = false,
  onClose,
  onSelect,
}: MasterListPickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      {visible ? (
        <MasterListPickerContent
          title={title}
          searchPlaceholder={searchPlaceholder}
          options={options}
          selectedId={selectedId}
          emptyText={emptyText}
          allowNumericToggle={allowNumericToggle}
          onClose={onClose}
          onSelect={onSelect}
        />
      ) : null}
    </Modal>
  );
}

function MasterListPickerContent({
  title,
  searchPlaceholder,
  options,
  selectedId,
  emptyText,
  allowNumericToggle,
  onClose,
  onSelect,
}: Omit<MasterListPickerModalProps, 'visible'>) {
  const [query, setQuery] = useState('');
  const [numericKb, setNumericKb] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.title} ${opt.subtitle ?? ''} ${opt.badge ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  return (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{title}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={`Close ${title}`}
            style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.searchBarRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={searchPlaceholder}
            placeholderTextColor={LedgerColors.inkSecondary}
            keyboardType={numericKb ? 'number-pad' : 'default'}
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityLabel="Clear search"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
          {allowNumericToggle ? (
            <Pressable
              onPress={() => setNumericKb((v) => !v)}
              accessibilityLabel="KBToggle"
              style={[styles.kbToggle, numericKb && styles.kbToggleActive]}>
              <Text style={styles.kbToggleText}>#</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled">
          {filtered.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>{emptyText}</Text>
            </View>
          ) : (
            filtered.map((opt) => {
              const selected = selectedId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => onSelect(opt)}
                  style={({ pressed }) => [
                    styles.card,
                    selected && styles.cardSelected,
                    pressed && { opacity: 0.85 },
                  ]}>
                  <View style={styles.cardRow}>
                    <View style={styles.cardMain}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {opt.title}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={styles.cardSubtitle} numberOfLines={1}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {opt.badge ? (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{opt.badge}</Text>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              );
            })
          )}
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
    paddingHorizontal: 16,
    paddingVertical: 32,
  },
  sheet: {
    width: '100%',
    maxWidth: 390,
    maxHeight: '82%',
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
    flex: 1,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  searchBarRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: LedgerColors.inputFill,
    borderRadius: LedgerMetrics.radiusInput,
    borderWidth: 1,
    borderColor: LedgerColors.outlineMuted,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 10,
    gap: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: LedgerColors.inkPrimary,
    paddingVertical: 6,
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
  kbToggle: {
    width: 38,
    height: 38,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kbToggleActive: {
    backgroundColor: LedgerColors.selection,
  },
  kbToggleText: {
    fontSize: 18,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: 6,
  },
  card: {
    backgroundColor: LedgerColors.cardNeutral,
    borderRadius: LedgerMetrics.radiusCard,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  cardSelected: {
    borderColor: LedgerColors.inkPrimary,
    backgroundColor: LedgerColors.totalHighlight,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardMain: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  cardSubtitle: {
    fontSize: 12,
    color: LedgerColors.inkSecondary,
    marginTop: 2,
  },
  badge: {
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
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
    fontWeight: '500',
  },
});
