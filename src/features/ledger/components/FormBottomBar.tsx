import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LedgerColors, LedgerMetrics } from '../theme';
import { FooterActionIcon } from './LedgerIcons';

interface FormBottomBarProps {
  onList: () => void;
  onNew: () => void;
  onDelete: () => void;
  onSave: () => void;
  canDelete?: boolean;
}

/**
 * Shared 4-action footer bar for S-04 Employee, S-05 Products, and S-06 Accounts.
 * Action order: List / New / Delete / Save.
 */
export function FormBottomBar({
  onList,
  onNew,
  onDelete,
  onSave,
  canDelete = true,
}: FormBottomBarProps) {
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={onList}
        accessibilityRole="button"
        accessibilityLabel="List"
        style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}>
        <FooterActionIcon kind="list" />
        <Text style={styles.actionLabel}>List</Text>
      </Pressable>

      <Pressable
        onPress={onNew}
        accessibilityRole="button"
        accessibilityLabel="New"
        style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}>
        <FooterActionIcon kind="new" />
        <Text style={styles.actionLabel}>New</Text>
      </Pressable>

      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel="Delete"
        style={({ pressed }) => [
          styles.actionBtn,
          !canDelete && styles.disabledBtn,
          pressed && styles.pressed,
        ]}>
        <FooterActionIcon
          kind="delete"
          color={canDelete ? LedgerColors.error : LedgerColors.inkSecondary}
        />
        <Text
          style={[
            styles.actionLabel,
            canDelete ? styles.deleteLabel : styles.disabledLabel,
          ]}>
          Delete
        </Text>
      </Pressable>

      <Pressable
        onPress={onSave}
        accessibilityRole="button"
        accessibilityLabel="Save"
        style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
        <FooterActionIcon kind="save" color={LedgerColors.onAction} />
        <Text style={styles.saveLabel}>Save</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: LedgerColors.canvasSurface,
    borderTopWidth: 1,
    borderTopColor: LedgerColors.dividerHairline,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: 10,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  saveBtn: {
    flex: 1,
    minHeight: LedgerMetrics.primaryControlHeight,
    borderRadius: 10,
    backgroundColor: LedgerColors.action,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  pressed: {
    opacity: 0.78,
  },
  disabledBtn: {
    opacity: 0.55,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  deleteLabel: {
    color: LedgerColors.error,
  },
  disabledLabel: {
    color: LedgerColors.inkSecondary,
  },
  saveLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
});
