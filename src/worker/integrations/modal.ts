// Modal, where the team's voice, image and video models run. Each Modal account is a key on
// the Configuration page (service "modal"), written as https://<workspace>--<app>.<region>.modal.run#<token id>.<token secret>.
// Jobs go to a random account, so accounts are tried in shuffled order.
import { fail } from "../platform/errors";

const SUBMIT_TIMEOUT_MS = 15_000;
const CREDIT_TIMEOUT_MS = 10_000;
/** The usage check may wake a sleeping container, which takes longer than a job submit. */
const USAGE_TIMEOUT_MS = 40_000;
/** No job goes to an account with less than this much of its monthly Modal credit left (the only usage limit). */
export const MIN_CREDIT_USD = 1;

export interface ModalAccount {
  name: string;
  url: string;
  keyId: string;
  secret: string;
}

/** A Modal key is written as https://<workspace>--vf-tts-web.<region>.modal.run#<token id>.<token secret>. */
export function parseModalKey(name: string, value: string): ModalAccount {
  const [url, token = ""] = value.split("#");
  const dot = token.indexOf(".");
  if (!url.startsWith("https://") || dot < 1) throw fail(400, `The Modal key "${name}" is not written as https://…modal.run#<token id>.<token secret>.`);
  return { name, url: url.replace(/\/+$/, ""), keyId: token.slice(0, dot), secret: token.slice(dot + 1) };
}

const modalFetch = (a: ModalAccount, path: string, init: RequestInit = {}, timeoutMs = SUBMIT_TIMEOUT_MS) =>
  fetch(`${a.url}${path}`, {
    ...init,
    headers: { "content-type": "application/json", "Modal-Key": a.keyId, "Modal-Secret": a.secret, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });

/** The Configuration page's Test button for a Modal key. */
export async function testModal(value: string): Promise<string> {
  const a = parseModalKey("this key", value);
  const res = await modalFetch(a, "/health", {}, 30_000).catch((e) => {
    throw fail(502, `Could not reach ${a.url}: ${e instanceof Error ? e.message : e}`);
  });
  if (res.status === 401 || res.status === 403) throw fail(502, "Modal refused the token. Create a new proxy token and paste the key again.");
  if (!res.ok) throw fail(502, `Modal answered ${res.status}. Is the vf-tts app deployed on this account?`);
  const body = (await res.json().catch(() => ({}))) as { voices?: string[] };
  return `The voice service answers. Voices: ${(body.voices ?? []).join(", ") || "none listed"}.`;
}

/**
 * The credit an account has left this month, from its app's GET /credit, or null when it cannot say
 * (an app deployed before /credit existed, or the billing report failed). submitJob skips an account that cannot say.
 */
export async function creditLeft(account: ModalAccount): Promise<number | null> {
  try {
    const res = await modalFetch(account, "/credit", {}, CREDIT_TIMEOUT_MS);
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { left_usd?: unknown };
    return typeof body.left_usd === "number" && Number.isFinite(body.left_usd) ? body.left_usd : null;
  } catch {
    return null;
  }
}

/**
 * Hand a job to the first account that takes it, trying the accounts in random order and skipping any that does
 * not report its credit or has less than MIN_CREDIT_USD left. Returns the account and Modal's call id, or the reason
 * each account was skipped or refused (none took it), which the caller turns into an error.
 */
export async function submitJob(
  accounts: ModalAccount[],
  payload: unknown,
  credit: (a: ModalAccount) => Promise<number | null> = creditLeft,
): Promise<{ account: ModalAccount; callId: string } | { errors: string[] }> {
  const errors: string[] = [];
  for (const account of shuffled(accounts)) {
    const left = await credit(account);
    if (left === null) {
      errors.push(`${account.name}: did not report its Modal credit (an old app, or its billing report failed), so it was skipped`);
      continue;
    }
    if (left < MIN_CREDIT_USD) {
      errors.push(`${account.name}: only $${left.toFixed(2)} of this month's Modal credit is left (a job needs at least $${MIN_CREDIT_USD})`);
      continue;
    }
    try {
      const res = await modalFetch(account, "/jobs", { method: "POST", body: JSON.stringify(payload) });
      const body = (await res.json().catch(() => ({}))) as { call_id?: string; detail?: string };
      if (!res.ok || !body.call_id) throw new Error(`answered ${res.status}${body.detail ? `: ${body.detail}` : ""}`);
      return { account, callId: body.call_id };
    } catch (e) {
      errors.push(`${account.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { errors };
}

/** What an account says about a job it was given: its HTTP status, and the job's status and error when it knows it. */
export async function jobStatus(account: ModalAccount, callId: string): Promise<{ httpStatus: number; status?: string; error?: string }> {
  const res = await modalFetch(account, `/jobs/${encodeURIComponent(callId)}`);
  const body = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
  return { httpStatus: res.status, status: body.status, error: body.error };
}

function shuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** What an account's app says about this month's credit (GET /credit), in dollars. See services/tts/app.py credit_left. */
export interface ModalUsage {
  creditUsd: number;
  spentUsd: number;
  leftUsd: number;
  /** "YYYY-MM" of the billing month. */
  month: string;
  /** "observed": the credit was used up and Modal's summary shows its size; "assumed": the deploy-time VF_MONTHLY_CREDIT_USD. */
  source: "observed" | "assumed";
}

const dollars = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Reads the app's /credit answer; null when it lacks the numbers (an old app, or an error body). */
export function parseModalUsage(body: unknown): ModalUsage | null {
  const b = (body ?? {}) as Record<string, unknown>;
  const creditUsd = dollars(b.credit_usd);
  const spentUsd = dollars(b.spent_usd);
  const leftUsd = dollars(b.left_usd);
  if (creditUsd === null || spentUsd === null || leftUsd === null) return null;
  return { creditUsd, spentUsd, leftUsd, month: typeof b.month === "string" ? b.month : "", source: b.credit_source === "observed" ? "observed" : "assumed" };
}

/**
 * This month's usage of one Modal account, asked from its app, or why it could not be read. The container may start cold
 * (the app scales to zero), so the wait is long. The error is written for the Configuration page.
 */
export async function modalUsage(account: ModalAccount): Promise<ModalUsage | { error: string }> {
  try {
    const res = await modalFetch(account, "/credit", {}, USAGE_TIMEOUT_MS);
    if (res.status === 401 || res.status === 403) return { error: "Modal refused the token. Create a new proxy token and replace the key." };
    // Modal answers 404 "workspace … is disabled" for every web app of a workspace it has switched off (credit used up, billing problem).
    if (
      res.status === 404 &&
      /workspace .* is disabled/i.test(
        await res
          .clone()
          .text()
          .catch(() => ""),
      )
    )
      return {
        error:
          "Modal has disabled this workspace (its credit is used up, or billing needs attention). It takes no jobs until it is enabled again on modal.com.",
      };
    if (res.status === 404) return { error: "The voice app on this account has no /credit yet. Redeploy services/tts with deploy.py." };
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = (body as { detail?: unknown } | null)?.detail;
      return { error: `Modal answered ${res.status}${typeof detail === "string" ? `: ${detail}` : ""}`.slice(0, 300) };
    }
    return parseModalUsage(body) ?? { error: "The app answered, but without usage numbers. Redeploy services/tts with deploy.py." };
  } catch (e) {
    return { error: `Could not reach ${account.url}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300) };
  }
}
