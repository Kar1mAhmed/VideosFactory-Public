// Numbers written out for people: file sizes, lengths and word counts. Used by services, views
// and tool replies alike, so they live below the features.
//
// The size and length pairs give different text for the same number on purpose (each keeps the
// output its tools have always given), so pick by name.

/** A file size in B, KB or MB: "512 B", "3 KB", "1.2 MB" (sources, components, freed video files). */
export const sizeInBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

/** A file size in KB or MB, never under "1 KB" (images). */
export const sizeInKilobytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** A length as minutes and seconds, "1:05" (videos, voiceovers). */
export const lengthAsClock = (ms: number | null) =>
  ms == null ? "unknown length" : `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;

/** A length in seconds with one decimal under 10 s ("4.2 s"), else minutes and seconds (sounds). */
export const lengthWithSeconds = (ms: number | null) => (ms == null ? "unknown length" : ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : lengthAsClock(ms));

/** How many words a text has: runs of characters between white space. */
export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
