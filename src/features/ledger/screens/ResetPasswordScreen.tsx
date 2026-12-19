import React, { useCallback, useState } from 'react';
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
import { ConfirmModal } from '../components/ConfirmModal';
import { BackArrowIcon } from '../components/LedgerIcons';
import { NoticeModal } from '../components/NoticeModal';
import { useKeyboardBottomInset } from '../hooks/useKeyboardBottomInset';
import { useUnsavedNavigationGuard } from '../hooks/useUnsavedNavigationGuard';
import { useLedgerState } from '../LedgerStateContext';
import { validateChangePasswordInputs } from '../settingsAndPassword';
import { LedgerColors, LedgerMetrics } from '../theme';

/**
 * S-18 Reset Password screen.
 * Updates the signed-in user's password on the server before showing confirmation.
 */
export function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardBottomInset();
  const { authSession, changeLoginPassword } = useLedgerState();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [reInputPassword, setReInputPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    cancelLabel: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const isDirty =
    currentPassword.length > 0 || newPassword.length > 0 || reInputPassword.length > 0;

  const clearFields = useCallback(() => {
    setCurrentPassword('');
    setNewPassword('');
    setReInputPassword('');
  }, []);

  const hasOpenModal = Boolean(confirmState);

  const navigationGuard = useUnsavedNavigationGuard({
    isDirty,
    hasOpenModal,
    fallbackHref: '/',
    onDismissTopModal: () => {
      if (confirmState) {
        setConfirmState(null);
      }
    },
    onRequestDiscardConfirm: () => {
      setConfirmState({
        title: 'Discard Password Entry?',
        message: 'Clear your entered passwords and return to Home?',
        cancelLabel: 'Keep Editing',
        confirmLabel: 'Discard',
        destructive: true,
        onConfirm: () => {
          setConfirmState(null);
          navigationGuard.confirmDiscardAndExit();
        },
      });
    },
    onBeforeExit: clearFields,
  });

  const handleCancelPress = () => {
    clearFields();
    setErrorMessage(null);
    setStatusMessage(null);
    navigationGuard.allowImmediateExit();
  };

  const handleUpdatePress = async () => {
    if (isSubmitting) return;
    const result = validateChangePasswordInputs(
      currentPassword,
      newPassword,
      reInputPassword,
    );
    if (!result.ok) {
      setStatusMessage(null);
      setErrorMessage(result.error);
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const serverRes = await changeLoginPassword({
        currentPassword,
        newPassword,
      });
      if (!serverRes.ok) {
        setErrorMessage(serverRes.error);
        return;
      }
      clearFields();
      setStatusMessage(serverRes.message);
    } finally {
      setIsSubmitting(false);
    }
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
        <Text style={styles.headerTitle}>Reset Password</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        enabled={Platform.OS !== 'web'}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: isKeyboardVisible ? 20 : Math.max(insets.bottom, 20) },
          ]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardShouldPersistTaps="handled">
        {statusMessage ? (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>{statusMessage}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {authSession ? (
          <Text style={styles.fieldLabel}>
            Account: {authSession.username} (Business {authSession.businessId})
          </Text>
        ) : null}

        <Text style={styles.fieldLabel}>Current Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={currentPassword}
            onChangeText={(text) => {
              setErrorMessage(null);
              setStatusMessage(null);
              setCurrentPassword(text);
            }}
            placeholder="Current Password"
            placeholderTextColor={LedgerColors.inkSecondary}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          {currentPassword.length > 0 ? (
            <Pressable
              onPress={() => setCurrentPassword('')}
              accessibilityRole="button"
              accessibilityLabel="Clear Current Password"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>New Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={newPassword}
            onChangeText={(text) => {
              setErrorMessage(null);
              setStatusMessage(null);
              setNewPassword(text);
            }}
            placeholder="New Password"
            placeholderTextColor={LedgerColors.inkSecondary}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          {newPassword.length > 0 ? (
            <Pressable
              onPress={() => setNewPassword('')}
              accessibilityRole="button"
              accessibilityLabel="Clear New Password"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>Re Input Password</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={reInputPassword}
            onChangeText={(text) => {
              setErrorMessage(null);
              setStatusMessage(null);
              setReInputPassword(text);
            }}
            placeholder="Re Input Password"
            placeholderTextColor={LedgerColors.inkSecondary}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          {reInputPassword.length > 0 ? (
            <Pressable
              onPress={() => setReInputPassword('')}
              accessibilityRole="button"
              accessibilityLabel="Clear Re Input Password"
              style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.buttonRow}>
          <Pressable
            onPress={handleCancelPress}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={handleUpdatePress}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel="Update"
            style={({ pressed }) => [
              styles.updateBtn,
              isSubmitting && { opacity: 0.6 },
              pressed && !isSubmitting && { opacity: 0.88 },
            ]}>
            <Text style={styles.updateText}>{isSubmitting ? 'Updating…' : 'Update'}</Text>
          </Pressable>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>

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

      <NoticeModal visible={false} title="" message="" onClose={() => {}} />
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
    paddingBottom: 14,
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
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: LedgerMetrics.formMarginH,
    paddingBottom: 28,
  },
  successBanner: {
    backgroundColor: LedgerColors.totalHighlight,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  successText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  errorBanner: {
    backgroundColor: '#FBEAEA',
    borderWidth: 1,
    borderColor: LedgerColors.error,
    borderRadius: LedgerMetrics.radiusInput,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '700',
    color: LedgerColors.error,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: LedgerColors.inkSecondary,
    marginBottom: 5,
    marginTop: LedgerMetrics.fieldGapV,
  },
  inputRow: {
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
  input: {
    flex: 1,
    fontSize: 16,
    color: LedgerColors.inkPrimary,
  },
  clearBtn: {
    width: LedgerMetrics.clearHitSize,
    height: LedgerMetrics.inputHeight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: LedgerColors.inkSecondary,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 26,
  },
  cancelBtn: {
    flex: 1,
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.inputFill,
    borderWidth: 1,
    borderColor: LedgerColors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: LedgerColors.inkPrimary,
  },
  updateBtn: {
    flex: 1,
    height: LedgerMetrics.primaryControlHeight,
    borderRadius: LedgerMetrics.radiusPill,
    backgroundColor: LedgerColors.action,
    justifyContent: 'center',
    alignItems: 'center',
  },
  updateText: {
    fontSize: 15,
    fontWeight: '800',
    color: LedgerColors.onAction,
  },
});
