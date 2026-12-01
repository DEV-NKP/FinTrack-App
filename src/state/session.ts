import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SessionState {
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  email: string | null;
  connect: (id: string, url: string, email?: string) => void;
  disconnect: () => void;
}
/** Only non-secret pointers live here. OAuth tokens are in SecureStore; all finance data lives in the Sheet. */
export const useSession = create<SessionState>()(persist(
  (set) => ({
    spreadsheetId: null, spreadsheetUrl: null, email: null,
    connect: (id, url, email) => set({ spreadsheetId: id, spreadsheetUrl: url, email: email ?? null }),
    disconnect: () => set({ spreadsheetId: null, spreadsheetUrl: null, email: null }),
  }),
  { name: 'fintrack.session.v1', storage: createJSONStorage(() => AsyncStorage) },
));
