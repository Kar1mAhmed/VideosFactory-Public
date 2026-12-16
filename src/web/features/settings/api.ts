// The settings feature's calls: API keys (Configuration), the Claude connection (instructions and
// access tokens) and installing the starter library.
import type { OkView } from "../../../../shared/contracts/auth";
import type {
  ClaudeConnectionView,
  CreatedTokenView,
  KeyFlagInput,
  KeyInput,
  KeySavedView,
  KeysRefreshedView,
  KeysView,
  KeyTestView,
  KeyUpdateInput,
  SeedProgressView,
} from "../../../../shared/contracts/settings";
import type { StorageCleanupInput, StorageCleanupView } from "../../../../shared/contracts/storage-cleanup";
import { request } from "../../lib/http";

export const KEYS_KEY = "/keys";
export const CLAUDE_KEY = "/claude";

export const listKeys = () => request<KeysView>("GET", KEYS_KEY);
export const addKey = (input: KeyInput) => request<KeySavedView>("POST", KEYS_KEY, input);
export const updateKey = (id: string, input: KeyUpdateInput) => request<KeySavedView>("PATCH", `/keys/${id}`, input);
export const removeKey = (id: string) => request<OkView>("DELETE", `/keys/${id}`);
export const testKey = (id: string) => request<KeyTestView>("POST", `/keys/${id}/test`);

export const getClaudeConnection = () => request<ClaudeConnectionView>("GET", CLAUDE_KEY);
export const saveClaudeInstructions = (instructions: string) => request<OkView>("PUT", "/claude/instructions", { instructions });
export const createAccessToken = (name: string) => request<CreatedTokenView>("POST", "/claude/tokens", { name });
export const setAccessTokenOwner = (id: string, ownerId: string | null) => request<OkView>("PATCH", `/claude/tokens/${id}`, { ownerId });
export const revokeAccessToken = (id: string) => request<OkView>("DELETE", `/claude/tokens/${id}`);

/** Installs the next starter style or skill; call until `done`. */
export const installNextStarter = () => request<SeedProgressView>("POST", "/admin/seed");

/** Asks ElevenLabs again for one key's credits, or for every key's. */
export const refreshKeyCredit = (id: string) => request<KeySavedView>("POST", `/keys/${id}/refresh`);
export const refreshAllCredits = () => request<KeysRefreshedView>("POST", "/keys/refresh");
/** Reports a problem with a key, or clears it. */
export const flagKey = (id: string, input: KeyFlagInput) => request<KeySavedView>("POST", `/keys/${id}/flag`, input);
export const clearKeyFlag = (id: string) => request<KeySavedView>("DELETE", `/keys/${id}/flag`);

/** Storage cleanup (admins): the mode and wait, the last run, and a dry run on request that deletes nothing. */
export const STORAGE_CLEANUP_KEY = "/storage-cleanup";
export const getStorageCleanup = () => request<StorageCleanupView>("GET", STORAGE_CLEANUP_KEY);
export const saveStorageCleanup = (input: StorageCleanupInput) => request<StorageCleanupView>("PUT", STORAGE_CLEANUP_KEY, input);
export const runStorageCleanupDryRun = () => request<StorageCleanupView>("POST", "/storage-cleanup/dry-run");
