import { memo, useMemo, useState } from "react";
import { BoardOps, addCard, addColumn, boardTitle, deleteCard, editCard, moveCard, newBoard, parseBoard } from "../lib/boardNote";
import { addDays, today } from "../lib/dates";
import { BoardSort, Column, buildBoard, columnsFor } from "../lib/kanban";
import { plural } from "../lib/plural";
import { Task, parseTaskLine } from "../lib/tasks";
import { useNav } from "../nav";
import { usePrefs } from "../prefs";
import { useActions, useStore } from "../store";
import { Count, Icon, Modal, PageHead, TaskDialog, TaskMeta } from "./common";
import { Source, useBoardDnd } from "./useBoardDnd";
import { useWide } from "../useWide";

const PAGE = 60; // cards drawn per column before "Show more"

/** How each sort reads in the header line, so the order is stated once instead of in a select. */
const SORTS: [BoardSort, string][] = [
  ["urgency", "priority, then due date"],
  ["due", "due date"],
  ["note", "order in notes"],
  ["title", "A to Z"],
];

type DragHandlers = Pick<ReturnType<typeof useBoardDnd>, "pointerDown" | "keyDown">;

/** Spoken to screen readers while a card is moved with the keyboard. */
const Live = ({ text }: { text: string }) => <div className="sr-only" role="status" aria-live="polite">{text}</div>;

// ---------------------------------------------------------------------------------------------------------------------
// All-tasks board: columns come from each task's @status. Cards are sorted automatically.
// ---------------------------------------------------------------------------------------------------------------------

const Card = memo(function Card({ task, col, index, dragging, pointerDown, keyDown }: { task: Task; col: number; index: number; dragging: boolean } & DragHandlers) {
  const [edit, setEdit] = useState(false);
  return (
    <article
      className={`kcard${task.done ? " done" : ""}${dragging ? " dragging" : ""}`}
      data-card={index}
      tabIndex={0}
      aria-roledescription="draggable card"
      onPointerDown={(e) => pointerDown(e, col, index)}
      onKeyDown={(e) => keyDown(e, col, index)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="kgrip" aria-hidden="true" />
      <div className="kmain">
        <button className="link ktitle" onClick={() => setEdit(true)}>{task.title.replace(/#[\w/-]+/g, "").replace(/\s+/g, " ").trim()}</button>
        <TaskMeta task={task} />
      </div>
      {edit && <TaskDialog task={task} onClose={() => setEdit(false)} />}
    </article>
  );
});

function GlobalBoard({ tag }: { tag: string | null }) {
  const { tasks: all, boards } = useStore();
  const tasks = useMemo(() => all.filter((t) => !boards.includes(t.path)), [all, boards]); // cards in project boards are managed there
  const { moveTask } = useActions();
  const { prefs } = usePrefs();
  const [more, setMore] = useState<Record<string, number>>({});
  const wide = useWide();
  // On a phone the columns are stacked, so this says which one you are reading; drag between columns is
  // impossible once only one is on screen, but the card dialog's "Board column" does the same job without a gesture.
  const [only, setOnly] = useState<string | null>(null);
  const columns = useMemo(() => columnsFor(prefs.kanbanColumns), [prefs.kanbanColumns]);
  const doneSince = prefs.doneDays > 0 ? addDays(today(), -prefs.doneDays) : undefined;
  const board = useMemo(() => buildBoard(tasks, columns, { tag, doneSince, sort: prefs.boardSort }), [tasks, columns, tag, doneSince, prefs.boardSort]);
  const shown = board.find(({ column }) => column.id === only) ?? board[0];
  const shownCol = shown?.column.id ?? null;

  const dnd = useBoardDnd({
    positional: false,
    columnName: (c) => columns[c]?.title ?? "",
    cardName: (f: Source) => board[f.col]?.tasks[f.card]?.title ?? "card",
    onDrop: (from, to) => {
      const t = board[from.col]?.tasks[from.card];
      const target: Column | undefined = columns[to.col];
      if (t && target && to.col !== from.col) void moveTask(t, target);
    },
  });

  return (
    <>
      {/* One column heading and its dots: on a phone the column you are reading is a page, not a bar of tabs. */}
      {!wide && board.length > 1 && (
        <div className="colpager">
          <span className="cptitle">{shown?.column.title}<span className="n"> · {shown?.tasks.length ?? 0}</span></span>
          <div className="dots" role="group" aria-label="Columns">
            {board.map(({ column }) => (
              <button key={column.id} className={`dot${shownCol === column.id ? " on" : ""}`} aria-label={column.title} aria-pressed={shownCol === column.id} onClick={() => setOnly(column.id)} />
            ))}
          </div>
          {/* the dots say a swipe exists; this says what you would find, so the pager is not a mystery */}
          <span className="cpnote">swipe · {board.filter(({ column }) => column.id !== shownCol).map(({ column, tasks: l }) => `${column.title} ${l.length}`).join(" · ")}</span>
        </div>
      )}
      <div className="board" role="list">
        {board.map(({ column, tasks: list }, ci) => {
          const draw = list.slice(0, PAGE + (more[column.id] ?? 0));
          return (
            <section key={column.id} role="listitem" aria-label={column.title} data-col-drop={ci} className={`kcol${!wide && shownCol !== column.id ? " hidden" : ""}${dnd.over?.col === ci && dnd.drag ? " over" : ""}`}>
              <header className="khead"><span className="cap grow">{column.title}</span><Count n={list.length} className="kcount" /></header>
              <div className="kbody">
                {draw.map((t, i) => (
                  <div className="kcardwrap" key={t.id}>
                    <Card task={t} col={ci} index={i} dragging={dnd.drag?.col === ci && dnd.drag.card === i} pointerDown={dnd.pointerDown} keyDown={dnd.keyDown} />
                  </div>
                ))}
                {list.length === 0 && <p className="muted small kempty">{column.kind === "done" ? "Finished tasks show up here." : "Nothing here."}</p>}
              </div>
              {list.length > draw.length && <button className="pill" onClick={() => setMore({ ...more, [column.id]: (more[column.id] ?? 0) + PAGE })}>Show more</button>}
            </section>
          );
        })}
      </div>
      <Live text={dnd.say} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Project boards: a note in the Obsidian Kanban format. Card order is the order of lines in the file.
// ---------------------------------------------------------------------------------------------------------------------

function ProjectBoard({ path }: { path: string }) {
  const { notes, edit } = useStore();
  const { prefs } = usePrefs();
  const content = notes[path] ?? "";
  const board = useMemo(() => parseBoard(content), [content]);
  const ops: BoardOps = { today: today(), repeatFrom: prefs.repeatFrom };
  const [adding, setAdding] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<Source | null>(null);
  const [newCol, setNewCol] = useState("");
  const apply = (fn: (c: string) => string) => edit(path, fn);
  const cardLabel = (f: Source) => {
    const c = board.columns[f.col]?.cards[f.card];
    return c ? parseTaskLine("", 0, `- [ ] ${c.text}`)?.title ?? c.text : "card";
  };

  const dnd = useBoardDnd({
    positional: true,
    columnName: (c) => board.columns[c]?.title ?? "",
    cardName: cardLabel,
    onDrop: (from, to) => void apply((c) => moveCard(c, from, to, ops)),
  });
  // Where the drop line shows. Hidden when the card would stay exactly where it is.
  const line = dnd.drag && dnd.over && !(dnd.over.col === dnd.drag.col && (dnd.over.index === dnd.drag.card || dnd.over.index === dnd.drag.card + 1)) ? dnd.over : null;

  return (
    <>
      <div className="board" role="list">
        {board.columns.map((col, ci) => (
          <section key={`${ci}-${col.title}`} role="listitem" aria-label={col.title} data-col-drop={ci} className={`kcol${line?.col === ci ? " over" : ""}`}>
            <header className="khead"><span className="cap grow">{col.title}</span><Count n={col.cards.length} className="kcount" /></header>
            <div className="kbody">
            {col.cards.map((card, i) => {
              const t = parseTaskLine("", 0, `- [ ] ${card.text}`);
              return (
                <div className="kcardwrap" key={card.start}>
                  {line?.col === ci && line.index === i && <div className="kdrop" />}
                  <article
                    className={`kcard${card.done ? " done" : ""}${dnd.drag?.col === ci && dnd.drag.card === i ? " dragging" : ""}`}
                    data-card={i}
                    tabIndex={0}
                    aria-roledescription="draggable card"
                    onPointerDown={(e) => dnd.pointerDown(e, ci, i)}
                    onKeyDown={(e) => dnd.keyDown(e, ci, i)}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <span className="kgrip" aria-hidden="true" />
                    <div className="kmain">
                      <button className="link ktitle" onClick={() => setEditing({ col: ci, card: i })}>{t?.title ?? card.text}</button>
                      {t && <TaskMeta task={t} source={false} overdue={!!t.due && !card.done && t.due < today()} />}
                    </div>
                  </article>
                </div>
              );
            })}
            {col.cards.length === 0 && <p className="muted small kempty">{col.complete ? "Finished cards show up here." : "Nothing here."}</p>}
            </div>
            {line?.col === ci && line.index === col.cards.length && <div className="kdrop" />}
            {adding === ci ? (
              <form className="addrow" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void apply((c) => addCard(c, ci, text)); setText(""); setAdding(null); }}>
                <input className="in" autoFocus aria-label={`New card in ${col.title}`} placeholder="Card title" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setAdding(null)} />
                <button className="btn" type="submit">Add</button>
              </form>
            ) : (
              <button className="addcard" onClick={() => { setText(""); setAdding(ci); }}>+ Add a card to {col.title}</button>
            )}
          </section>
        ))}
        <form className="kcol kadd" onSubmit={(e) => { e.preventDefault(); void apply((c) => addColumn(c, newCol)); setNewCol(""); }}>
          <input className="in" aria-label="New column name" placeholder="New column" value={newCol} onChange={(e) => setNewCol(e.target.value)} />
          <button className="pill" type="submit" disabled={!newCol.trim()}>+ Add column</button>
        </form>
      </div>
      <Live text={dnd.say} />
      {editing && board.columns[editing.col]?.cards[editing.card] && (
        <EditCard
          text={board.columns[editing.col].cards[editing.card].text}
          onClose={() => setEditing(null)}
          onSave={(v) => { void apply((c) => editCard(c, editing.col, editing.card, v)); setEditing(null); }}
          onDelete={() => { void apply((c) => deleteCard(c, editing.col, editing.card)); setEditing(null); }}
        />
      )}
    </>
  );
}

function EditCard({ text, onClose, onSave, onDelete }: { text: string; onClose: () => void; onSave: (t: string) => void; onDelete: () => void }) {
  const [v, setV] = useState(text);
  return (
    <Modal title="Edit card" onClose={onClose}>
      <input className="in" autoFocus aria-label="Card text" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && v.trim() && onSave(v)} />
      <p className="muted small mono">Dates and tags work here: @due(2026-11-01) !high #tag</p>
      <div className="btnrow">
        <button className="pill" onClick={() => { if (confirm("Delete this card?")) onDelete(); }}>Delete card</button>
        <button className="btn" disabled={!v.trim()} onClick={() => onSave(v)}>Save</button>
      </div>
    </Modal>
  );
}

function NewBoardDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (path: string) => void }) {
  const { save, notes } = useStore();
  const [name, setName] = useState("");
  const [cols, setCols] = useState("To do, Doing, Done");
  const [err, setErr] = useState("");
  const ok = /^[^/\\.][^/\\]*$/.test(name.trim()) && cols.split(",").some((c) => c.trim());
  const create = async () => {
    const path = `Boards/${name.trim()}.md`;
    if (notes[path] !== undefined) return setErr("A board with that name already exists.");
    await save(path, newBoard(cols.split(",").map((c) => c.trim()).filter(Boolean)));
    onCreate(path);
  };
  return (
    <Modal title="New board" onClose={onClose}>
      <input className="in" autoFocus aria-label="Board name" placeholder="Board name, e.g. Thesis" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="field"><span>Columns (separate with commas)</span><input className="in" aria-label="Columns" value={cols} onChange={(e) => setCols(e.target.value)} /></label>
      <p className="muted small">Saved as a note in the Boards folder, in the format Obsidian’s Kanban plugin uses. A column named Done checks cards off.</p>
      {err && <p className="errtext">{err}</p>}
      <div className="btnrow"><button className="pill" onClick={onClose}>Cancel</button><button className="btn" disabled={!ok} onClick={create}>Create board</button></div>
    </Modal>
  );
}

export function Board({ path }: { path?: string }) {
  const { boards, tasks, notes } = useStore();
  const { go } = useNav();
  const { prefs, setPrefs } = usePrefs();
  const [creating, setCreating] = useState(false);
  const [picking, setPicking] = useState(false); // the board list, opened from the title
  const [menu, setMenu] = useState(false); // sort, a new column, a new board: done once a month
  const [colName, setColName] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const project = path && boards.includes(path) ? path : undefined;
  const open = tasks.filter((t) => !t.done && !boards.includes(t.path)).length;
  const cards = project ? parseBoard(notes[project]).columns.reduce((n, c) => n + c.cards.length, 0) : 0;
  const title = project ? boardTitle(project) : "All tasks";
  const sortLabel = SORTS.find(([v]) => v === prefs.boardSort)?.[1] ?? SORTS[0][1];
  const tags = [...new Set(tasks.flatMap((t) => t.tags))].sort();
  const addColumn = () => {
    const name = colName.trim();
    if (!name) return;
    setPrefs({ kanbanColumns: [...new Set([...prefs.kanbanColumns, name])] });
    setColName("");
    setMenu(false);
  };

  return (
    <>
      {/* The board is the title: opening it picks a board, and the ⋯ beside it holds the three actions that are
          not worth a row each. */}
      <PageHead
        sub={project ? `${plural(cards, "card")} · ${sortLabel}` : `${title} · ${sortLabel}`}
        title={
          <button className="h1btn" aria-haspopup="dialog" aria-expanded={picking} onClick={() => setPicking(true)}>
            {title}<Icon name="down" size={17} />
          </button>
        }
        right={<button className="ib" aria-label="Board actions" aria-haspopup="dialog" onClick={() => setMenu(true)}><Icon name="more" size={18} /></button>}
      />
      {project ? <ProjectBoard key={project} path={project} /> : <GlobalBoard tag={tag} />}
      {picking && (
        <Modal title="Boards" onClose={() => setPicking(false)}>
          <div className="picklist">
            <button className={`pickrow${!project ? " on" : ""}`} onClick={() => { setPicking(false); go({ name: "board" }); }}>
              <span className="grow">All tasks</span><span className="muted small">{open} open</span>
            </button>
            {boards.map((b) => (
              <button key={b} className={`pickrow${b === project ? " on" : ""}`} onClick={() => { setPicking(false); go({ name: "board", path: b }); }}>
                <span className="grow">{boardTitle(b)}</span>
              </button>
            ))}
          </div>
          <div className="btnrow"><button className="btn" onClick={() => { setPicking(false); setCreating(true); }}>+ New board</button></div>
        </Modal>
      )}
      {menu && (
        <Modal title="Board actions" onClose={() => setMenu(false)}>
          <label className="field"><span>Sort cards by</span>
            <select className="in" aria-label="Sort cards by" value={prefs.boardSort} onChange={(e) => setPrefs({ boardSort: e.target.value as BoardSort })}>
              {SORTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          {tags.length > 0 && (
            <label className="field"><span>Show one tag</span>
              <select className="in" aria-label="Tag" value={tag ?? ""} onChange={(e) => setTag(e.target.value || null)}>
                <option value="">Every tag</option>
                {tags.map((x) => <option key={x} value={x}>#{x}</option>)}
              </select>
            </label>
          )}
          <label className="field"><span>New column</span>
            <input className="in" value={colName} onChange={(e) => setColName(e.target.value)} placeholder="In review" aria-label="New column name" />
          </label>
          <p className="muted small">Columns sit between To do and Done. A task is in a column when its note says <span className="mono">@status(name)</span>.</p>
          <div className="btnrow">
            <button className="pill" onClick={() => { setMenu(false); setCreating(true); }}>+ New board</button>
            {project && <button className="pill" onClick={() => { setMenu(false); go({ name: "editor", path: project }); }}>Open as a note</button>}
            <button className="btn" disabled={!colName.trim()} onClick={addColumn}>Add column</button>
          </div>
        </Modal>
      )}
      {creating && <NewBoardDialog onClose={() => setCreating(false)} onCreate={(p) => { setCreating(false); go({ name: "board", path: p }); }} />}
    </>
  );
}
