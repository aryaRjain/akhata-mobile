import { usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { resolveBackNavigationDecision } from '../masterData';

interface UseUnsavedNavigationGuardOptions {
  isDirty: boolean;
  hasOpenModal: boolean;
  onDismissTopModal: () => void;
  onRequestDiscardConfirm: () => void;
  onBeforeExit?: () => void;
  fallbackHref?:
    | '/'
    | '/reports/ledger'
    | '/transactions/sales'
    | '/transactions/purchase'
    | '/transactions/receipts'
    | '/transactions/payments'
    | '/transactions/jv'
    | '/transactions/uchlak';
}

/**
 * Coordinates form Back button, Android hardware Back, and Web browser Back/popstate:
 * - Always dismisses an open picker/dialog first.
 * - Shows a single discard confirmation dialog when navigating away with unsaved changes.
 * - Executes Discard/Save exit cleanly once without browser history traps or duplicate alerts.
 */
export function useUnsavedNavigationGuard({
  isDirty,
  hasOpenModal,
  onDismissTopModal,
  onRequestDiscardConfirm,
  onBeforeExit,
  fallbackHref = '/',
}: UseUnsavedNavigationGuardOptions) {
  const router = useRouter();
  const [allowExit, setAllowExit] = useState(false);
  const pendingRepeatRef = useRef<(() => void) | null>(null);
  const queuedExitRef = useRef<(() => void) | null>(null);

  const navigateSafelyBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallbackHref);
    }
  }, [router, fallbackHref]);

  const shouldPrevent = !allowExit && (hasOpenModal || isDirty);

  const disablePrevention = usePreventRemove(shouldPrevent, ({ repeat }) => {
    const decision = resolveBackNavigationDecision({ hasOpenModal, isDirty });
    if (decision === 'dismiss-modal') {
      pendingRepeatRef.current = null;
      onDismissTopModal();
      return;
    }
    if (decision === 'confirm-discard') {
      pendingRepeatRef.current = repeat;
      onRequestDiscardConfirm();
      return;
    }
    repeat();
  });

  useEffect(() => {
    if (!allowExit) return;
    const exitAction = queuedExitRef.current;
    queuedExitRef.current = null;
    if (exitAction) {
      exitAction();
    }
  }, [allowExit]);

  const triggerBack = useCallback(() => {
    const decision = resolveBackNavigationDecision({ hasOpenModal, isDirty });
    if (decision === 'dismiss-modal') {
      pendingRepeatRef.current = null;
      onDismissTopModal();
      return true;
    }
    if (decision === 'confirm-discard') {
      pendingRepeatRef.current = null;
      onRequestDiscardConfirm();
      return true;
    }
    onBeforeExit?.();
    navigateSafelyBack();
    return true;
  }, [hasOpenModal, isDirty, onDismissTopModal, onRequestDiscardConfirm, onBeforeExit, navigateSafelyBack]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', triggerBack);
    return () => sub.remove();
  }, [triggerBack]);

  const cancelPendingNavigation = useCallback(() => {
    pendingRepeatRef.current = null;
  }, []);

  const confirmDiscardAndExit = useCallback(() => {
    onBeforeExit?.();
    const repeatFn = pendingRepeatRef.current;
    pendingRepeatRef.current = null;
    queuedExitRef.current = () => {
      if (repeatFn) {
        repeatFn();
      } else {
        navigateSafelyBack();
      }
    };
    disablePrevention();
    setAllowExit(true);
  }, [onBeforeExit, disablePrevention, navigateSafelyBack]);

  const allowImmediateExit = useCallback(() => {
    onBeforeExit?.();
    pendingRepeatRef.current = null;
    queuedExitRef.current = () => {
      navigateSafelyBack();
    };
    disablePrevention();
    setAllowExit(true);
  }, [onBeforeExit, disablePrevention, navigateSafelyBack]);

  return {
    triggerBack,
    cancelPendingNavigation,
    confirmDiscardAndExit,
    allowImmediateExit,
  };
}
