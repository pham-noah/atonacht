import { useEffect, useRef } from "react";

/** Open today's note straight away when Settings asks for it — once per launch, not on every pref change. */
export function useLaunchToday(enabled: boolean, open: () => void) {
  const launched = useRef(false);
  useEffect(() => {
    if (!enabled || launched.current) return;
    launched.current = true;
    open();
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
}
