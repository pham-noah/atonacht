/**
 * The blocks the editor can write for you, and the rule that says when the list is open.
 *
 * Nothing here is a hidden construct: a note is plain Markdown, so picking a block writes the syntax into the line and
 * the syntax is what stays in the file. The menu shows the exact text it will write beside the name, which is what makes
 * the menu a way to learn the syntax rather than a layer over it.
 */

export interface BlockTemplate {
  id: string;
  label: string;
  /** The text the menu shows, and the shortest name for what the block is. */
  syntax: string;
  /** What replaces the typed `/query` line. */
  text: string;
  /** Where the caret lands inside `text`; the end when left out. */
  caret?: number;
  /** Words the filter also matches, so `/grid` finds the table and `/todo` finds a task. */
  words?: string;
}

export const BLOCKS: BlockTemplate[] = [
  { id: "heading", label: "Heading", syntax: "## ", text: "## ", words: "title section h1 h2" },
  { id: "task", label: "Task", syntax: "- [ ] ", text: "- [ ] ", words: "todo checkbox check done" },
  { id: "bullet", label: "Bullet list", syntax: "- ", text: "- ", words: "point item unordered" },
  { id: "number", label: "Numbered list", syntax: "1. ", text: "1. ", words: "ordered steps list" },
  { id: "quote", label: "Quote", syntax: "> ", text: "> ", words: "cite blockquote" },
  { id: "table", label: "Table", syntax: "| a | b |", text: "| Column | Column |\n| --- | --- |\n|  |  |", words: "grid rows columns cells" },
  { id: "code", label: "Code block", syntax: "```", text: "```\n```", caret: 4, words: "pre fence snippet" },
  { id: "rule", label: "Divider", syntax: "---", text: "---", words: "rule line separator break" },
  { id: "link", label: "Note link", syntax: "[[ ]]", text: "[[]]", caret: 2, words: "wiki backlink reference internal" },
];

export interface SlashHit {
  /** What has been typed after the slash, lower-cased. */
  query: string;
  /** Leading whitespace of the line, kept so a block written inside a list stays nested. */
  indent: string;
}

/**
 * Reading the line as a block request: a bare `/` and the letters typed after it, with any list or quote marker in front
 * of it ignored — you type `/` inside a bullet as often as on a blank line. Anything else — a slash mid-sentence, a URL,
 * a finished line — is a null, which is what closes the list.
 */
export function slashQuery(line: string): SlashHit | null {
  // - , * , + , 1. , 1) , > and a task's [ ] in front: the block replaces the marker, so only the indent is kept.
  const marker = /^[ \t]*(?:(?:[-*+]|\d+[.)]|>)[ \t]+(?:\[[ xX]\][ \t]+)?)*/u.exec(line)![0];
  const m = /^\/([\p{L}\p{N}_-]*)$/u.exec(line.slice(marker.length));
  return m ? { query: m[1].toLowerCase(), indent: /^[ \t]*/u.exec(marker)![0] } : null;
}

/** The rows to show for a query. Every word counts — name, syntax and synonyms — and an empty query shows them all. */
export function filterBlocks(query: string, all: BlockTemplate[] = BLOCKS): BlockTemplate[] {
  const q = query.trim().toLowerCase();
  if (!q) return all;
  return all.filter(
    (b) =>
      b.id.toLowerCase().startsWith(q) ||
      b.label.toLowerCase().includes(q) ||
      (b.words ?? "").toLowerCase().includes(q) ||
      b.syntax.trim().toLowerCase().includes(q),
  );
}

/** The line to write in place of `/query`, and where the caret goes once it is there. */
export function blockWrite(block: BlockTemplate, indent = ""): { text: string; caret: number } {
  // A block that is more than one line cannot keep a list's indentation: the following lines would not line up.
  const multi = block.text.includes("\n");
  const text = multi ? block.text : indent + block.text;
  const shift = multi ? 0 : indent.length;
  return { text, caret: block.caret === undefined ? text.length : block.caret + shift };
}
