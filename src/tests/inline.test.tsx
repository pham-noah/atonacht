// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const files = () => JSON.parse(localStorage.getItem("atonacht.demo")!).files as Record<string, { content: string }>;
const side = () => within(document.querySelector(".side") as HTMLElement);
const prefs = (extra: Record<string, unknown> = {}) => JSON.stringify({ onboarded: true, root: "demo", theme: "solid", carryDismissed: "", ...extra });

async function boot(seed: Record<string, string>) {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem("atonacht.prefs", prefs());
  localStorage.setItem("atonacht.demo", JSON.stringify({ dirs: Object.keys(seed), files: Object.fromEntries(Object.entries(seed).map(([p, content]) => [p, { content, mtime: Date.now() }])) }));
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const { default: App } = await import("../App");
  render(<App />);
  await screen.findByText("Home", { selector: "h1" });
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("calendar shows the day's own tasks", () => {
  it("lists tasks written in the selected day's note, not only the ones with a due date", async () => {
    // seed the real day: a hardcoded date quietly becomes "yesterday" when a run crosses midnight
    const { today } = await import("../lib/dates");
    const t = today();
    await boot({
      [`Daily notes/${t}.md`]: `# Today\n\n## Plan\n- [ ] Take a shower\n- [ ] Buy milk @due(${t})\n\n## Notes\n## Done\n`,
      "Personal/Packing list.md": `- [ ] Passport @due(${t})\n`,
    });
    fireEvent.click(side().getAllByRole("button", { name: /^Calendar/ })[0]);
    // today is the seeded day in the test's clock; the card is for whatever day is selected
    const card = (await screen.findByRole("button", { name: /Open note|Create note/ })).closest("section")!;
    // the folder is read asynchronously: wait for the day's tasks instead of assuming they are already parsed
    expect(await within(card).findByText("Take a shower")).toBeTruthy(); // no due date, but it lives in that note
    expect(await within(card).findByText("Buy milk")).toBeTruthy();
    expect(await within(card).findByText("Passport")).toBeTruthy(); // and tasks due that day from other notes
  });
});

describe("links in the preview", () => {
  it("opens a web link from the note in the browser", async () => {
    const opened = vi.spyOn(window, "open").mockReturnValue(null);
    await boot({ "Personal/Reading.md": "# Reading\n\nSee [Google](https://google.com) and try it.\n" });
    fireEvent.click(side().getAllByRole("button", { name: /^Notes$/ })[0]);
    fireEvent.click(await screen.findByText("Reading", { selector: ".nt" }));
    await screen.findByRole("button", { name: "Edit" }); // the note is open in preview

    fireEvent.click(await screen.findByText("Google"));
    await waitFor(() => expect(opened).toHaveBeenCalledWith("https://google.com", "_blank", "noopener,noreferrer"));
    opened.mockRestore();
  });

  it("follows a wiki link by the note's title, not just its file name", async () => {
    await boot({
      "Thesis/Deep work.md": "# Methods notes\n\nLong paragraph.\n",
      "Thesis/Plan.md": "# Plan\n\nGo to [[Methods notes]] next.\n",
    });
    fireEvent.click(side().getAllByRole("button", { name: /^Notes$/ })[0]);
    fireEvent.click(await screen.findByText("Plan", { selector: ".nt" }));
    await screen.findByRole("button", { name: "Edit" });

    fireEvent.click(await screen.findByText("Methods notes", { selector: "a.wl" }));
    // the editor now shows the other note: its heading, and its own source in the bar
    expect(await screen.findByText("Long paragraph.")).toBeTruthy();
  });
});

describe("blocks the preview used to flatten", () => {
  it("draws a quote, an ordered list, a rule and a table as themselves", async () => {
    await boot({
      "Thesis/Rich.md":
        "# Rich\n\n> Ship it on Friday\n> and tell nobody\n\n1. Draft\n2. Review\n\n---\n\n| Item | Cost |\n|:--|--:|\n| Venue | 200 |\n| Cake | 35 |\n",
    });
    fireEvent.click(side().getAllByRole("button", { name: /^Notes$/ })[0]);
    fireEvent.click(await screen.findByText("Rich", { selector: ".nt" }));
    await screen.findByRole("button", { name: "Edit" });

    expect(document.querySelector(".preview blockquote")!.textContent).toBe("Ship it on Friday and tell nobody");
    expect(document.querySelector(".preview hr")).toBeTruthy();
    const items = [...document.querySelectorAll(".preview .md-ol")];
    expect(items.map((e) => e.querySelector(".num")!.textContent)).toEqual(["1.", "2."]);
    expect(items.map((e) => e.textContent)).toEqual(["1.Draft", "2.Review"]);
    const heads = [...document.querySelectorAll(".preview th")].map((e) => e.textContent);
    expect(heads).toEqual(["Item", "Cost"]);
    expect([...document.querySelectorAll(".preview td")].map((e) => e.textContent)).toEqual(["Venue", "200", "Cake", "35"]);
    // the table is one block, so double-clicking it edits the whole table rather than one cell
    expect(document.querySelectorAll(".preview .md-table")).toHaveLength(1);
  });
});

describe("editing one line in the preview", () => {
  it("opens the source line on double-click and writes just that line back", async () => {
    const original = "# Thesis outline\n\nIntro paragraph.\n\n- [ ] Draft methods @due(2026-11-05)\n- [ ] Email supervisor\n";
    await boot({ "Thesis/Outline.md": original });

    fireEvent.click(side().getAllByRole("button", { name: /^Notes$/ })[0]);
    fireEvent.click(await screen.findByText("Thesis outline", { selector: ".nt" }));
    // the note opens in preview; the toggle offers the other direction
    await screen.findByRole("button", { name: "Edit" });

    const line = await screen.findByText("Email supervisor");
    fireEvent.doubleClick(line);

    const box = await screen.findByLabelText("Edit this line");
    expect((box as HTMLTextAreaElement).value).toBe("- [ ] Email supervisor");
    fireEvent.change(box, { target: { value: "- [x] Email supervisor @done(2026-11-04)" } });
    fireEvent.keyDown(box, { key: "Enter" });

    await waitFor(() => expect(files()["Thesis/Outline.md"].content).toContain("- [x] Email supervisor @done(2026-11-04)"));
    // everything else is untouched, including the newline layout
    expect(files()["Thesis/Outline.md"].content).toBe(original.replace("- [ ] Email supervisor", "- [x] Email supervisor @done(2026-11-04)"));
    expect(screen.queryByLabelText("Edit this line")).toBeNull();
  });

  it("cancels with Escape without touching the note", async () => {
    const original = "# Notes\n\nOne line.\n";
    await boot({ "Personal/Notes.md": original });
    fireEvent.click(side().getAllByRole("button", { name: /^Notes$/ })[0]);
    fireEvent.click(await screen.findByText("Notes", { selector: ".nt" }));
    await screen.findByRole("button", { name: "Edit" });

    const line = await screen.findByText("One line.");
    fireEvent.doubleClick(line);
    const box = await screen.findByLabelText("Edit this line");
    fireEvent.change(box, { target: { value: "Changed." } });
    fireEvent.keyDown(box, { key: "Escape" });
    await waitFor(() => expect(screen.queryByLabelText("Edit this line")).toBeNull());
    expect(files()["Personal/Notes.md"].content).toBe(original);
  });
});
