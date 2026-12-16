// The Videos table as a CSV file, built in the browser from the rows on the page: the current filters
// and sort, and the columns the person has chosen (Trend, a drawing, is left out).
import type { StatsRowView } from "../../../../shared/contracts/analytics";
import type { RowContext, StatColumn } from "./columns";
import { platformLabel } from "./stats";

const BOM = "\uFEFF";

const escape = (v: unknown) => {
  if (v == null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export interface CsvInput {
  rows: StatsRowView[];
  columns: StatColumn[];
  contextOf: (r: StatsRowView) => RowContext;
  rangeDays: number;
}

export function statsCsv({ rows, columns, contextOf, rangeDays }: CsvInput): string {
  const numbers = columns.filter((c) => c.csv);
  const head = ["Title", "Project", "Platform", "Channel", "Posted", "URL", ...numbers.map((c) => c.csv?.header(rangeDays))];
  const lines = rows.map((r) => {
    const ctx = contextOf(r);
    return [r.title, r.projectName, platformLabel(r.platform), r.accountName, r.postedAt?.slice(0, 10), r.url, ...numbers.map((c) => c.csv?.value(r, ctx))]
      .map(escape)
      .join(",");
  });
  return [head.map(escape).join(","), ...lines].join("\n");
}

/** Saves text as a file. A byte-order mark first, so Excel reads Arabic titles as UTF-8. */
export function downloadCsv(fileName: string, text: string) {
  const blob = new Blob([BOM + text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
}
