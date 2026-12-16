// Sealing and opening stored sign-in tokens: round trip, a fresh IV each time, old plaintext
// passing through, and clear errors for a missing or wrong key. Then the strict form for other
// secrets (sealSecret / openSecret): bound to a purpose, and never stored or read without the key.
import { describe, expect, it } from "vitest";
import { isSealed, openSecret, openToken, sealSecret, sealToken } from "./token-cipher";

const KEY = "a-long-random-test-key-0123456789abcdef";

describe("token cipher", () => {
  it("seals a token so it can be opened only with the same key", async () => {
    const sealed = await sealToken(KEY, "ya29.secret-access");
    expect(isSealed(sealed)).toBe(true);
    expect(sealed).not.toContain("secret-access");
    expect(await openToken(KEY, sealed)).toBe("ya29.secret-access");
  });

  it("uses a fresh IV for every seal", async () => {
    expect(await sealToken(KEY, "same")).not.toBe(await sealToken(KEY, "same"));
  });

  it("leaves null, empty and already sealed values alone, and stores as is without a key", async () => {
    const sealed = await sealToken(KEY, "tok");
    expect(await sealToken(KEY, null)).toBeNull();
    expect(await sealToken(KEY, "")).toBe("");
    expect(await sealToken(KEY, sealed)).toBe(sealed);
    expect(await sealToken(undefined, "tok")).toBe("tok");
  });

  it("passes a token stored before encryption through", async () => {
    expect(await openToken(KEY, "plain-old-token")).toBe("plain-old-token");
    expect(await openToken(undefined, "plain-old-token")).toBe("plain-old-token");
    expect(await openToken(KEY, null)).toBeNull();
  });

  it("says what is wrong when the key is missing or different", async () => {
    const sealed = await sealToken(KEY, "tok");
    await expect(openToken(undefined, sealed)).rejects.toThrow(/TOKEN_KEY is not set/);
    await expect(openToken("another-key", sealed)).rejects.toThrow(/could not be decrypted/);
    await expect(openToken(KEY, "enc1:broken")).rejects.toThrow(/could not be decrypted/);
  });
});

describe("secret cipher", () => {
  it("seals a secret for one purpose and opens it only for that purpose and key", async () => {
    const sealed = await sealSecret(KEY, "hunter2!", "channel-password");
    expect(isSealed(sealed)).toBe(true);
    expect(sealed).not.toContain("hunter2");
    expect(await openSecret(KEY, sealed, "channel-password")).toBe("hunter2!");
    await expect(openSecret(KEY, sealed, "social-token")).rejects.toThrow(/could not be decrypted/);
    await expect(openToken(KEY, sealed)).rejects.toThrow(/could not be decrypted/);
    await expect(openSecret("another-key", sealed, "channel-password")).rejects.toThrow(/could not be decrypted/);
  });

  it("refuses to seal or open without the key, and never passes plaintext through", async () => {
    await expect(sealSecret(undefined, "pw", "channel-password")).rejects.toThrow(/TOKEN_KEY/);
    await expect(sealSecret("", "pw", "channel-password")).rejects.toThrow(/TOKEN_KEY/);
    const sealed = await sealSecret(KEY, "pw", "channel-password");
    await expect(openSecret(undefined, sealed, "channel-password")).rejects.toThrow(/TOKEN_KEY/);
    await expect(openSecret(KEY, "plain-password", "channel-password")).rejects.toThrow(/could not be decrypted/);
  });
});
