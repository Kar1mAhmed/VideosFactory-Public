// Every formatter the pages show numbers, sizes, times and names with. One home, so a size reads
// the same on every page. All take raw API values (ISO strings, bytes, milliseconds).

// ---------- dates and times ----------

/** A calendar date with the year: "11 Dec 2026". */
export const calendarDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** "just now", "5 min ago", "3 h ago", then a date: "12 Dec 2026". */
export const when = (iso: string) => {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return calendarDate(iso);
};

/** The exact local date and time, for a tooltip behind a relative time or an expiry. */
export const exactTime = (iso: string) => new Date(iso).toLocaleString();

/** A calendar day (`YYYY-MM-DD`, read as UTC): "12 Dec", or "Sat, 12 Dec" when long. */
export const dayLabel = (day: string, long = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(long ? { weekday: "short" } : {}), timeZone: "UTC" });

// ---------- the team's time (publishing) ----------
// Publishing runs on Egypt time, whatever timezone or locale the browser has: a post scheduled for
// 17:30 goes out at 17:30 in Cairo, and every schedule time is shown in Cairo time.

export const TEAM_TZ = "Africa/Cairo";
export const TEAM_TZ_LABEL = "Cairo time";

/** The wall-clock fields of an instant in the team's zone. */
const teamParts = (d: Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TEAM_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
};

/** A date as a datetime-local input wants it, in Cairo time: "2026-12-10T14:30". */
export const teamInputValue = (date: Date) => {
  const t = teamParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.y}-${pad(t.mo)}-${pad(t.d)}T${pad(t.h)}:${pad(t.mi)}`;
};

/** A datetime-local value ("2026-12-10T14:30") read as Cairo wall time, as the real instant. An invalid date for a value that is not one. */
export const fromTeamInput = (value: string) => {
  const [date = "", time = ""] = value.split("T");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  if (Number.isNaN(wall)) return new Date(NaN);
  // Start from the wall time read as UTC and correct by Cairo's offset at that instant; the second
  // pass settles a time next to a daylight-saving change.
  let at = wall;
  for (let i = 0; i < 2; i++) {
    const t = teamParts(new Date(at));
    at += wall - Date.UTC(t.y, t.mo - 1, t.d, t.h, t.mi);
  }
  return new Date(at);
};

/** A time in Cairo: "11 Dec 2026, 17:30 Cairo time", or "11 Dec, 17:30 Cairo time" without the year. */
export const teamTime = (iso: string, withYear = true) =>
  `${new Date(iso).toLocaleString("en-GB", { timeZone: TEAM_TZ, day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} ${TEAM_TZ_LABEL}`;

// ---------- durations ----------

/** Seconds, rounded to whole ones, as m:ss. */
const minSec = (seconds: number) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Milliseconds as m:ss; empty when unknown. For videos and voiceovers. */
export const mediaLength = (ms: number | null) => (ms == null ? "" : minSec(ms / 1000));

/** Milliseconds as "4.2 s" under ten seconds, m:ss above; empty when unknown. For sounds. */
export const clock = (ms: number | null) => (ms == null ? "" : ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : minSec(ms / 1000));

/** A total length in words: "45 s", "12 min 5 s". */
export const totalLength = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

/** Seconds as m:ss, a dash when unknown. For watch times. */
export const watchTime = (seconds: number | null) => (seconds == null ? "–" : minSec(seconds));

// ---------- sizes ----------

/** Bytes as B, KB or MB with one decimal: "512 B", "48 KB", "12.4 MB". */
export const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

// ---------- counts ----------

/** A statistic (views, likes): full below 10,000, compact above ("12K"), a dash when unknown. */
export const statNumber = (n: number | null | undefined) =>
  n == null ? "–" : new Intl.NumberFormat(undefined, { notation: Math.abs(n) >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);

/** A percentage with one decimal under 10: "4.2%", "37%"; a dash when unknown. */
export const percent = (n: number | null) => (n == null ? "–" : `${n.toFixed(n < 10 ? 1 : 0)}%`);

/** A whole number with the reader's thousands separator: "1,234". */
export const wholeNumber = (n: number) => n.toLocaleString();

/** How many words a text has. */
export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** "1,234 words", or "Empty" for a blank text. */
export const wordsIn = (text: string) => {
  const n = wordCount(text);
  return n ? `${wholeNumber(n)} words` : "Empty";
};

/** "1 source", "3 sources". Pass the plural when it is not the singular plus s. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- names and text ----------

/** Up to two initials of a name, for avatars: the first letter or digit of each of the first two words that have one ("Claude (Test)" is "CT"). */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .map((c) => c.toUpperCase())
    .join("") || "?";

/** True when every word of the query is in the text, ignoring case. The search rule of every list. */
export const matchesQuery = (text: string, query: string) =>
  query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.toLowerCase().includes(w));

// ---------- form values ----------

/** A name to start from, made from an uploaded file's name: "antilia_mumbai-2.jpg" → "Antilia mumbai 2". */
export const titleFromFileName = (fileName: string) => {
  const base = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return base.charAt(0).toUpperCase() + base.slice(1);
};
