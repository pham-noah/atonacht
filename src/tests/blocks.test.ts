// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { BLOCKS, blockWrite, filterBlocks, slashQuery } from "../lib/slash";
import { hasRichStructure, htmlToMarkdown } from "../lib/paste";
import { DiffLine, diffHunks } from "../lib/diff";

describe("the slash request", () => {
  it("is a bare slash, a slash with letters, or nothing", () => {
    expect(slashQuery("/")).toEqual({ query: "", indent: "" });
    expect(slashQuery("/tab")).toEqual({ query: "tab", indent: "" });
    expect(slashQuery("/TAB")).toEqual({ query: "tab", indent: "" });
    expect(slashQuery("  /task")).toEqual({ query: "task", indent: "  " });
  });

  it("works inside a list, because that is where you are when you want the next block", () => {
    // the marker is what the block replaces, so only the indent is kept
    expect(slashQuery("- /task")).toEqual({ query: "task", indent: "" });
    expect(slashQuery("  - /")).toEqual({ query: "", indent: "  " });
    expect(slashQuery("1. /table")).toEqual({ query: "table", indent: "" });
    expect(slashQuery("- [ ] /quote")).toEqual({ query: "quote", indent: "" });
    expect(slashQuery("> /")).toEqual({ query: "", indent: "" });
  });

  it("is closed by anything that is not one", () => {
    expect(slashQuery("/home/noah")).toBeNull(); // a path, not a block
    expect(slashQuery("5/12")).toBeNull();
    expect(slashQuery("see /x")).toBeNull(); // a slash mid-sentence
    expect(slashQuery("/tab now")).toBeNull(); // a finished line
    expect(slashQuery("")).toBeNull();
  });
});

describe("the block list", () => {
  it("shows every block for an empty query", () => {
    expect(filterBlocks("")).toHaveLength(BLOCKS.length);
  });

  it("matches the name, the syntax and the words people actually type", () => {
    expect(filterBlocks("todo").map((b) => b.id)).toEqual(["task"]);
    expect(filterBlocks("grid").map((b) => b.id)).toEqual(["table"]);
    expect(filterBlocks("```").map((b) => b.id)).toContain("code");
    expect(filterBlocks("zzz")).toEqual([]);
  });

  it("writes the syntax itself, so the note stays plain Markdown", () => {
    const heading = BLOCKS.find((b) => b.id === "heading")!;
    expect(blockWrite(heading)).toEqual({ text: "## ", caret: 3 });
    // inside a list, the marker keeps the list's indentation
    expect(blockWrite(heading, "  ")).toEqual({ text: "  ## ", caret: 5 });
    // a multi-line block cannot: the following lines would not line up
    const table = BLOCKS.find((b) => b.id === "table")!;
    expect(blockWrite(table, "  ").text.split("\n")[0]).toBe("| Column | Column |");
    // a fence puts the caret on the empty line inside it
    const code = BLOCKS.find((b) => b.id === "code")!;
    expect(blockWrite(code)).toEqual({ text: "```\n```", caret: 4 });
  });
});

describe("pasting from a browser", () => {
  it("only takes over when the clipboard has structure a plain paste would lose", () => {
    expect(hasRichStructure("<p>a sentence</p>")).toBe(false);
    expect(hasRichStructure("<p><b>bold</b> only</p>")).toBe(false);
    expect(hasRichStructure("<table><tr><td>1</td></tr></table>")).toBe(true);
    expect(hasRichStructure("<h2>Title</h2>")).toBe(true);
    expect(hasRichStructure("<ul><li>a</li></ul>")).toBe(true);
  });

  it("writes headings, emphasis and links the preview already understands", () => {
    expect(htmlToMarkdown("<h2>Plan</h2><p>Some <b>bold</b> and <i>flat</i> text.</p>")).toBe(
      "## Plan\n\nSome **bold** and _flat_ text.",
    );
    expect(htmlToMarkdown('<p><a href="https://example.com">there</a></p>')).toBe("[there](https://example.com)");
  });

  it("rebuilds a table, keeping the alignment it was copied with", () => {
    const html =
      '<table><tr><th align="right">N</th><th>Name</th></tr><tr><td>1</td><td>one</td></tr></table>';
    expect(htmlToMarkdown(html)).toBe("| N | Name |\n| --: | --- |\n| 1 | one |");
  });

  it("keeps a nested list nested", () => {
    expect(htmlToMarkdown("<ul><li>a<ul><li>b</li></ul></li></ul>")).toBe("- a\n  - b");
  });

  it("keeps a code fence fenced", () => {
    expect(htmlToMarkdown("<pre><code>npm test</code></pre>")).toBe("```\nnpm test\n```");
  });
});

describe("a version's diff", () => {
  const same = (n: number): DiffLine[] => Array.from({ length: n }, () => ({ type: "same" as const, text: "x" }));

  it("folds a note that did not change into one row", () => {
    expect(diffHunks(same(200))).toEqual([{ type: "gap", count: 200 }]);
  });

  it("keeps the context around a change and folds the rest", () => {
    const lines: DiffLine[] = [...same(2), { type: "add", text: "new" }, ...same(2)];
    expect(diffHunks(lines, 1)).toEqual([
      { type: "gap", count: 1 },
      { type: "same", text: "x" },
      { type: "add", text: "new" },
      { type: "same", text: "x" },
      { type: "gap", count: 1 },
    ]);
  });
});
