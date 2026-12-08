import { useDeferredValue, useMemo, useState } from "react";
import { addDays, today } from "../lib/dates";
import { describeWhen, parseWhen } from "../lib/natural";
import { usePrefs } from "../prefs";
import { groupTasks } from "../lib/tasks";
import { describeQuery, parseQuery, taskMatches } from "../lib/search";
import { useStore } from "../store";
import { Count, Icon, PageHead, TaskRow } from "./common";

const PAGE = 100; // rows drawn per section before "Show more"

export function Tasks({ query = "" }: { query?: string }) {
  const { tasks, addTaskToToday } = useStore();
  const { prefs } = usePrefs();
  const [status, setStatus] = useState<"open" | "done">("open");
  const [tag, setTag] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [q, setQ] = useState(query); // a filter can arrive already on, from the calendar's week line
  const [pick, setPick] = useState(false); // the tag list, opened from the "+" chip
  const [more, setMore] = useState<Record<string, number>>({}); // extra rows revealed per section
  const day = today();
  // The same search a note takes (tag:, due:, is:), read against the tasks themselves: this screen is where a task
  // buried in a folder of notes has to be findable without knowing which note it is in.
  // Typing stays at frame rate while the sweep over every note catches up: the query that drives the results is one
  // render behind the one in the box.
  const shown = useDeferredValue(q);
  const parsed = useMemo(() => parseQuery(shown), [shown]);
  const matched = useMemo(() => tasks.filter((x) => taskMatches(parsed, x, day)), [tasks, parsed, day]);
  const base = useMemo(() => (tag ? matched.filter((x) => x.tags.includes(tag)) : matched), [matched, tag]);
  const tags = [...new Set(tasks.flatMap((x) => x.tags))].sort();
  const g = groupTasks(base, day);
  const open = base.filter((x) => !x.done).length;
  const sections: [string, typeof base][] = [["Overdue", g.overdue], ["Today", g.today], ["This week", g.week], ["Later", g.later], ["No date", g.nodate]];
  const done = base.filter((x) => x.done && (prefs.doneDays === 0 || (x.doneOn && x.doneOn >= addDays(day, -prefs.doneDays))));
  const doneShown = done.slice(0, PAGE + (more.Done ?? 0));
  // One "Show more" for every list, so Done pages like the Open sections instead of stopping dead at 100 rows.
  const showMore = (key: string, left: number) => (
    <button className="pill" onClick={() => setMore({ ...more, [key]: (more[key] ?? 0) + PAGE })}>Show {Math.min(PAGE, left)} more</button>
  );
  const searching = !!(q.trim() || tag);
  // What is filtering right now, as chips you can pull off: the row says what the list is, not what it could be.
  const filters = [...q.matchAll(/(?:^|\s)(tag|in|due|is|has):("[^"]+"|\S+)/gi)].map((m) => ({
    raw: m[0].trim(),
    label: `${m[1].toLowerCase()}:${m[2].replace(/"/g, "")}`,
  }));
  const drop = (raw: string) => setQ(q.replace(raw, " ").replace(/\s+/g, " ").trim());
  const filterCount = filters.length + (tag ? 1 : 0);

  return (
    <>
      <PageHead sub={`${open} open · ${new Set(tasks.filter((t) => !t.done).map((t) => t.path)).size} notes`} title="All tasks" />
      <div className="searchwrap">
        <Icon name="search" size={16} />
        <input
          className="in"
          type="search"
          placeholder="Search — tag:, due:, is:"
          aria-label="Search tasks"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {filterCount > 0 && <span className="chip hi nfilters">{filterCount} filter{filterCount === 1 ? "" : "s"}</span>}
        <button className={`chip fchip${pick ? " on" : ""}`} aria-pressed={pick} aria-label="Add a filter" onClick={() => setPick(!pick)}>
          <Icon name={pick ? "x" : "plus"} size={13} />
        </button>
      </div>
      {parsed.filtered && <p className="muted small queryhint">{describeQuery(parsed)} · {matched.length} task{matched.length === 1 ? "" : "s"}</p>}
      <div className="seg segfull" aria-label="Status">
        <button aria-pressed={status === "open"} className={status === "open" ? "on" : ""} onClick={() => setStatus("open")}>Open<Count n={open} className="segcount" /></button>
        <button aria-pressed={status === "done"} className={status === "done" ? "on" : ""} onClick={() => setStatus("done")}>Done<Count n={done.length} className="segcount" /></button>
      </div>
      {(filterCount > 0 || pick) && (
        <div className="pillrow scrollrow tagrow filterchips">
          {tag && <button className="chip on" onClick={() => setTag(null)}>#{tag}<Icon name="x" size={12} /></button>}
          {filters.map((f) => (
            <button key={f.raw} className="chip on" onClick={() => drop(f.raw)}>{f.label}<Icon name="x" size={12} /></button>
          ))}
        </div>
      )}
      {pick && (
        <div className="pillrow scrollrow tagrow">
          {tags.length === 0 && <span className="muted small">No tags yet.</span>}
          {tags.map((x) => (
            <button key={x} className={`chip${tag === x ? " on" : ""}`} aria-pressed={tag === x} onClick={() => { setTag(tag === x ? null : x); setPick(false); }}>
              #{x}
            </button>
          ))}
        </div>
      )}
      <div className="tasklist">
        {status === "open" ? (
          sections.map(([title, list]) => list.length > 0 && (
            <div key={title}><div className="cap">{title}{list.length > PAGE && <span className="muted"> · {list.length}</span>}</div>
              {list.slice(0, PAGE + (more[title] ?? 0)).map((t) => <TaskRow key={t.id} task={t} />)}
              {list.length > PAGE + (more[title] ?? 0) && showMore(title, list.length - PAGE - (more[title] ?? 0))}
            </div>
          ))
        ) : (
          <>
            {doneShown.map((t) => <TaskRow key={t.id} task={t} />)}
            {done.length > doneShown.length && showMore("Done", done.length - doneShown.length)}
          </>
        )}
        {(status === "open" ? open === 0 : done.length === 0) && <p className="muted">{searching ? "Nothing matches this search." : "Nothing here."}</p>}
      </div>
      {/* Capture pinned above the tab bar: adding a task stays one thumb away however far the list has scrolled. */}
      <form className="addrow addbar" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { addTaskToToday(text.trim()); setText(""); } }}>
        <input className="in" placeholder="Add a task to today’s note" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" type="submit">Add</button>
      </form>
      {(() => {
        const said = parseWhen(text);
        return said.day || said.at ? <p className="muted small addhint">{describeWhen(said)}</p> : null;
      })()}
    </>
  );
}
