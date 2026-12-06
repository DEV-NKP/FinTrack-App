import { useEffect, useMemo, useState } from 'react';
import { pendingFor, QueueState, subscribe } from '@/services/sync/offlineQueue';
import { useSession } from '@/state/session';

/** Queue state for the ACTIVE profile's Sheet. */
export function useQueue(): QueueState {
  const [s, setS] = useState<QueueState>({ pending: [], conflicts: [] });
  const id = useSession((x) => x.spreadsheetId);
  useEffect(() => subscribe(setS), []);
  return useMemo(() => (id ? pendingFor(id, s) : s), [s, id]);
}
/** All queued changes on this phone, for every profile. */
export function useAllQueue(): QueueState {
  const [s, setS] = useState<QueueState>({ pending: [], conflicts: [] });
  useEffect(() => subscribe(setS), []);
  return s;
}
