import { onlineManager } from '@tanstack/react-query';
import { getRepo } from './sheet/repoCache';
import { queryClient } from '@/state/queryClient';
import { useSession } from '@/state/session';
import { markDirty } from './freshness';
import { flush } from './sync/offlineQueue';

/**
 * Pull-to-refresh: send anything still waiting on the phone, then download the Sheet again no matter what the saved copy
 * or Google's change counter say (this is how edits made directly in Google Sheets show up).
 * Returns false when the phone is offline (the saved copy stays on screen).
 */
export async function refreshAll(): Promise<boolean> {
  const { spreadsheetId, templateVersion } = useSession.getState();
  if (!spreadsheetId) return true;
  if (!onlineManager.isOnline()) return false;
  try {
    await flush(getRepo(spreadsheetId, templateVersion));
  } catch {
    /* a failed send stays in the queue and is shown by the sync banner */
  }
  markDirty(spreadsheetId);
  await queryClient.refetchQueries({ queryKey: ['data', spreadsheetId] });
  return true;
}
