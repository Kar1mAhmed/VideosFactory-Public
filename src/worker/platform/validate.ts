// Reading input from outside (a body, a query, MCP arguments): one implementation of each
// small reader, so every route and tool trims, caps and checks the same way.
import { fail } from "./errors";

/** A trimmed string of at most `max` characters; anything that is not a string reads as "". */
export const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A lower-cased email address, or a 400 asking for a valid one. */
export const email = (v: unknown): string => {
  const e = text(v, 200).toLowerCase();
  if (!EMAIL.test(e)) throw fail(400, "Enter a valid email address.");
  return e;
};

/** The value when it is a string (untrimmed, uncapped), else undefined: for "only what is sent changes". */
export const optionalString = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** The value when it is a number, else undefined. */
export const optionalNumber = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);

/** The value when it is a boolean, else undefined. */
export const optionalBoolean = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);
