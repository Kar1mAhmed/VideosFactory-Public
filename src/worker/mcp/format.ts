// Formatting helpers for tool replies that more than one feature's tools use. Sizes, lengths and
// word counts are in platform/format.ts, because services and views use them too.

export const json = (v: unknown) => JSON.stringify(v, null, 2);

/** Bytes as base64, in chunks so a large picture does not overflow the call stack. */
export function toBase64(bytes: ArrayBuffer): string {
  const u8 = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
