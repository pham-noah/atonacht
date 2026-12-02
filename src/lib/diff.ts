export interface DiffLine {
  type: "same" | "add" | "del";
  text: string;
}

/** A row of a folded diff: a real line, or a run of lines that did not change. */
export type ViewLine = DiffLine | { type: "gap"; count: number };

/**
 * A diff with the agreement folded away.
 *
 * A version is read to see what changed, and on a long note almost everything is the same as it is now. Every line
 * within `context` of a change is kept and every longer run of unchanged lines becomes one "N lines unchanged" row, so
 * the diff of a 2,000-line note is a page rather than forty.
 */
export function diffHunks(lines: DiffLine[], context = 2): ViewLine[] {
  const keep = new Array<boolean>(lines.length).fill(false);
  lines.forEach((l, i) => {
    if (l.type === "same") return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep[k] = true;
  });
  const out: ViewLine[] = [];
  let run = 0;
  lines.forEach((l, i) => {
    if (keep[i]) {
      if (run) {
        out.push({ type: "gap", count: run });
        run = 0;
      }
      out.push(l);
    } else run++;
  });
  if (run) out.push({ type: "gap", count: run });
  return out;
}


/** Line diff from `a` (mine) to `b` (theirs): "del" = only in a, "add" = only in b. */
export function diffLines(a: string, b: string): DiffLine[] {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  const n = x.length;
  const m = y.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) out.push({ type: "same", text: x[i++] }), j++;
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) out.push({ type: "del", text: x[i++] });
    else out.push({ type: "add", text: y[j++] });
  }
  while (i < n) out.push({ type: "del", text: x[i++] });
  while (j < m) out.push({ type: "add", text: y[j++] });
  return out;
}
