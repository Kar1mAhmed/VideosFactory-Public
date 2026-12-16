// What the Configuration and Claude pages send and receive: API keys for outside services,
// the instructions Claude reads, access tokens and the starter library install. Pure types and
// constants, shared by the Worker and the web.

/** The outside services a key can be added for, in the order the page lists them. */
export const KEY_PROVIDERS = ["elevenlabs", "gdrive", "modal"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

/** One service on the Configuration page. */
export interface KeyProviderView {
  id: KeyProvider;
  label: string;
  /** What the key is used for. */
  use: string;
  /** Used only by the server: Claude never reads these keys. */
  serverOnly: boolean;
  /** How to write the value, or "" when any one-line value will do. */
  format: string;
  /** A Worker secret is set and is used when no key is added. */
  hasServerSecret: boolean;
}

/** A key as people see it: never the value, only its last four characters. */
export interface KeyView {
  id: string;
  provider: KeyProvider;
  providerLabel: string;
  name: string;
  /** "…" and the last four characters of the value. */
  hint: string;
  isDefault: boolean;
  notes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  /** The projects that use this key (chosen, or by default). Empty on create and update. */
  projects: { id: string; name: string }[];
  /** Credits left and when they reset (ElevenLabs and Modal keys; null for other services). */
  credit: KeyCreditView | null;
}

/** Problems a Claude session or a person can report on a key (report_key_problem, Flag on the page). */
export const KEY_FLAGS = ["out_of_credits", "blocked", "refused", "other"] as const;
export type KeyFlag = (typeof KEY_FLAGS)[number];

/**
 * How a key stands, worst first: flagged (someone reported a problem), error (the last check
 * failed), out (too few credits for a voiceover), low, ok, unknown (never checked).
 */
export const CREDIT_LEVELS = ["flagged", "error", "out", "low", "ok", "unknown"] as const;
export type CreditLevel = (typeof CREDIT_LEVELS)[number];

/** What the numbers of a key's credit count: ElevenLabs credits, or US dollars of a Modal account's monthly credit. */
export const CREDIT_UNITS = ["credits", "usd"] as const;
export type CreditUnit = (typeof CREDIT_UNITS)[number];

/** A key's credit, from its latest check, and any reported problem. */
export interface KeyCreditView {
  level: CreditLevel;
  unit: CreditUnit;
  /** Modal: the size of the monthly credit is the deploy-time setting ($30, Starter plan), not read from Modal. */
  assumed: boolean;
  /** One line a person reads: "114 of 40,000 left". */
  summary: string;
  /** Plan name as the service says it: free, starter, creator… "" when unknown. */
  plan: string;
  used: number | null;
  quota: number | null;
  left: number | null;
  /** When the used count goes back to 0. */
  resetsAt: string | null;
  /** Next payment (paid plans). */
  renewsAt: string | null;
  /** At this period's pace, the day the credits run out, when that comes before the reset. */
  runsOutAt: string | null;
  checkedAt: string | null;
  /** The last check is older than 12 hours. */
  stale: boolean;
  /** Why the last check failed, or "". */
  error: string;
  flag: { problem: KeyFlag; note: string; byName: string; at: string } | null;
}

/** POST /api/keys/:id/flag */
export interface KeyFlagInput {
  problem: KeyFlag;
  note?: string;
}

/** POST /api/keys/refresh: every ElevenLabs and Modal key checked again. */
export interface KeysRefreshedView {
  checked: number;
  failed: number;
}

/** GET /api/keys */
export interface KeysView {
  providers: KeyProviderView[];
  keys: KeyView[];
}

/** POST /api/keys, PATCH /api/keys/:id */
export interface KeySavedView {
  key: KeyView;
}

/** POST /api/keys/:id/test: a cheap call to the service with the key. */
export interface KeyTestView {
  ok: true;
  message: string;
}

/** POST /api/keys. The first key of a service becomes its default. */
export interface KeyInput {
  provider: KeyProvider;
  name: string;
  value: string;
  notes?: string;
  isDefault?: boolean;
}

/** PATCH /api/keys/:id. Fields left out keep their value; an empty value keeps the old one. */
export interface KeyUpdateInput {
  name?: string;
  value?: string;
  notes?: string;
  /** Only true does anything: it makes this key the default. */
  isDefault?: boolean;
}

/** A Claude access token as listed: never the token itself. */
export interface AccessTokenView {
  id: string;
  name: string;
  /** The first 9 characters of the token, to tell tokens apart. */
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  /** The person the token works for: what it makes shows their name. */
  owner_id: string | null;
  owner_name: string | null;
}

/** GET /api/claude */
export interface ClaudeConnectionView {
  mcpUrl: string;
  /** What sessions read first: the edited text, or the starter text until someone edits it. */
  instructions: string;
  defaultInstructions: string;
  /** Live tokens, newest first. */
  tokens: AccessTokenView[];
}

/** POST /api/claude/tokens: the only time the full token is returned. */
export interface CreatedTokenView {
  id: string;
  token: string;
}

/** PUT /api/claude/instructions */
export interface ClaudeInstructionsInput {
  instructions: string;
}

/** POST /api/claude/tokens */
/** PATCH /api/claude/tokens/:id: who the token works for (null for nobody). */
export interface AccessTokenOwnerInput {
  ownerId: string | null;
}

export interface AccessTokenInput {
  name: string;
}

/** POST /api/admin/seed: one starter style or skill installed per call. */
export interface SeedProgressView {
  done: boolean;
  /** The name of what this call installed, or null when nothing was left. */
  installed: string | null;
  remaining: number;
  total: number;
}
