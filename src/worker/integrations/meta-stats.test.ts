import { describe, expect, it } from "vitest";
import { facebookReelFigures } from "./meta-stats";

const metric = (name: string, value: unknown) => ({ name, period: "lifetime", values: [{ value }] });

describe("facebookReelFigures", () => {
  it("reads a Reel's own metric names", () => {
    const s = facebookReelFigures({
      data: [
        metric("fb_reels_total_plays", 1200),
        metric("blue_reels_play_count", 900),
        metric("post_impressions_unique", 800),
        metric("post_video_avg_time_watched", 6500),
        metric("post_video_view_time", 7_800_000),
        metric("post_video_likes_by_reaction_type", { REACTION_LIKE: 30, REACTION_LOVE: 5 }),
        metric("post_video_social_actions", { COMMENT: 4, SHARE: 2 }),
        metric("post_video_retention_graph", { "0": 1, "20": 0.4, "40": 0.1 }),
      ],
    });
    expect(s).toEqual({
      views: 1200,
      reach: 800,
      likes: 35,
      comments: 4,
      shares: 2,
      avgViewDuration: 6.5,
      minutesWatched: 130,
      retention: [
        [0, 1],
        [0.5, 0.4],
        [1, 0.1],
      ],
    });
  });

  it("falls back to the plain video names", () => {
    const s = facebookReelFigures({
      data: [
        metric("total_video_views", 640),
        metric("total_video_avg_time_watched", 7200),
        metric("total_video_view_total_time", 4_608_000),
        metric("total_video_stories_by_action_type", { like: 20, comment: 2, share: 1 }),
      ],
    });
    expect(s).toMatchObject({ views: 640, reach: null, likes: 20, comments: 2, shares: 1, avgViewDuration: 7.2, minutesWatched: 76.8, retention: [] });
  });

  it("gives null, never 0, for what Facebook does not return", () => {
    expect(facebookReelFigures({ data: [] })).toEqual({
      views: null,
      reach: null,
      likes: null,
      comments: null,
      shares: null,
      avgViewDuration: null,
      minutesWatched: null,
      retention: [],
    });
  });
});
