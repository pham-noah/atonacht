/**
 * The one shape of `fetch` the app is written against: enough for a GET with headers, and enough for the GitHub writes
 * that also send a method and a body. Everything that talks to the network takes one of these instead of reaching for
 * the global, which is what makes those modules testable without a server.
 */
export type Fetcher = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The browser's own fetch. On the desktop and on Android the webview blocks cross-origin calls and the request has to
 * go through Rust (`invoke`), which is why the callers below swap this out on Tauri.
 */
export const browserFetcher = () => window.fetch.bind(window) as unknown as Fetcher;
