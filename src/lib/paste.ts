/**
 * A pasted web page, list or table, turned back into Markdown.
 *
 * Copying from a browser hands over `text/html` and a flattened `text/plain`; pasting the second loses every heading,
 * list nest and table. This reads the first and writes the Markdown the preview already understands, so what arrives is
 * the structure that was copied. It only runs when the clipboard actually has structure — a copied sentence is left to
 * the editor's own paste.
 */

/** Elements that carry no text worth keeping. */
const SKIP = new Set(["SCRIPT", "STYLE", "HEAD", "META", "LINK", "NOSCRIPT", "TEMPLATE", "svg", "SVG"]);
const BLOCKISH = new Set(["TABLE", "UL", "OL", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6"]);

/**
 * Does this HTML say anything a plain-text paste cannot? Only structure counts: if nothing here would be lost, the
 * editor's own paste is better than a conversion.
 */
export function hasRichStructure(html: string): boolean {
  return /<(table|ul|ol|li|h[1-6]|pre|blockquote|thead|tbody|tr|td|th)\b/i.test(html);
}

const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Text that would otherwise turn into syntax: the characters Markdown acts on, escaped, plus the line starts. */
function safe(text: string, lineStart = false): string {
  let out = text.replace(/([\\`*[\]])/g, "\\$1");
  if (lineStart) out = out.replace(/^(\s*)([#>+-]|\d+\.)(\s)/, "$1\\$2$3");
  return out;
}

const collapse = (s: string) => s.replace(/[ \t\u00a0]+/g, " ");

function inline(node: Node): string {
  if (node.nodeType === 3) return safe(collapse(node.nodeValue ?? ""));
  if (node.nodeType !== 1) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (SKIP.has(el.tagName) || SKIP.has(tag)) return "";
  const inner = () => Array.from(el.childNodes).map(inline).join("");
  switch (tag) {
    case "BR":
      return "  \n";
    case "STRONG":
    case "B": {
      const t = inner().trim();
      return t ? `**${t}**` : "";
    }
    case "EM":
    case "I": {
      const t = inner().trim();
      return t ? `_${t}_` : "";
    }
    case "DEL":
    case "S":
    case "STRIKE": {
      const t = inner().trim();
      return t ? `~~${t}~~` : "";
    }
    case "CODE": {
      const t = (el.textContent ?? "").replace(/\n/g, " ");
      return t ? `\`${t}\`` : "";
    }
    case "A": {
      const href = el.getAttribute("href") ?? "";
      const t = inner().trim() || href;
      // Only links this app can open, exactly as the preview decides it.
      return /^(https?:|mailto:)/i.test(href) && t ? `[${t}](${href})` : t;
    }
    case "IMG": {
      const src = el.getAttribute("src") ?? "";
      const alt = el.getAttribute("alt") ?? "";
      return /^https?:/i.test(src) ? `![${alt}](${src})` : "";
    }
    default:
      return inner();
  }
}

/** A table as pipe rows, with the alignment the source asked for. */
function table(el: HTMLElement): string {
  const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
    Array.from(tr.querySelectorAll("th,td")).map((cell) => {
      const text = collapse(Array.from(cell.childNodes).map(inline).join("")).trim().replace(/\|/g, "\\|");
      return text || " ";
    }),
  );
  const live = rows.filter((r) => r.length);
  if (!live.length) return "";
  const width = Math.max(...live.map((r) => r.length));
  const padded = live.map((r) => [...r, ...Array(width - r.length).fill(" ")]);
  const head = padded[0];
  const align = Array.from(el.querySelectorAll("tr")[0]?.querySelectorAll("th,td") ?? []).map((cell) => {
    const how = ((cell as HTMLElement).getAttribute("align") ?? (cell as HTMLElement).style?.textAlign ?? "").toLowerCase();
    return how === "center" ? ":--:" : how === "right" ? "--:" : how === "left" ? ":--" : "---";
  });
  const out = [`| ${head.join(" | ")} |`, `| ${Array.from({ length: width }, (_, i) => align[i] ?? "---").join(" | ")} |`];
  for (const r of padded.slice(1)) out.push(`| ${r.join(" | ")} |`);
  return out.join("\n");
}

/** A list, indented two spaces per level, numbered when it is ordered. */
function list(el: HTMLElement, depth = 0): string {
  const ordered = el.tagName.toUpperCase() === "OL";
  const start = Number(el.getAttribute("start") ?? "1") || 1;
  const lines: string[] = [];
  const items = Array.from(el.children).filter((c) => c.tagName.toUpperCase() === "LI") as HTMLElement[];
  items.forEach((li, i) => {
    const marker = ordered ? `${start + i}. ` : "- ";
    // A nested list belongs under its own item, not beside it.
    const own = Array.from(li.childNodes).filter((n) => !(n.nodeType === 1 && BLOCKISH.has((n as HTMLElement).tagName.toUpperCase())));
    const text = collapse(own.map(inline).join("")).trim();
    lines.push(`${"  ".repeat(depth)}${marker}${text}`);
    for (const child of Array.from(li.children)) {
      const tag = child.tagName.toUpperCase();
      if (tag !== "UL" && tag !== "OL") continue;
      lines.push(list(child as HTMLElement, depth + 1));
    }
  });
  return lines.join("\n");
}

function quote(el: HTMLElement, depth = 1): string {
  const body = blocks(el).trim();
  return body
    .split("\n")
    .map((line) => `${"> ".repeat(depth)}${line}`)
    .join("\n");
}

function fence(el: HTMLElement): string {
  const code = el.textContent ?? "";
  const cls = `${el.className} ${el.querySelector("code")?.className ?? ""}`;
  const lang = /(?:language|lang)-([\w+#-]+)/.exec(cls)?.[1] ?? "";
  const longest = Math.max(3, ...Array.from(code.matchAll(/`+/g), (m) => m[0].length + 1));
  const bar = "`".repeat(longest);
  return `${bar}${lang}\n${code.replace(/\n$/, "")}\n${bar}`;
}

/** One element, as the block it is. */
function block(el: HTMLElement): string {
  const tag = el.tagName.toUpperCase();
  if (SKIP.has(el.tagName) || SKIP.has(tag)) return "";
  if (/^H[1-6]$/.test(tag)) {
    const text = collapse(Array.from(el.childNodes).map(inline).join("")).trim();
    return text ? `${"#".repeat(Number(tag[1]))} ${text}` : "";
  }
  switch (tag) {
    case "TABLE":
      return table(el);
    case "UL":
    case "OL":
      return list(el);
    case "PRE":
      return fence(el);
    case "BLOCKQUOTE":
      return quote(el);
    case "HR":
      return "---";
    case "P":
    case "DIV":
    case "SECTION":
    case "ARTICLE":
    case "LI":
    case "BODY": {
      // A div can hold paragraphs; a paragraph holds only inline text.
      const hasBlocks = Array.from(el.children).some((c) => BLOCKISH.has((c as HTMLElement).tagName.toUpperCase()));
      return hasBlocks ? blocks(el) : collapse(Array.from(el.childNodes).map(inline).join("")).trim();
    }
    default: {
      const hasBlocks = Array.from(el.children).some((c) => BLOCKISH.has((c as HTMLElement).tagName.toUpperCase()));
      return hasBlocks ? blocks(el) : inline(el).trim();
    }
  }
}

/** Every block under a node, one per paragraph, with the blank line Markdown needs between them. */
function blocks(root: Node): string {
  const out: string[] = [];
  const push = (s: string) => {
    const t = s.trim();
    if (t) out.push(t);
  };
  let inlineRun = "";
  const flushInline = () => {
    push(inlineRun);
    inlineRun = "";
  };
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === 3) {
      inlineRun += inline(node);
      continue;
    }
    if (node.nodeType !== 1) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (BLOCKISH.has(tag) || ["P", "DIV", "SECTION", "ARTICLE", "HR", "BODY"].includes(tag)) {
      flushInline();
      push(block(el));
    } else {
      inlineRun += inline(el);
    }
  }
  flushInline();
  return out.join("\n\n");
}

/**
 * The clipboard's HTML as Markdown. Returns "" when there is nothing to keep, which the caller reads as "let the editor
 * paste normally".
 */
export function htmlToMarkdown(html: string): string {
  if (!html || typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc?.body) return "";
  return decode(blocks(doc.body)).replace(/\n{3,}/g, "\n\n").trim();
}
