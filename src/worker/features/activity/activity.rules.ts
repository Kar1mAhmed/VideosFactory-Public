// The pure rule of the activity feed: how many lines a session gets.

/** 1 to 100, 30 when it does not say. */
export const activityLimit = (v: unknown): number => Math.min(100, Math.max(1, typeof v === "number" ? Math.round(v) : 30));
