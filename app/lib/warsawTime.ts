/*
 * The studio works in Polish time. These helpers convert between instants
 * (epoch ms) and Warsaw wall-clock time with Intl alone, so they give the
 * same answer on the VPS (UTC), in any browser and on DST change days.
 * Calendar dates are plain "YYYY-MM-DD" strings.
 */

const ZONE = "Europe/Warsaw";
const MINUTE = 60_000;

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function warsawParts(ms: number) {
  const parts: Record<string, string> = {};
  for (const { type, value } of partsFormat.formatToParts(ms)) {
    parts[type] = value;
  }
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Calendar date in Warsaw of the given instant. */
export function warsawDate(ms: number): string {
  return warsawParts(ms).date;
}

/** Minutes since midnight in Warsaw of the given instant. */
export function warsawMinutes(ms: number): number {
  return warsawParts(ms).minutes;
}

function utcMs(date: string, minutes = 0): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 0, minutes);
}

/** How far Warsaw is ahead of UTC at the given instant, in ms. */
function offsetAt(ms: number): number {
  const { date, minutes } = warsawParts(ms);
  return utcMs(date, minutes) - Math.floor(ms / MINUTE) * MINUTE;
}

/** The instant when Warsaw clocks show `minutes` after midnight of `date`. */
export function warsawInstant(date: string, minutes: number): number {
  const asUtc = utcMs(date, minutes);
  const guess = asUtc - offsetAt(asUtc);
  // The offset can differ between the guess and the answer around a change.
  return asUtc - offsetAt(guess);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtc(utcMs(date) + days * 24 * 60 * MINUTE);
}

/** Same day `months` later, clamped to the last day of a shorter month. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(date: string): number {
  return (new Date(utcMs(date)).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: string): string {
  return addDays(date, -weekdayIndex(date));
}
