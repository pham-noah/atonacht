import { useEffect, useRef, useState } from "react";
import { pushBack } from "./lib/back";

/**
 * The phone menu, which is a sidebar on a wide screen and a modal drawer everywhere else.
 *
 * Everything the drawer needs beyond its markup lives here: the back gesture closes it before it changes screen,
 * Escape closes it too, and focus goes back to the button that opened it — a modal that cannot be dismissed from the
 * keyboard, or that strands the keyboard inside a panel that is now off-screen, is a trap.
 */
export function useDrawer() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => (open ? pushBack(() => (setOpen(false), true)) : undefined), [open]);

  useEffect(() => {
    if (!open) {
      if (wasOpen.current) button.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return { open, setOpen, button };
}
