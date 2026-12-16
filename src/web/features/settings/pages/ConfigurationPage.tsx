// Settings, Configuration: the named API keys for outside services. Each project picks one per
// service (its Voice tab for ElevenLabs) or uses the default. Values are never shown again after
// saving, only the last four characters. Claude sessions read them through the get_api_key MCP tool.
import { useState } from "react";
import type { KeyProvider } from "../../../../../shared/contracts/settings";
import { useQuery } from "../../../lib/query";
import { PageHead, QueryState, SkeletonRows } from "../../../ui";
import { useAuth } from "../../auth";
import { KEYS_KEY, listKeys } from "../api";
import { KeyForm, type KeyFormTarget } from "../components/KeyForm";
import { KeyProviderSection } from "../components/KeyProviderSection";
import { StorageCleanupSection } from "../components/StorageCleanupSection";

export function ConfigurationPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const keys = useQuery(KEYS_KEY, listKeys);
  const [editing, setEditing] = useState<KeyFormTarget | null>(null);
  const providerOf = (id: KeyProvider) => keys.data?.providers.find((p) => p.id === id);

  return (
    <div className="page">
      <PageHead
        title="Configuration"
        lead="API keys for the services the factory uses. Give each key a name; every project picks which key it uses, or takes the default."
      />
      <QueryState query={keys} skeleton={<SkeletonRows rows={5} />}>
        {(data) => (
          <div className="settings-sections">
            {data.providers.map((p) => (
              <KeyProviderSection
                key={p.id}
                provider={p}
                keys={data.keys.filter((k) => k.provider === p.id)}
                isAdmin={isAdmin}
                onAdd={() => setEditing({ mode: "add", provider: p.id })}
                onEdit={(key) => setEditing({ mode: "edit", key })}
              />
            ))}
            {isAdmin ? <StorageCleanupSection /> : null}
          </div>
        )}
      </QueryState>
      <p className="small muted prose">
        Keys are shown only by their last four characters after saving. Connected Claude sessions can read a key with the <code>get_api_key</code> tool to make
        voiceovers for a project; each read is logged in the activity feed.
      </p>
      {editing ? (
        <KeyForm target={editing} provider={providerOf(editing.mode === "add" ? editing.provider : editing.key.provider)} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}
