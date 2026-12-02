import { useEffect, useRef, useState } from "react";
import { Fetcher, Probe, SyncStatus, alternateLoopback, describeSyncError, fetchSyncStatus, probeCandidates, probeUrl, scanSyncthing } from "../lib/syncthing";
import { isTauri } from "../lib/backend";
import { usePrefs } from "../prefs";
import { syncthingFetcher } from "../lib/syncthingFetch";

/**
 * Everything the Syncthing panel does with the network: the connection test, the re-check while the panel is open,
 * the address scan and the Rust self-test.
 *
 * Kept apart from the markup so the panel reads as a form and a few tables, and so each of these can be reasoned
 * about on its own — the test alone has three ways to fail and a fourth way to half-succeed.
 */
export function useSyncStatus() {
  const { prefs, setPrefs } = usePrefs();
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [probes, setProbes] = useState<Probe[]>([]);
  const [scan, setScan] = useState<Probe[] | null>(null);
  const [ips, setIps] = useState<string[]>([]);
  const [selfTest, setSelfTest] = useState("");
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const lastCheck = useRef<(() => void) | null>(null);
  const [, tick] = useState(0);

  const check = async (silent = false) => {
    if (!silent) {
      setBusy(true);
      setErr("");
      setNote("");
      setProbes([]);
    }
    // In the app this runs in Rust, so there is no plugin scope and no CORS to get wrong; the browser demo uses fetch.
    const f: Fetcher = await syncthingFetcher();
    // 127.0.0.1 and localhost are the same machine but not always the same listener, so try the other spelling before
    // giving up, and keep whichever answered.
    const tries = [prefs.syncthingUrl];
    const alt = alternateLoopback(prefs.syncthingUrl);
    if (alt) tries.push(alt);
    let last = "";
    try {
      for (const url of tries) {
        try {
          setStatus(await fetchSyncStatus(url, prefs.syncthingKey, f));
          setCheckedAt(Date.now());
          setErr("");
          if (url !== prefs.syncthingUrl) {
            setPrefs({ syncthingUrl: url });
            setNote(`Syncthing answered at ${url.replace(/\/+$/, "")} — that address is saved now.`);
          }
          return;
        } catch (e) {
          last = e instanceof Error ? e.message : String(e);
          // a rejected key will be rejected everywhere: no point trying the other spelling
          if (/rejected the API key|\b401\b|\b403\b/i.test(last)) break;
        }
      }
      setStatus(null);
      setErr(describeSyncError(last, prefs.syncthingUrl) + (isTauri() ? "" : " The browser demo cannot reach Syncthing at all."));
      if (silent) return; // the re-check says it broke; leave the diagnosis to a deliberate Test
      // What answered where: this is the difference between "no Syncthing", "wrong key" and "the GUI speaks HTTPS".
      const seen = await Promise.all(probeCandidates(prefs.syncthingUrl).map((u) => probeUrl(u, prefs.syncthingKey, f)));
      setProbes(seen);
      const working = seen.find((p) => p.health === "ok" && p.key === "accepted");
      if (working && working.url !== prefs.syncthingUrl) {
        setPrefs({ syncthingUrl: working.url });
        setNote(`That address works, so it is saved: ${working.url}`);
      }
    } finally {
      if (!silent) setBusy(false);
    }
  };

  lastCheck.current = () => { if (!busy) void check(true); };

  useEffect(() => {
    if (!status) return;
    // A status that never changes looks the same whether it is live or stale, so re-read it while the panel is open.
    const beat = setInterval(() => { lastCheck.current?.(); tick((n) => n + 1); }, 10000);
    return () => clearInterval(beat);
  }, [status]);

  const runSelfTest = async () => {
    setSelfTest("Running…");
    if (!isTauri()) { setSelfTest("Only the installed app can run this."); return; }
    const { invoke } = await import("@tauri-apps/api/core");
    try {
      setSelfTest((await invoke<string>("sync_selftest")) as string);
    } catch (e) {
      setSelfTest(String(e instanceof Error ? e.message : e));
    }
  };

  const runScan = async () => {
    setBusy(true);
    setScan(null);
    try {
      const f: Fetcher = await syncthingFetcher();
      let found: string[] = [];
      if (isTauri()) {
        const { invoke } = await import("@tauri-apps/api/core");
        found = (await invoke<string[]>("local_ips").catch(() => [])) ?? [];
      }
      setIps(found);
      setScan(await scanSyncthing(prefs.syncthingUrl, found, f));
    } finally {
      setBusy(false);
    }
  };

  return { status, err, busy, note, probes, scan, ips, selfTest, checkedAt, check, runSelfTest, runScan };
}
