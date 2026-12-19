import { useCallback, useRef, useState } from 'react';
import { refreshAll } from '@/services/refresh';

/** Drag-down refresh for any page: `{ refresh, refreshing }`, ready to hand to a RefreshControl. */
export function useRefresh(onOffline?: () => void) {
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    try {
      if (!(await refreshAll())) onOffline?.();
    } catch {
      /* the page keeps showing what it had; the next pull tries again */
    } finally {
      busy.current = false;
      setRefreshing(false);
    }
  }, [onOffline]);
  return { refresh, refreshing };
}
