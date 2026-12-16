// Identifiers for rows: a short prefix that says what the row is, then random letters and digits.

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
export function randomString(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  // 256 % 36 leaves a small bias, which is fine for identifiers; secrets use randomToken().
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}
export const newId = (prefix: string) => `${prefix}_${randomString(14)}`;
