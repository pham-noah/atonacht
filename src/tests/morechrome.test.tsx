// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

/** A vault with one task per note, and #work in two of the four notes. */
async function boot() {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem("atonacht.prefs", JSON.stringify({ onboarded: true, root: "demo", theme: "solid", startupCache: false }));
  localStorage.setItem("atonacht.demo", JSON.stringify({ dirs: ["Work", "Home"], files: {
    "Work/A.md": { content: "# A\n\n- [ ] Alpha\n- [ ] Beta\n", mtime: Date.now() },
    "Work/B.md": { content: "# B\n\n- [ ] Gamma #work\n", mtime: Date.now() },
    "Work/C.md": { content: "# C\n\n- [ ] Delta #work\n", mtime: Date.now() },
    "Home/D.md": { content: "# D\n\n- [ ] Epsilon\n", mtime: Date.now() },
    "Home/Empty.md": { content: "# Empty sections\n\n## Plan\n\n## Notes\n\n- [ ] Milk\n", mtime: Date.now() },
  } }));
  // a phone: the board and the drawer are the narrow layout
  window.matchMedia = ((q: string) => ({ matches: !q.includes("min-width: 900px"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const { default: App } = await import("../App");
  render(<App />);
  await screen.findByText("Home", { selector: "h1" });
}

const columns = () => [...document.querySelectorAll(".kcol")] as HTMLElement[];
const visible = () => columns().filter((c) => !c.className.includes("hidden"));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("the board on a phone", () => {
  it("shows one column at a time, and the pills say which", async () => {
    await boot();
    const tabsEl = document.querySelector(".tabs")! as HTMLElement;
    fireEvent.click(within(tabsEl).getByRole("button", { name: "Board" }));
    await screen.findByText("Alpha");

    const seg = document.querySelector(".colpager")! as HTMLElement;
    // the heading names the column you are reading; the others are dots
    expect(seg.querySelector(".cptitle")!.textContent).toBe("To do · 6");
    const tabs = within(seg).getAllByRole("button");
    expect(tabs.map((t) => t.getAttribute("aria-label"))).toEqual(["To do", "Doing", "Done"]);

    // stacked, only one on screen — six cards were four sideways swipes inside a column before this
    expect(columns()).toHaveLength(3);
    expect(visible()).toHaveLength(1);
    expect(visible()[0].getAttribute("aria-label")).toBe("To do");

    fireEvent.click(within(seg).getByRole("button", { name: "Done" }));
    expect(visible()).toHaveLength(1);
    expect(visible()[0].getAttribute("aria-label")).toBe("Done");
    // the pressed button is what a screen reader hears: the columns are list items, so they cannot be tab panels
    expect(within(seg).getByRole("button", { name: "Done" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(seg).getByRole("button", { name: "To do" }).getAttribute("aria-pressed")).toBe("false");
    // jsdom does not apply CSS, so the check is the class the stylesheet keys off
    expect(columns().find((c) => c.getAttribute("aria-label") === "To do")!.className).toContain("hidden");
  });
});

describe("the reading view", () => {
  it("drops a heading with nothing under it, so a fresh daily note is not three bold words", async () => {
    await boot();
    const tabsEl = document.querySelector(".tabs")! as HTMLElement;
    fireEvent.click(within(tabsEl).getByRole("button", { name: "Notes" }));
    fireEvent.click(await screen.findByText("Empty sections"));
    await screen.findByText("Milk");

    expect(screen.queryByText("Plan")).toBeNull(); // empty, so it is not shown at all
    expect(screen.getByText("Notes")).toBeTruthy(); // this one has a task under it
    // the index of every block in the preview is the index into what was rendered: filtering the array would
    // make double-clicking a line edit the wrong one
    const shown = [...document.querySelectorAll<HTMLElement>(".preview [data-block]")].map((e) => Number(e.dataset.block));
    expect(shown).toEqual(shown.slice().sort((a, b) => a - b));
  });
});

describe("the command palette", () => {
  it("does not label every row an action, because every row is one", async () => {
    await boot();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const rows = await screen.findAllByRole("option").catch(() => []);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => /Action/.test(r.textContent ?? ""))).toBe(false);
  });
});

describe("the drawer on a phone", () => {
  it("is a modal dialog while it is open: named, announced as expanded, closed by Escape, focus handed back", async () => {
    await boot();
    const menu = screen.getByRole("button", { name: "Open the menu" });
    const side = document.getElementById("app-sidebar")!;
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(menu.getAttribute("aria-controls")).toBe("app-sidebar");
    expect(side.hasAttribute("inert")).toBe(true); // shut: Tab must not wander into an off-screen panel
    expect(side.hasAttribute("role")).toBe(false); // and nothing announces a panel that is not there

    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(side.getAttribute("role")).toBe("dialog"); // it is a drawer at this width, not a sidebar
    expect(side.getAttribute("aria-label")).toBe("Menu");
    expect(side.getAttribute("aria-modal")).toBe("true");
    expect(side.hasAttribute("inert")).toBe(false);
    expect(document.querySelector(".main")!.hasAttribute("inert")).toBe(true); // the page behind it is out of reach
    expect(document.activeElement).toBe(side);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(menu.getAttribute("aria-expanded")).toBe("false"));
    expect(side.hasAttribute("inert")).toBe(true);
    expect(document.querySelector(".main")!.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(menu);
  });
});

describe("tags", () => {
  it("counts the notes that carry a tag, not the whole vault, and says which notes they are", async () => {
    await boot();
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tags" }));

    expect(await screen.findByText("1 tag in 2 notes")).toBeTruthy();
    expect(screen.getByText("#work")).toBeTruthy();
    expect(screen.getByText("B · C")).toBeTruthy(); // where it lives, on the row itself
    // the bar names where it goes — and it goes there, instead of walking back through whatever came before
    expect(document.querySelector(".bar .barlabel")!.textContent).toBe("Home");
    fireEvent.click(document.querySelector(".bar .ib")! as HTMLElement);
    expect(await screen.findByText("Home", { selector: "h1" })).toBeTruthy();
  });
});
