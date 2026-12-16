// Export CSV: the columns a person chose, and values quoted the way spreadsheets read them.
import { describe, expect, it } from "vitest";
import type { StatsRowView } from "../../../../shared/contracts/analytics";
import { COLUMNS, sortStats } from "./columns";
import { statsCsv } from "./csv";

const row = (over: Partial<StatsRowView>): StatsRowView => ({
  publicationId: "p1",
  videoId: "v1",
  platform: "youtube",
  title: "A video",
  projectId: "pr1",
  projectName: "Curious science",
  accountName: "Main channel",
  hasPoster: false,
  postedAt: "2026-12-01T10:00:00Z",
  url: "https://youtu.be/x",
  privacy: "public",
  missingSince: null,
  views: 100,
  likes: 10,
  comments: 2,
  shares: 3,
  minutesWatched: 60,
  avgViewDuration: 21,
  avgViewPercentage: 55.56,
  subscribersGained: 1,
  viewsWeekAgo: null,
  fetchedAt: null,
  ...over,
});
const contextOf = () => ({ gained: 40, trend: [1, 2] });
const pick = (...ids: string[]) => COLUMNS.filter((c) => ids.includes(c.id));

describe("Export CSV", () => {
  it("has the identity columns, then only the chosen number columns, without the trend drawing", () => {
    const csv = statsCsv({ rows: [row({})], columns: pick("views", "gained", "trend", "avgWatched"), contextOf, rangeDays: 30 });
    const [head, line] = csv.split("\n");
    expect(head).toBe("Title,Project,Platform,Channel,Posted,URL,Views,Gained (30 days),Avg watched %");
    expect(line).toBe("A video,Curious science,YouTube,Main channel,2026-12-01,https://youtu.be/x,100,40,55.6");
  });

  it("quotes commas, quotes and line breaks, and leaves unknown numbers empty", () => {
    const csv = statsCsv({ rows: [row({ title: 'Say "hi", world', views: null })], columns: pick("views"), contextOf, rangeDays: 7 });
    expect(csv.split("\n")[1]).toBe('"Say ""hi"", world",Curious science,YouTube,Main channel,2026-12-01,https://youtu.be/x,');
  });

  it("follows the table's sort, nulls last", () => {
    const rows = [row({ publicationId: "a", views: 5 }), row({ publicationId: "b", views: null }), row({ publicationId: "c", views: 50 })];
    expect(sortStats(rows, { id: "views", dir: "desc" }, contextOf).map((r) => r.publicationId)).toEqual(["c", "a", "b"]);
    expect(sortStats(rows, { id: "views", dir: "asc" }, contextOf).map((r) => r.publicationId)).toEqual(["a", "c", "b"]);
  });
});
