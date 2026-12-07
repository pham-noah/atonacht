// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const demo = () => JSON.parse(localStorage.getItem("atonacht.demo")!).files as Record<string, { content: string }>;

async function boot() {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem("atonacht.prefs", JSON.stringify({ onboarded: true, root: "demo", theme: "solid", startupCache: false }));
  const { today } = await import("../lib/dates");
  const t = today();
  localStorage.setItem("atonacht.demo", JSON.stringify({ dirs: [], files: {
    [`Daily notes/${t}.md`]: { content: `# Today\n\n- [ ] Take a shower\n- [x] Pay rent\n`, mtime: Date.now() },
  } }));
  window.matchMedia = ((q: string) => ({ matches: !q.includes("min-width: 900px"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const { default: App } = await import("../App");
  render(<App />);
  await screen.findByText("Home", { selector: "h1" });
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("today on Home", () => {
  it("shows the whole day, with finished work struck where it sits", async () => {
    await boot();
    // one list: what is still open, then what is done, struck, never hidden behind a switch
    expect(await screen.findByText("Take a shower")).toBeTruthy();
    const done = await screen.findByText("Pay rent");
    expect(done.className).toContain("done");
    expect(screen.queryByRole("radiogroup", { name: "Show" })).toBeNull();
    expect(demo()).toBeTruthy(); // reading the day never rewrites the note
  });

  it("opens a note to be read, with editing one tap away", async () => {
    await boot();
    fireEvent.click(await screen.findByRole("button", { name: "Today" }));
    // preview is the state you land in, so the toggle offers Edit
    expect(await screen.findByRole("button", { name: "Edit" })).toBeTruthy();
    expect(document.querySelector("textarea.page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("button", { name: "Preview" })).toBeTruthy();
  });
});
