import { useEffect, useMemo, useState } from "react";
import { ago, longDate, today } from "../lib/dates";
import { describeWhen, parseWhen } from "../lib/natural";
import { applyCarryOver, dailyPath, findCarryOver } from "../lib/daily";
import { noteTitle, snippet } from "../lib/markdown";
import { plural } from "../lib/plural";
import { useNav } from "../nav";
import { usePrefs } from "../prefs";
import { useStore } from "../store";
import { Icon, NewFolderDialog, PageHead, Ring, TaskRow } from "./common";

export function Home() {
  const { notes, mtimes, tasks, dirs, ready, error, conflicts, pinned, openDaily, save, addTaskToToday } = useStore();
  const { prefs, setPrefs } = usePrefs();
  const { go } = useNav();
  const [text, setText] = useState("");
  const [addErr, setAddErr] = useState("");
  const [newFolder, setNewFolder] = useState(false);
  const [show, setShow] = useState<"open" | "done" | "all">("open");
  const t = today();
  const p = dailyPath(t);

  // Creating today's note when the app opens is the "daily note" feature.
  useEffect(() => {
    if (ready && !error && prefs.autoCreateDaily) openDaily(t);
  }, [ready, error, t, openDaily, prefs.autoCreateDaily]);

  const inToday = tasks.filter((x) => x.path === p);
  const done = inToday.filter((x) => x.done);
  // The card is today's list, in the order the note holds it: finished rows say so instead of hiding behind a tab.
  const todays = inToday;
  // Today's work is not only what was written in today's note: anything overdue or due today belongs on this card too.
  const overdue = tasks.filter((x) => !x.done && x.due && x.due < t && x.path !== p);
  const dueToday = tasks.filter((x) => x.due === t && !x.done && x.path !== p);
  const elsewhere = [...overdue, ...dueToday];
  const card = [...inToday, ...elsewhere]; // every row the card draws, which is what the ring counts
  const carry = useMemo(() => findCarryOver(notes, t), [notes, t]);
  const showCarry = carry && prefs.carryOver === "ask" && prefs.carryDismissed !== t && notes[p] !== undefined;
  const folders = dirs.filter((d) => !d.includes("/"));
  const count = (f: string) => Object.keys(notes).filter((n) => n.startsWith(f + "/")).length;

  const doCarry = async () => {
    if (!carry) return;
    const r = applyCarryOver(notes[p], notes[carry.from], carry.tasks);
    await save(p, r.today);
    await save(carry.from, r.prev);
  };
  // "Carry over automatically" does it once per day, as soon as today's note exists.
  useEffect(() => {
    if (prefs.carryOver === "auto" && carry && notes[p] !== undefined && prefs.carryDismissed !== t) {
      setPrefs({ carryDismissed: t });
      void doCarry();
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    if (!text.trim()) return;
    try {
      await addTaskToToday(text.trim());
      setText("");
      setAddErr("");
    } catch (e) {
      // On a phone the write can fail (the folder lost its permission, the sync app is mid-swap); say so instead of
      // leaving the input sitting there with nothing happening.
      setAddErr(`Could not save the task: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <>
      <PageHead sub={longDate(t)} title="Home" />
      {(conflicts.length > 0 || showCarry) && (
        <div className="strip">
          <span className="striplabel grow">
            <Icon name="alert" size={15} />
            {conflicts.length > 0 && <b>{conflicts.length} conflict{conflicts.length > 1 ? "s" : ""}</b>}
            {conflicts.length > 0 && showCarry && " · "}
            {showCarry && carry && <>{carry.tasks.length} carried over</>}
          </span>
          {conflicts.length > 0 && <button className="btn quiet" onClick={() => go({ name: "conflicts" })}>Review</button>}
          {showCarry && carry && <button className="btn" onClick={doCarry}>Carry</button>}
        </div>
      )}
      <section className="card stack">
        <div className="rowhead">
          <button className="h2 h2btn grow" onClick={() => go({ name: "editor", path: p })}>Today</button>
          <span className="progress" aria-label={`${done.length} of ${card.length} done`}>
            <Ring done={done.length} total={card.length} />
            {done.length} of {card.length}
          </span>
        </div>
        {/* Finished work stays one tap away without pretending to be part of the list. */}
        <div className="segtext" role="radiogroup" aria-label="Show">
          {(["open", "done", "all"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={show === v} className={show === v ? "on" : ""} onClick={() => setShow(v)}>
              {v === "open" ? "Open" : v === "done" ? "Done" : "All"}
            </button>
          ))}
        </div>
        {notes[p] === undefined && ready && <button className="btn" onClick={() => openDaily(t)}>Create today’s note</button>}
        {notes[p] !== undefined && inToday.length === 0 && elsewhere.length === 0 && (
          <p className="muted">Nothing planned yet. Add a task below, or open the note to write.</p>
        )}
        {todays.filter((x) => show === "all" || (show === "done" ? x.done : !x.done)).map((x) => <TaskRow key={x.id} task={x} source={false} />)}
        {overdue.length > 0 && <div className="cap">Overdue</div>}
        {overdue.map((x) => <TaskRow key={x.id} task={x} />)}
        {dueToday.length > 0 && <div className="cap">Due today</div>}
        {dueToday.map((x) => <TaskRow key={x.id} task={x} />)}
        <form className="addrow" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input className="in" placeholder="Add a task to today" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" type="submit">Add</button>
        </form>
        {(() => {
          const said = parseWhen(text);
          return said.day || said.at ? <p className="muted small addhint">{describeWhen(said)}</p> : null;
        })()}
        {addErr && <p className="errtext" role="alert">{addErr}</p>}
        {notes[p] && snippet(notes[p], 140) && <p className="muted small">{snippet(notes[p], 140)}</p>}
      </section>
      {pinned.length > 0 && (
        <>
          <div className="cap">Pinned</div>
          <div className="grid">
            {pinned.slice(0, 6).map((n) => (
              <button key={n} className="fold" onClick={() => go({ name: "editor", path: n })}>
                <Icon name="pin" size={18} /><span className="fname">{noteTitle(n, notes[n])}</span><span className="muted small">{snippet(notes[n], 50)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cap">Folders</div>
      <div className="folds">
        {folders.map((f) => {
          // The latest note in the folder says more than how many notes are inside it.
          let last: { path: string; mtime: number } | null = null;
          for (const p in notes) {
            if (!p.startsWith(f + "/")) continue;
            const mtime = mtimes[p] ?? 0;
            if (!last || mtime > last.mtime) last = { path: p, mtime };
          }
          return (
            <button key={f} className="folder" onClick={() => go({ name: "notes", folder: f })}>
              <Icon name="folder" size={18} />
              <span className="grow fcol">
                <span className="fname">{f}</span>
                <span className="pv">{last ? noteTitle(last.path, notes[last.path]) : plural(count(f), "note")}</span>
              </span>
              {last && <span className="when">{ago(last.mtime)}</span>}
            </button>
          );
        })}
        <button className="folder new" onClick={() => setNewFolder(true)}>+ New folder</button>
      </div>
      {newFolder && <NewFolderDialog onClose={() => setNewFolder(false)} />}
    </>
  );
}
