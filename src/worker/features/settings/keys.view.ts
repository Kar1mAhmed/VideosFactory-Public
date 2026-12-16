// What the Configuration page receives about keys: never a key's value, only its last four
// characters, with its credit for ElevenLabs and Modal keys. The types are in shared/contracts/settings.ts.
import type { KeyProviderView, KeyView } from "../../../../shared/contracts/settings";
import { type CreditCheck, creditView, tracksCredit, unitOf } from "./credits.rules";
import type { KeyRow } from "./keys.repo";
import { PROVIDERS, type Provider } from "./keys.rules";

export const keyView = (r: KeyRow, projects: { id: string; name: string }[] = [], check: CreditCheck | null = null, at = new Date()): KeyView => ({
  id: r.id,
  provider: r.provider,
  providerLabel: PROVIDERS[r.provider]?.label ?? r.provider,
  name: r.name,
  hint: `…${r.value.slice(-4)}`,
  isDefault: Boolean(r.is_default),
  notes: r.notes,
  createdByName: r.created_by_name,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  projects,
  credit: tracksCredit(r) ? creditView(check, r, at, unitOf(r.provider)) : null,
});

export function providerView(id: Provider, hasServerSecret: boolean): KeyProviderView {
  const p: { label: string; use: string; serverOnly?: boolean; format?: string } = PROVIDERS[id];
  return { id, label: p.label, use: p.use, serverOnly: Boolean(p.serverOnly), format: p.format ?? "", hasServerSecret };
}
