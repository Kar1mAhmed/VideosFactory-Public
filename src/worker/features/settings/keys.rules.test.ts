// Pure logic of API keys: the shape a key must have, a project's chosen key, and which
// services Claude may read.
import { describe, expect, it } from "vitest";
import { chosenKeyId, claudeProviderOf, cleanValue, isProvider, withArticle } from "./keys.rules";

describe("keys", () => {
  it("checks the shape of Drive and Modal keys", () => {
    expect(cleanValue("id.apps.googleusercontent.com|secret|1//refresh", "gdrive")).toContain("|");
    expect(() => cleanValue("only|two", "gdrive")).toThrow();
    expect(cleanValue("https://ws--vf-tts-web.us-east.modal.run#wk-abc.ws-def", "modal")).toContain("#");
    expect(cleanValue("https://ws--vf-tts-web.modal.run#wk-abc.ws-def", "modal")).toContain("#");
    expect(() => cleanValue("https://evil.example.com#wk-abc.ws-def", "modal")).toThrow();
    expect(() => cleanValue("https://ws--vf-tts-web.modal.run#nodot", "modal")).toThrow();
  });

  it("refuses a value that is short, long or has spaces, naming the format", () => {
    expect(() => cleanValue("short", "elevenlabs")).toThrow("Paste the whole key: one line, no spaces.");
    expect(() => cleanValue("has a space inside", "elevenlabs")).toThrow("Paste the whole key: one line, no spaces.");
    expect(() => cleanValue("x".repeat(1201), "elevenlabs")).toThrow();
    expect(() => cleanValue(42, "gdrive")).toThrow("Format: client_id|client_secret|refresh_token");
    expect(cleanValue("  sk_test_0123456789  ", "elevenlabs")).toBe("sk_test_0123456789");
  });

  it("reads a project's chosen key from its settings JSON", () => {
    expect(chosenKeyId('{"voiceKeyId":"key_abc"}')).toBe("key_abc");
    expect(chosenKeyId("{}")).toBe("");
    expect(chosenKeyId(undefined)).toBe("");
    expect(chosenKeyId("not json")).toBe("");
    expect(chosenKeyId("null")).toBe("");
  });

  it("gives Claude only the services it may read, else ElevenLabs", () => {
    expect(isProvider("modal")).toBe(true);
    expect(isProvider("openai")).toBe(false);
    expect(isProvider("toString")).toBe(false);
    expect(isProvider("constructor")).toBe(false);
    expect(claudeProviderOf("elevenlabs")).toBe("elevenlabs");
    expect(claudeProviderOf("gdrive")).toBe("elevenlabs");
    expect(claudeProviderOf("modal")).toBe("elevenlabs");
    expect(claudeProviderOf(undefined)).toBe("elevenlabs");
  });
});

describe("withArticle", () => {
  it("takes the article from the first letter of the name", () => {
    expect(withArticle("ElevenLabs")).toBe("an ElevenLabs");
    expect(withArticle("Google Drive")).toBe("a Google Drive");
    expect(withArticle("Modal (voice models)")).toBe("a Modal (voice models)");
  });
});
