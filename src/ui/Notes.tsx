import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useWide } from "../useWide";
import { today } from "../lib/dates";
import { fillTemplate } from "../lib/templates";
import { matchSnippet, noteTitle, snippet, snippetIsQuote } from "../lib/markdown";
import { plural } from "../lib/plural";
import { describeQuery, noteMatches, parseQuery } from "../lib/search";
import { useNav } from "../nav";
import { usePrefs } from "../prefs";
import { useStore } from "../store";
import { BackBar, Icon, Modal, PageHead } from "./common";
import { hasPointer, useMenu } from "./ContextMenu";

const PAGE = 100; // rows drawn before "Show more", like the task list

/** How fresh a row is, in the shortest form that still means something: "now", "2h", "3d", then a date. */
const age = (mtime: number) => {
  const mins = Math.floor((Date.now() - mtime) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)}h`;
  if (mins < 60 * 24 * 7) return `${Math.floor(mins / 1440)}d`;
  return new Date(mtime).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

/** Group headings name a day, not a mood: "Today", "Yesterday", then the date itself. Pinned gets its own
    heading right after today, because a pin is a decision you made about one note, not a time. */
const bucket = (mtime: number, pinned: boolean) => {
  const days = Math.floor((Date.now() - mtime) / 86400000);
  if (pinned) return "Pinned";
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  return new Date(mtime).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};

/** Today first, then pins, then days going back — the order the headings read in. */
const rank = (mtime: number, pinned: boolean) => {
  const days = Math.floor((Date.now() - mtime) / 86400000);
  if (pinned) return 1;
  return days < 1 ? 0 : 2 + days;
};

export function Notes({ folder, query = "" }: { folder?: string; query?: string }) {
  const { notes, mtimes, dirs, tasks, save, templates, renameFolder, deleteFolder, pin, pinned, remove } = useStore();
  const menu = useMenu();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [renameErr, setRenameErr] = useState("");
  const { renameNote } = useStore();
  const [folderOp, setFolderOp] = useState<"rename" | "delete" | null>(null);
  const [newName, setNewName] = useState(folder ?? "");
  const [opErr, setOpErr] = useState("");
  const [tpl, setTpl] = useState("");
  const { go, replace, back } = useNav();
  const [q, setQ] = useState(query);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [where, setWhere] = useState(folder ?? "");
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<"modified" | "title">("modified");
  // tag:x, in:folder, due:overdue, is:open, has:task narrow the list; everything else is still plain text.
  // The field types at frame rate; the sweep over the folder catches up a render later.
  const typed = useDeferredValue(q);
  const parsed = useMemo(() => parseQuery(typed), [typed]);
  const needle = parsed.text.toLowerCase();
  // Building this list scans every note's text, so it only happens when the notes or the search actually change.
  const list = useMemo(
    () => Object.entries(notes)
      .filter(([p]) => !folder || p.startsWith(folder + "/"))
      .filter(([p, c]) => noteMatches(parsed, p, c, tasks, today()))
      .sort(([a], [b]) => (mtimes[b] ?? 0) - (mtimes[a] ?? 0)),
    [notes, mtimes, folder, parsed, tasks],
  );
  // A new search or folder starts from the top again.
  useEffect(() => setShown(PAGE), [needle, folder]);
  // Pinned first, then newest; "A to Z" is the one case where the title decides, and only inside a group.
  const ordered = useMemo(() => {
    const byMod = [...list].sort(([a], [b]) => (mtimes[b] ?? 0) - (mtimes[a] ?? 0));
    if (sort === "title") return [...byMod].sort(([a, ca], [b, cb]) => noteTitle(a, ca).localeCompare(noteTitle(b, cb)));
    return [...byMod].sort(([a], [b]) => rank(mtimes[a] ?? 0, pinned.includes(a)) - rank(mtimes[b] ?? 0, pinned.includes(b)));
  }, [list, mtimes, sort, pin, pinned]);
  const visible = ordered.slice(0, shown);
  // Headings are structure, so they are caps: the same words in serif read as a note title, which is the bug.
  const groups: [string, typeof visible][] = [];
  for (const row of visible) {
    const key = bucket(mtimes[row[0]] ?? 0, pinned.includes(row[0]));
    const last = groups[groups.length - 1];
    if (last && last[0] === key) last[1].push(row); else groups.push([key, [row]]);
  }
  // The dashed row names the folder the note will land in; unfiled notes belong in the daily folder, as drawn.
  const { prefs } = usePrefs();
  const newWhere = folder ?? where ?? prefs.dailyDir;
  const folders = dirs.filter((d) => !d.includes("/"));
  const open = folder ? tasks.filter((t) => !t.done && t.path.startsWith(folder + "/")).length : 0;
  const safe = /^[^/\\.][^/\\]*$/.test(name.trim());

  const create = async () => {
    if (!safe) return;
    const path = `${where ? where + "/" : ""}${name.trim()}.md`;
    if (notes[path] === undefined) await save(path, tpl && templates[tpl] ? fillTemplate(templates[tpl], { title: name.trim(), date: today() }) : `# ${name.trim()}\n\n`);
    setCreating(false);
    setName("");
    go({ name: "editor", path });
  };

  // On a wide window the sidebar already has a search field; two of them on one screen is a bug, not a feature.
  const wide = useWide();
  // On a phone the field shares a row with the two pickers: three separate rows of controls cost most of a screen.
  const search = wide ? null : (
    <input className="in search" type="search" placeholder="Search notes — tag:thesis, due:overdue" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
  );
  return (
    <>
      {folder && <BackBar label="Folders" />}
      <PageHead sub={folder ? `${plural(list.length, "note")} · ${plural(open, "open task")}` : `${plural(Object.keys(notes).length, "note")} in ${plural(folders.length, "folder")}`} title={folder ?? "Notes"} right={<>{folder && <><button className="pill" onClick={() => { setNewName(folder); setOpErr(""); setFolderOp("rename"); }}>Rename</button><button className="pill" onClick={() => { setOpErr(""); setFolderOp("delete"); }}>Delete</button></>}<button className="btn" onClick={() => setCreating(true)}>New note</button></>} />
      {folder && search}
      {q.trim() && (
        <p className="muted small queryhint">
          {parsed.filtered ? `${describeQuery(parsed)} · ` : `“${q.trim()}” · `}{plural(list.length, "note")}
          <button className="pill" onClick={() => setQ("")}>Clear</button>
        </p>
      )}
      {!folder && (
        <div className="pickers">
          <select className="in" aria-label="Folder" value="" onChange={(e) => e.target.value && go({ name: "notes", folder: e.target.value })}>
            <option value="">All folders</option>
            {folders.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <select className="in" aria-label="Sort notes" value={sort} onChange={(e) => setSort(e.target.value as "modified" | "title")}>
            <option value="modified">Modified</option>
            <option value="title">Title</option>
          </select>
          {search}
        </div>
      )}
      <section className="notelist">
        {list.length === 0 && <p className="muted">No notes found.</p>}
        {groups.map(([heading, rows]) => (
          <div key={heading}>
            <div className="cap">{heading}</div>
            {rows.map(([p, c]) => {
          // the line that matched, so the row answers "why is this here?" - the opening line often does not
          const hit = needle ? matchSnippet(c, needle) : null;
          return (
          <button
            key={p}
            className="noterow"
            onClick={() => go({ name: "editor", path: p })}
            onContextMenu={(e) => {
              if (!hasPointer()) return;
              e.preventDefault();
              const name = p.split("/").pop()!.replace(/\.md$/, "");
              menu.open({
                x: e.clientX,
                y: e.clientY,
                items: [
                  { label: "Open", run: () => go({ name: "editor", path: p }) },
                  { label: "Rename…", run: () => { setRenameTo(name); setRenaming(p); } },
                  { label: pinned.includes(p) ? "Unpin" : "Pin", run: () => void pin(p, !pinned.includes(p)) },
                  { label: "", sep: true },
                  { label: "Copy title", run: () => void navigator.clipboard?.writeText(name).catch(() => {}) },
                  { label: "Copy path", run: () => void navigator.clipboard?.writeText(p).catch(() => {}) },
                  { label: "", sep: true },
                  { label: "Move to trash", danger: true, run: () => void remove(p) },
                ],
              });
            }}
          >
            <span className="nt">{pinned.includes(p) && <Icon name="pin" size={13} />}{noteTitle(p, c)}</span>
            <span className="when muted small">{age(mtimes[p] ?? 0)}</span>
            {/* Every row keeps its second line, as drawn: an empty note says "No text yet" instead of collapsing to a
                bare title, which is what made an empty row look broken next to a full one. */}
            <span className={hit ? "snip muted small" : `snip muted small${snippetIsQuote(c) ? " q" : ""}`}>{hit ? <>{hit.before}<mark>{hit.hit}</mark>{hit.after}</> : snippet(c) || "No text yet"}</span>
          </button>
            );
          })}
          </div>
        ))}
        {list.length > shown && (
          <button className="pill" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more of {list.length}</button>
        )}
        {/* The dashed row sits where the note will land, so the folder is the sentence rather than the dialog. */}
        <button className="newnote" onClick={() => { setWhere(newWhere); setCreating(true); }}>
          + New note{newWhere ? ` in ${newWhere}` : ""}
        </button>
      </section>
      {renaming && (() => {
        const dir = renaming.includes("/") ? renaming.slice(0, renaming.lastIndexOf("/") + 1) : "";
        const name = renameTo.trim().replace(/\.md$/i, "");
        const to = `${dir}${name}.md`;
        const valid = /^[^/\\.][^/\\]*$/.test(name);
        // The same rule the editor's rename asks: a name is free only if no other note in this folder has it. Renaming on
        // top of a note used to overwrite it on one file layer and fail silently on another; neither is worth keeping.
        const taken = valid && to !== renaming && notes[to] !== undefined;
        const why = !name ? "" : !valid ? "A note name can’t contain a slash or start with a dot." : taken ? `A note called “${name}” is already here.` : "";
        return (
          <Modal title="Rename note" onClose={() => setRenaming(null)}>
            <input className="in" autoFocus value={renameTo} aria-label="Note name" onChange={(e) => { setRenameTo(e.target.value); setRenameErr(""); }} />
            {why && <p className="errtext" role="alert">{why}</p>}
            {renameErr && <p className="errtext" role="alert">{renameErr}</p>}
            <div className="btnrow">
              <button className="pill" onClick={() => setRenaming(null)}>Cancel</button>
              <button
                className="btn"
                disabled={!valid || taken}
                onClick={async () => {
                  try {
                    if (to !== renaming) await renameNote(renaming, to);
                    setRenaming(null);
                  } catch (e) {
                    setRenameErr(e instanceof Error ? e.message : String(e));
                  }
                }}
              >Rename</button>
            </div>
          </Modal>
        );
      })()}
      {folderOp === "rename" && folder && (
        <Modal title="Rename folder" onClose={() => setFolderOp(null)}>
          <input className="in" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Folder name" />
          {opErr && <p className="errtext">{opErr}</p>}
          <div className="btnrow"><button className="pill" onClick={() => setFolderOp(null)}>Cancel</button>
            <button className="btn" disabled={!newName.trim() || newName.trim() === folder} onClick={async () => { try { await renameFolder(folder, newName.trim()); setFolderOp(null); replace({ name: "notes", folder: newName.trim() }); } catch (e) { setOpErr(String(e instanceof Error ? e.message : e)); } }}>Rename</button></div>
        </Modal>
      )}
      {folderOp === "delete" && folder && (
        <Modal title={`Delete “${folder}”?`} onClose={() => setFolderOp(null)}>
          <p className="muted">Its {list.length} notes move to the trash, where you can restore them.</p>
          {opErr && <p className="errtext">{opErr}</p>}
          <div className="btnrow"><button className="pill" onClick={() => setFolderOp(null)}>Cancel</button>
            <button className="btn" onClick={async () => { try { await deleteFolder(folder); setFolderOp(null); back(); } catch (e) { setOpErr(String(e instanceof Error ? e.message : e)); } }}>Delete folder</button></div>
        </Modal>
      )}
      {creating && (
        <Modal title="New note" onClose={() => setCreating(false)}>
          <input className="in" autoFocus placeholder="Note name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
          <label className="field"><span>Folder</span>
            <select className="in" value={where} onChange={(e) => setWhere(e.target.value)}>
              <option value="">No folder</option>
              {folders.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          {Object.keys(templates).length > 0 && (
            <label className="field"><span>Template</span>
              <select className="in" value={tpl} onChange={(e) => setTpl(e.target.value)}>
                <option value="">Blank note</option>
                {Object.keys(templates).sort().map((t) => <option key={t} value={t}>{t.slice(10, -3)}</option>)}
              </select>
            </label>
          )}
          <div className="btnrow"><button className="pill" onClick={() => setCreating(false)}>Cancel</button><button className="btn" disabled={!safe} onClick={create}>Create</button></div>
        </Modal>
      )}
    </>
  );
}
