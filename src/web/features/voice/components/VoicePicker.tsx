// Find an ElevenLabs voice: our account's voices or the public library, by words, language and
// gender, with a sample to play in each row. The first page of each search is cached.
import { useEffect, useState } from "react";
import type { VoiceSource, VoiceView } from "../../../../../shared/contracts/voice";
import { useAction } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, List, ListRow, Modal, PlayButton, QueryState, SearchInput, Select, SkeletonRows, stopPlayback, Tabs, Toolbar } from "../../../ui";
import { searchVoices, voicesKey, type VoiceSearch } from "../api";
import { voiceFacts } from "../labels";

export interface VoicePickerProps {
  keyId: string;
  language: string;
  onPick: (v: VoiceView) => void;
  onClose: () => void;
}

export function VoicePicker({ keyId, language, onPick, onClose }: VoicePickerProps) {
  const [form, setQ] = useState<VoiceSearch>({ source: "account", search: "", language, gender: "", keyId });
  // The box keeps what was typed (spaces too); the search uses it trimmed.
  const q = { ...form, search: form.search.trim() };
  const key = voicesKey(q);
  const first = useQuery(key, () => searchVoices(q), { keepPreviousData: true, staleTime: 60_000 });
  // A sample still playing stops when the picker closes.
  useEffect(() => stopPlayback, []);
  // Pages after the first, for the current search only.
  const [more, setMore] = useState<{ key: string; voices: VoiceView[]; next: string | null }>({ key: "", voices: [], next: null });
  const extra = more.key === key ? more : null;
  const next = extra ? extra.next : first.data?.hasMore ? first.data.nextPage : null;
  const loadMore = useAction(async () => {
    if (!next) return;
    const r = await searchVoices({ ...q, page: next });
    setMore({ key, voices: [...(extra?.voices ?? []), ...r.voices], next: r.hasMore ? r.nextPage : null });
  });
  const set = (patch: Partial<VoiceSearch>) => setQ((cur) => ({ ...cur, ...patch }));

  return (
    <Modal title="Choose a voice" size="lg" onClose={onClose}>
      <Tabs<VoiceSource>
        label="Where to look"
        size="sm"
        value={q.source}
        onChange={(source) => set({ source })}
        items={[
          { id: "account", label: "Our voices" },
          { id: "library", label: "ElevenLabs library" },
        ]}
      />
      <Toolbar>
        <SearchInput label="Search voices" placeholder="Search by name or description" delay={400} value={form.search} onChange={(search) => set({ search })} />
        <Select size="sm" className="voice-select" aria-label="Language" value={q.language} onChange={(e) => set({ language: e.target.value })}>
          <option value="">Any language</option>
          <option value="ar">Arabic</option>
          <option value="en">English</option>
        </Select>
        <Select size="sm" className="voice-select" aria-label="Gender" value={q.gender} onChange={(e) => set({ gender: e.target.value })}>
          <option value="">Any gender</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </Select>
      </Toolbar>
      {q.source === "library" ? (
        <p className="small muted">A voice from the ElevenLabs library may need adding to our ElevenLabs account (My Voices) before it can generate speech.</p>
      ) : null}
      <QueryState
        query={first}
        skeleton={<SkeletonRows rows={5} thumb />}
        isEmpty={(d) => !d.voices.length}
        empty={
          <EmptyState compact title="No voice matches">
            Try fewer words, another language, or the other list.
          </EmptyState>
        }
      >
        {(d) => (
          <>
            <List className={`voice-list${first.refreshing ? " is-refreshing" : ""}`} label="Voices">
              {[...d.voices, ...(extra?.voices ?? [])].map((v) => (
                <ListRow
                  key={`${v.source}-${v.id}`}
                  start={
                    v.previewUrl ? <PlayButton src={v.previewUrl} label={`a sample of ${v.name}`} /> : <span className="voice-no-sample" aria-hidden="true" />
                  }
                  title={v.name}
                  sub={
                    <>
                      {voiceFacts(v).join(", ") || "No details"}
                      {v.description ? <span className="t-sub two">{v.description}</span> : null}
                    </>
                  }
                  end={
                    <Button variant="ghost" size="sm" onClick={() => onPick(v)}>
                      Use this voice
                    </Button>
                  }
                />
              ))}
            </List>
            {next ? (
              <Button variant="ghost" size="sm" className="self-start" pending={loadMore.pending} onClick={() => void loadMore.run()}>
                Show more voices
              </Button>
            ) : null}
          </>
        )}
      </QueryState>
    </Modal>
  );
}
