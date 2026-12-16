// The voiceovers, for the whole factory or for one project. A project on the team's voice models
// can start one here. Search, project, voice and the open voiceover are in the URL; play in the row.
import { useMemo, useState } from "react";
import { totalLength } from "../../../lib/format";
import { useShowMore } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, EmptyState, LinkButton, QueryState, SearchInput, Select, ShowMore, SkeletonRows, Toolbar } from "../../../ui";
import { GenerateVoiceoverDialog, usesLocalVoice } from "../../voice";
import { VOICEOVERS_KEY } from "../api";
import { filterVoiceovers, projectsOf, useVoiceoverFilters, useVoiceovers, voiceNameOf } from "../hooks";
import { VoiceoverDialog } from "./VoiceoverDialog";
import { VoiceoversTable } from "./VoiceoversTable";

const STEP = 100;

export interface VoiceoversListProps {
  projectId?: string;
  language?: string;
  settings?: { voiceProvider?: string };
}

export function VoiceoversList({ projectId, language, settings }: VoiceoversListProps) {
  const list = useVoiceovers(projectId);
  const { filters, openId, setOpenId, set, clear } = useVoiceoverFilters();
  const [generating, setGenerating] = useState(false);
  const { count, more } = useShowMore(STEP, JSON.stringify([projectId, filters]));
  const all = useMemo(() => list.data?.voiceovers ?? [], [list.data]);
  const voices = useMemo(() => [...new Set(all.map(voiceNameOf).filter(Boolean))].sort(), [all]);
  const { q, project, voice } = filters;
  const shown = useMemo(() => filterVoiceovers(all, { q, project, voice }), [all, q, project, voice]);
  const totalMs = all.reduce((n, v) => n + (v.durationMs ?? 0), 0);
  const canGenerate = Boolean(projectId && language && usesLocalVoice({ language, settings }));
  const open = openId ? all.find((v) => v.id === openId) : undefined;

  return (
    <>
      {canGenerate ? (
        <div className="row between media-generate">
          <span className="small muted">This project's voiceovers are made on the team's voice models (Modal). Switch to ElevenLabs on the Voice tab.</span>
          <Button size="sm" onClick={() => setGenerating(true)}>
            Generate voiceover
          </Button>
        </div>
      ) : null}
      <QueryState
        query={list}
        skeleton={<SkeletonRows rows={6} thumb />}
        isEmpty={(d) => !d.voiceovers.length}
        empty={
          <EmptyState
            title="No voiceovers yet"
            action={
              <LinkButton variant="ghost" to={projectId ? `/projects/${projectId}/scripts` : "/"}>
                {projectId ? "Go to the scripts" : "Open a project"}
              </LinkButton>
            }
          >
            When a Claude session records the voice for an approved script it registers the take here. Each project's voice is chosen on its Voice tab.
          </EmptyState>
        }
      >
        {() => (
          <>
            <Toolbar>
              <SearchInput label="Search voiceovers" placeholder="Search by title or words in the script" value={filters.q} onChange={(q) => set({ q })} />
              {!projectId ? (
                <Select size="sm" className="media-select" aria-label="Project" value={filters.project} onChange={(e) => set({ project: e.target.value })}>
                  <option value="">All projects</option>
                  {projectsOf(all).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              ) : null}
              <Select size="sm" className="media-select" aria-label="Voice" value={filters.voice} onChange={(e) => set({ voice: e.target.value })}>
                <option value="">All voices</option>
                {voices.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            </Toolbar>
            {shown.length ? (
              <>
                <VoiceoversTable voiceovers={shown.slice(0, count)} inProject={Boolean(projectId)} onOpen={setOpenId} />
                <ShowMore shown={Math.min(count, shown.length)} total={shown.length} step={STEP} onMore={more} />
              </>
            ) : (
              <EmptyState
                title="Nothing matches"
                compact
                action={
                  <Button variant="ghost" size="sm" onClick={clear}>
                    Clear search and filters
                  </Button>
                }
              />
            )}
            <p className="small muted">
              {shown.length === all.length ? `${all.length} voiceovers` : `${shown.length} of ${all.length} voiceovers match`}. {totalLength(totalMs)} of speech
              in total.
            </p>
          </>
        )}
      </QueryState>
      {generating && projectId && language ? (
        <GenerateVoiceoverDialog
          projectId={projectId}
          language={language}
          onClose={() => setGenerating(false)}
          onStarted={() => void invalidate(VOICEOVERS_KEY)}
        />
      ) : null}
      {open ? <VoiceoverDialog key={open.id} voiceover={open} onClose={() => setOpenId("")} /> : null}
    </>
  );
}
