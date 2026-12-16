// One API key: its name and last four characters, who uses it, its credit (ElevenLabs, Modal), Refresh and
// Flag for everyone, and for admins Test, Make default and More (rename or replace, remove). Make
// default and Remove show at once and roll back on failure.
import { useState } from "react";
import type { KeyProviderView, KeysView, KeyView } from "../../../../../shared/contracts/settings";
import { plural, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate, optimisticUpdate } from "../../../lib/query";
import { Button, Chip, ListRow, Menu, useConfirm } from "../../../ui";
import { KEYS_KEY, clearKeyFlag, refreshKeyCredit, removeKey, testKey, updateKey } from "../api";
import { KeyCredit } from "./KeyCredit";
import { KeyFlagForm } from "./KeyFlagForm";
import { KeyUsage } from "./KeyUsage";

export interface KeyRowProps {
  apiKey: KeyView;
  provider: KeyProviderView;
  isAdmin: boolean;
  onEdit: () => void;
}

/** An optimistic change to the cached key list (the row only renders once the list is there). */
const patchKeys =
  (change: (keys: KeyView[]) => KeyView[]) =>
  (old: KeysView | undefined): KeysView => ({ providers: old?.providers ?? [], keys: change(old?.keys ?? []) });

export function KeyRow({ apiKey: k, provider: p, isAdmin, onEdit }: KeyRowProps) {
  const confirm = useConfirm();
  const canBeDefault = p.id !== "modal";
  const [flagging, setFlagging] = useState(false);
  const test = useAction(() => testKey(k.id), { success: (r) => r.message });
  const refresh = useAction(() => refreshKeyCredit(k.id), { success: (r) => r.key.credit?.summary ?? "Checked", onSuccess: () => void invalidate(KEYS_KEY) });
  const clearFlag = useAction(() => clearKeyFlag(k.id), { success: "Flag cleared", onSuccess: () => void invalidate(KEYS_KEY) });
  const makeDefault = useAction(
    () => {
      // The undo gives the default back to the key that had it, if nothing changed it since.
      const wasDefault = (keys: KeyView[]) => keys.find((x) => x.provider === k.provider && x.isDefault)?.id;
      let before: string | undefined;
      return optimisticUpdate<KeysView, unknown>(
        KEYS_KEY,
        patchKeys((keys) => {
          before = wasDefault(keys);
          return keys.map((x) => (x.provider === k.provider ? { ...x, isDefault: x.id === k.id } : x));
        }),
        () => updateKey(k.id, { isDefault: true }),
        patchKeys((keys) => (wasDefault(keys) === k.id ? keys.map((x) => (x.provider === k.provider ? { ...x, isDefault: x.id === before } : x)) : keys)),
      );
    },
    { success: `${k.name} is now the default`, onSuccess: () => void invalidate(KEYS_KEY) },
  );
  const remove = useAction(
    () =>
      optimisticUpdate<KeysView, unknown>(
        KEYS_KEY,
        patchKeys((keys) => keys.filter((x) => x.id !== k.id)),
        () => removeKey(k.id),
        // Put this key back (the refetch after a failure restores the order); other keys' changes stay.
        patchKeys((keys) => (keys.some((x) => x.id === k.id) ? keys : [...keys, k])),
      ),
    { success: "Key removed", onSuccess: () => void invalidate(KEYS_KEY) },
  );
  const askRemove = async () => {
    const note = k.projects.length ? ` ${plural(k.projects.length, "project")} using it will switch to the default key.` : "";
    if (await confirm("Remove key", `"${k.name}" stops working in the dashboard and for Claude.${note}`, true)) void remove.run();
  };

  const menu = [
    ...(k.credit && k.provider === "elevenlabs"
      ? [k.credit.flag ? { label: "Clear flag", onSelect: () => void clearFlag.run() } : { label: "Flag a problem", onSelect: () => setFlagging(true) }]
      : []),
    ...(isAdmin
      ? [
          { label: "Rename or replace", onSelect: onEdit },
          { label: "Remove", tone: "danger" as const, onSelect: () => void askRemove() },
        ]
      : []),
  ];

  return (
    <>
      <ListRow
        className="key-row"
        title={
          <span className="key-row-title">
            {k.name}
            <Chip tone="soft" className="mono">
              {k.hint}
            </Chip>
            {k.isDefault && canBeDefault ? <Chip tone="ink">Default</Chip> : null}
          </span>
        }
        sub={
          <>
            <KeyUsage apiKey={k} provider={p} />. Added by {k.createdByName}, {when(k.createdAt)}.{k.notes ? ` ${k.notes}` : ""}
            {k.credit ? <KeyCredit credit={k.credit} /> : null}
          </>
        }
        end={
          <span className="row nowrap key-row-actions">
            {k.credit ? (
              <Button variant="ghost" size="sm" pending={refresh.pending} pendingLabel="Checking…" onClick={() => void refresh.run()}>
                Refresh
              </Button>
            ) : null}
            {isAdmin ? (
              <Button variant="ghost" size="sm" pending={test.pending} pendingLabel="Testing…" onClick={() => void test.run()}>
                Test
              </Button>
            ) : null}
            {isAdmin && !k.isDefault && canBeDefault ? (
              <Button variant="ghost" size="sm" onClick={() => void makeDefault.run()}>
                Make default
              </Button>
            ) : null}
            {menu.length ? <Menu label="More" ariaLabel={`More actions for ${k.name}`} items={menu} /> : null}
          </span>
        }
      />
      {flagging ? <KeyFlagForm apiKey={k} onClose={() => setFlagging(false)} /> : null}
    </>
  );
}
