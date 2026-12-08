import { useState } from "react";
import { MONTHS, addDays, longDate, pad, parseDate, shortLongDate, today } from "../lib/dates";
import { useWide } from "../useWide";
import { dailyPath } from "../lib/daily";
import { snippet } from "../lib/markdown";
import { useNav } from "../nav";
import { usePrefs } from "../prefs";
import { useStore } from "../store";
import { Icon, TaskRow } from "./common";

export function Calendar({ date }: { date?: string }) {
  const { notes, tasks, openDaily, ready } = useStore();
  const { go } = useNav();
  const { prefs } = usePrefs();
  const mon = prefs.weekStart === "mon";
  const wide = useWide();
  const [sel, setSel] = useState(date ?? today());
  const [view, setView] = useState(() => {
    const d = parseDate(date ?? today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const lead = (new Date(view.y, view.m, 1).getDay() + (mon ? 6 : 0)) % 7;
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const shift = (n: number) => setView(({ y, m }) => {
    const d = new Date(y, m + n, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const dayPath = dailyPath(sel);
  const note = notes[dayPath];
  // Tasks written in that day's note (no due date needed) plus tasks elsewhere that fall due on it.
  const inNote = tasks.filter((t) => t.path === dayPath);
  const dueOn = tasks.filter((t) => t.due === sel && t.path !== dayPath);

  const t = today();
  const openIn = new Set(tasks.filter((t) => !t.done).map((t) => t.path));
  const dueDays = new Set(tasks.filter((t) => !t.done && t.due).map((t) => t.due!));

  const cells = [];
  // The drawn calendar fills the gaps with the neighbouring months greyed out: a blank first row reads as a grid
  // that failed to start, and the greyed numbers still say which weekday the month opened on.
  const prevDays = new Date(view.y, view.m, 0).getDate();
  for (let i = 0; i < lead; i++) {
    cells.push(<span key={`b${i}`} className="d oth" aria-hidden="true">{prevDays - lead + 1 + i}</span>);
  }
  for (let d = 1; d <= days; d++) {
    const key = `${view.y}-${pad(view.m + 1)}-${pad(d)}`;
    const open = dueDays.has(key) || openIn.has(dailyPath(key));
    const has = notes[dailyPath(key)] !== undefined;
    // Filled is "tasks due", hollow is "a note exists": two dots, two meanings, no legend needed.
    cells.push(
      <button
        key={key}
        className={`d${key === sel ? " on" : ""}${key === t && t !== sel ? " today" : ""}${open ? " o" : has ? " n" : ""}`}
        onClick={() => setSel(key)}
        aria-label={longDate(key)}
        aria-pressed={key === sel}
      >{d}</button>,
    );
  }

  // The last row is padded the same way, so every month is a whole number of weeks and the grid keeps its height.
  const tail = (7 - ((lead + days) % 7)) % 7;
  for (let i = 1; i <= tail; i++) cells.push(<span key={`t${i}`} className="d oth" aria-hidden="true">{i}</span>);

  const onToday = view.y === Number(t.slice(0, 4)) && view.m === Number(t.slice(5, 7)) - 1;
  // One line of week context, and it is a way in: the count is a button into Tasks with the filter already on.
  const weekEnd = addDays(t, 7);
  const dueThisWeek = tasks.filter((x) => !x.done && x.due && x.due >= t && x.due < weekEnd).length;
  const overdue = tasks.filter((x) => !x.done && x.due && x.due < t).length;

  return (
    <>
      <div className="pagehead">
        <h1 className="ttl calttl grow">{MONTHS[view.m]} {view.y}</h1>
        {(!onToday || sel !== t) && (
          <button className="pill" onClick={() => { setSel(t); const d = parseDate(t); setView({ y: d.getFullYear(), m: d.getMonth() }); }}>Today</button>
        )}
        <button className="ib" onClick={() => shift(-1)} aria-label="Previous month"><Icon name="back" /></button>
        <button className="ib" onClick={() => shift(1)} aria-label="Next month"><Icon name="fwd" /></button>
      </div>
      <div className="cal">
        {/* initials, as drawn: seven words in a 358px column push the numbers down and read as a sentence */}
        {(mon ? ["M", "T", "W", "T", "F", "S", "S"] : ["S", "M", "T", "W", "T", "F", "S"]).map((x, i) => <b key={i}>{x}</b>)}
        {cells}
      </div>
      {(dueThisWeek > 0 || overdue > 0) && (
        <button className="weekline" onClick={() => go({ name: "tasks", query: overdue > 0 ? "due:overdue" : "due:week" })}>
          {dueThisWeek > 0 && <>{dueThisWeek} due this week</>}
          {dueThisWeek > 0 && overdue > 0 && <span className="sep">·</span>}
          {overdue > 0 && <>{overdue} overdue</>}
        </button>
      )}
      <section className="stack">
        <div className="rowhead">
          <h2 className="dayttl grow">{wide ? longDate(sel) : shortLongDate(sel)}</h2>
          {note && <button className="link" onClick={async () => go({ name: "editor", path: await openDaily(sel) })}>Open note ›</button>}
        </div>
        {inNote.map((x) => <TaskRow key={x.id} task={x} source={false} />)}
        {dueOn.map((x) => <TaskRow key={x.id} task={x} />)}
        {/* while the folder is still being read, "nothing on this day" would be a lie that flashes on screen */}
        {!ready && <p className="muted">Reading your notes…</p>}
        {ready && !inNote.length && !dueOn.length && <p className="muted">Nothing on this day.</p>}
        <button className="newnote" onClick={async () => go({ name: "editor", path: await openDaily(sel) })}>
          + Add a task on {wide ? longDate(sel) : shortLongDate(sel)}
        </button>
        {note && snippet(note, 160) && <p className="muted small">{snippet(note, 160)}</p>}
      </section>
    </>
  );
}

