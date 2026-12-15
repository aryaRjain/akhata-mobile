import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LedgerColors, LedgerMetrics } from '../theme';

interface NoticeModalProps {
  visible: boolean;
  title: string;
  message: string;
  onClose: () => void;
}

export function NoticeModal({ visible, title, message, onClose }: NoticeModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.okButton, pressed && { opacity: 0.85 }]}>
            <Text style={styles.okText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: LedgerColors.modalScrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: LedgerColors.canvasSurface,
    borderRadius: LedgerMetrics.radiusDialog,
    padding: 20,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: LedgerColors.inkPrimary,
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    color: LedgerColors.inkSecondary,
    lineHeight: 21,
    marginBottom: 18,
  },
  okButton: {
    alignSelf: 'flex-end',
    backgroundColor: LedgerColors.action,
    borderRadius: LedgerMetrics.radiusPill,
    paddingHorizontal: 24,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  okText: {
    color: LedgerColors.onAction,
    fontSize: 14,
    fontWeight: '600',
  },
});
