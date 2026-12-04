import { useEffect, useState } from 'react';
import { QueueState, subscribe } from '@/services/sync/offlineQueue';
export function useQueue(): QueueState { const [s, setS] = useState<QueueState>({ pending: [], conflicts: [] }); useEffect(() => subscribe(setS), []); return s; }
