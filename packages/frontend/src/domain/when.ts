/**
 * Timestamp -> the relative labels the design asks for.
 *
 * Review cards show "2h ago" / "yesterday"; rating cards on a profile show
 * "sep 26" / "just now". Both are lowercase, per the brand voice.
 *
 * `now` is a parameter rather than a call to Date.now() so these stay pure and
 * testable without faking the clock.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "just now" · "14m ago" · "2h ago" · "yesterday" · "sep 26" */
export function relativeLabel(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const elapsed = now.getTime() - then.getTime();

  // Clock skew between device and server shouldn't render "in 3 hours".
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  if (elapsed < 2 * DAY) return 'yesterday';
  return shortDate(iso);
}

/** "sep 26" — used once something is too old for a relative label. */
export function shortDate(iso: string): string {
  const date = new Date(iso);
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** Profile rating cards read "rated {label}", so recent edits say "just now". */
export function ratedAtLabel(iso: string, now: Date = new Date()): string {
  const elapsed = now.getTime() - new Date(iso).getTime();
  return elapsed < HOUR ? 'just now' : shortDate(iso);
}
