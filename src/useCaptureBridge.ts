import { useEffect } from "react";
import { isTauri } from "./lib/backend";

/**
 * The two ways something outside the window asks for the capture sheet: the tray icon and Ctrl+Alt+N from the Rust
 * side, and an `atonacht://` link from the Android widget or the share sheet. Both are Tauri-only, so on the web and
 * on first run there is nothing to listen to and no dynamic import is attempted.
 */
export function useCaptureBridge(setCapture: (text: string) => void, openTab: (name: "tasks" | "home") => void) {
  useEffect(() => {
    if (!isTauri()) return;
    let off: (() => void) | undefined;
    import("@tauri-apps/api/event")
      .then(({ listen }) => listen("quick-capture", () => setCapture("")))
      .then((u) => (off = u))
      .catch(() => {});
    return () => off?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTauri()) return;
    let off: (() => void) | undefined;
    import("@tauri-apps/plugin-deep-link")
      .then(async (d) => {
        const open = (urls: string[] | null) => {
          for (const raw of urls ?? []) {
            try {
              const url = new URL(raw);
              if (url.host === "capture") setCapture(url.searchParams.get("text") ?? "");
              else if (url.host === "tasks") openTab("tasks");
              else if (url.host === "home") openTab("home");
            } catch {
              /* not a URL we understand */
            }
          }
        };
        open(await d.getCurrent());
        off = await d.onOpenUrl(open);
      })
      .catch(() => {});
    return () => off?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
