import { useEffect } from "react";

/** Empty the trash of notes older than the chosen number of days: once at start, then every six hours. */
export function useTrashSweep(enabled: boolean, days: number, sweep: (days: number) => Promise<unknown>) {
  useEffect(() => {
    if (!enabled || days <= 0) return;
    const run = () => void sweep(days).catch(() => {});
    run();
    const t = setInterval(run, 6 * 36e5);
    return () => clearInterval(t);
  }, [enabled, days]); // eslint-disable-line react-hooks/exhaustive-deps
}
