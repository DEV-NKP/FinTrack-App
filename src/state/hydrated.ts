import { useEffect, useState } from 'react';
import { useAlerts } from './alerts';
import { usePrefs } from './prefs';
import { useSession } from './session';

const stores = [usePrefs, useSession, useAlerts];
export function useHydrated(): boolean {
  const [ok, setOk] = useState(() => stores.every((s) => s.persist.hasHydrated()));
  useEffect(() => {
    if (ok) return;
    const check = () => {
      if (stores.every((s) => s.persist.hasHydrated())) setOk(true);
    };
    const unsubs = stores.map((s) => s.persist.onFinishHydration(check));
    check();
    return () => unsubs.forEach((u) => u());
  }, [ok]);
  return ok;
}
