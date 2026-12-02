import { useEffect, useRef, useState } from "react";

/**
 * Which way the new tab slides in from. Returns the direction for as long as the animation runs and null otherwise, so
 * the content carries a `slide-l` / `slide-r` class and nothing else has to know about timing.
 */
export function useTabSlide(current: string, tabs: string[]) {
  const [slide, setSlide] = useState<"l" | "r" | null>(null);
  const lastTab = useRef(tabs.indexOf(current));
  const key = tabs.join("|");
  useEffect(() => {
    const i = tabs.indexOf(current);
    if (i >= 0 && lastTab.current >= 0 && i !== lastTab.current) {
      setSlide(i > lastTab.current ? "r" : "l");
      const t = setTimeout(() => setSlide(null), 220);
      lastTab.current = i;
      return () => clearTimeout(t);
    }
    lastTab.current = i;
  }, [current, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return slide;
}
