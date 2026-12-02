export const pad = (n: number) => String(n).padStart(2, "0");
export const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const today = () => fmt(new Date());
export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
};

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const weekdayKey = (s: string) => DAY_KEYS[parseDate(s).getDay()];

/** "Thursday, 29 October" */
export const longDate = (s: string) => {
  const d = parseDate(s);
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
/** "29 Oct" */
/** "Thu, 5 Nov" - the long form wraps onto two lines in a phone-sized header. */
export const shortLongDate = (s: string) => {
  const d = parseDate(s);
  return `${DAY_NAMES[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
export const shortDate = (s: string) => {
  const d = parseDate(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
/** "now", "12m", "3h", "2d", then the date — how long ago a note changed, in the width of one chip. */
export const ago = (ms: number, now = Date.now()) => {
  const mins = Math.floor(Math.max(0, now - ms) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d` : shortDate(fmt(new Date(ms)));
};

const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

function addMonths(s: string, n: number, day?: number): string {
  const d = parseDate(s);
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dd = Math.min(day ?? d.getDate(), daysInMonth(target.getFullYear(), target.getMonth()));
  return fmt(new Date(target.getFullYear(), target.getMonth(), dd));
}

/**
 * Next due date for a repeating task, counted from the old due date.
 * Rules: daily | weekdays | weekly | weekly:thu | monthly | monthly:29 | yearly
 */
export function nextOccurrence(due: string, rule: string): string | null {
  const [kind, arg] = rule.trim().toLowerCase().split(":");
  switch (kind) {
    case "daily":
      return addDays(due, 1);
    case "weekdays": {
      let n = addDays(due, 1);
      while (["sat", "sun"].includes(weekdayKey(n))) n = addDays(n, 1);
      return n;
    }
    case "weekly": {
      if (!arg) return addDays(due, 7);
      const want = DAY_KEYS.indexOf(arg.slice(0, 3));
      if (want < 0) return null;
      let n = addDays(due, 1);
      while (parseDate(n).getDay() !== want) n = addDays(n, 1);
      return n;
    }
    case "monthly": {
      if (arg) return addMonths(due, 1, Number(arg));
      // `@repeat(monthly)` keeps the day of the month. A task due on the 31st would clamp to the 28th in February and
      // then stay on the 28th for good, so a due date on the last day of its month means "the end of every month".
      const d = parseDate(due);
      if (d.getDate() === daysInMonth(d.getFullYear(), d.getMonth())) {
        const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
        return fmt(new Date(next.getFullYear(), next.getMonth(), daysInMonth(next.getFullYear(), next.getMonth())));
      }
      return addMonths(due, 1);
    }
    case "yearly":
      return addMonths(due, 12);
    default:
      return null;
  }
}
