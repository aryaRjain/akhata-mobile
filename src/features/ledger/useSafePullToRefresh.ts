import React, { useCallback, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  RefreshControl,
} from 'react-native';
import { useLedgerState } from './LedgerStateContext';
import { LedgerColors } from './theme';

/**
 * Safe Pull-to-Refresh hook that only allows refreshing when the user begins
 * a downward pull from the very top of the list (`offsetY <= 2`). Scrolling up
 * from further down in a long list will never accidentally trigger a refresh.
 */
export function useSafePullToRefresh() {
  const { syncNow, authSession } = useLedgerState();
  const [refreshing, setRefreshing] = useState(false);
  const [canPull, setCanPull] = useState(true);
  const scrollYRef = useRef(0);
  const dragStartedAtTopRef = useRef(true);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    scrollYRef.current = y;
    if (y > 2 && canPull) {
      setCanPull(false);
    }
  }, [canPull]);

  const onScrollBeginDrag = useCallback(() => {
    const atTop = scrollYRef.current <= 2;
    dragStartedAtTopRef.current = atTop;
    setCanPull(atTop);
  }, []);

  const onScrollEndDrag = useCallback(() => {
    if (scrollYRef.current <= 2) {
      setCanPull(true);
    }
  }, []);

  const onMomentumScrollEnd = useCallback(() => {
    if (scrollYRef.current <= 2) {
      setCanPull(true);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    if (!authSession || !dragStartedAtTopRef.current || scrollYRef.current > 2) {
      return;
    }
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }, [authSession, syncNow]);

  const refreshControl = authSession
    ? React.createElement(RefreshControl, {
        refreshing,
        onRefresh: handleRefresh,
        enabled: canPull,
        tintColor: LedgerColors.strongSurface,
        colors: [LedgerColors.strongSurface],
      })
    : undefined;

  return {
    refreshControl,
    scrollProps: {
      onScroll,
      onScrollBeginDrag,
      onScrollEndDrag,
      onMomentumScrollEnd,
      scrollEventThrottle: 16,
    },
  };
}
