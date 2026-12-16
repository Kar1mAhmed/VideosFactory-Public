// The sound library: sound effects (/sounds) and music (/sounds/music). The server searches, sorts and
// pages the list; search, group, order, page and the open sound are in the URL. A link to a sound
// (?sound=<id>) opens it even when it is not on the loaded page: it is then read on its own.
import { useState } from "react";
import { useParams } from "react-router-dom";
import type { SoundKind, SoundView } from "../../../../../shared/contracts/sounds";
import { fileSize, totalLength } from "../../../lib/format";
import { errorMessage } from "../../../lib/http";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, PageHead, Pagination, QueryState, SkeletonRows, Tabs, useToast } from "../../../ui";
import { getSound, soundKey } from "../api";
import { AddSoundsDialog } from "../components/AddSoundsDialog";
import { EditSoundDialog } from "../components/EditSoundDialog";
import { SoundsTable } from "../components/SoundsTable";
import { SoundsToolbar } from "../components/SoundsToolbar";
import { PAGE_SIZE, useSoundFilters, useSoundPage } from "../hooks";
import { KIND_WORDS } from "../labels";

export function SoundsPage() {
  const { kind: param } = useParams();
  const kind: SoundKind = param === "music" ? "music" : "sfx";
  const w = KIND_WORDS[kind];
  const { filters, openId, setOpenId, setQ, setCategory, setSort, setPage, clear } = useSoundFilters();
  const list = useSoundPage(kind, filters);
  const [adding, setAdding] = useState(false);
  const data = list.data;
  const groups = data?.categories ?? [];
  const groupNames = [...new Set([...groups.map(([g]) => g), ...w.suggested])];
  // The open sound is found on the loaded page; once open, it stays open (with its edits) when a
  // refetch moves it to another page.
  const onPage = openId ? data?.sounds.find((s) => s.id === openId) : undefined;
  const [held, setHeld] = useState<SoundView | null>(null);
  if (onPage && onPage !== held) setHeld(onPage);
  const kept = held && held.id === openId ? held : undefined;
  // A linked sound that is not on the page is read on its own, once the page has loaded without it.
  // When there is no such sound, a toast says so and the link is dropped from the URL.
  const toast = useToast();
  const linked = useQuery(openId && data && !onPage && !kept ? soundKey(openId) : null, () =>
    getSound(openId).catch((error: unknown) => {
      toast(errorMessage(error, "Could not open that sound."), { tone: "danger" });
      setOpenId("");
      throw error;
    }),
  );
  const linkedSound = linked.data?.sound;
  if (linkedSound && linkedSound !== held) setHeld(linkedSound);
  const open = onPage ?? kept ?? linkedSound;
  const first = (filters.page - 1) * PAGE_SIZE;

  return (
    <div className="page">
      <PageHead
        title="Sounds"
        lead="The sound effects and music every project draws from. Claude picks from this library first and adds anything new it makes back to it."
      >
        <Button onClick={() => setAdding(true)}>Add {kind === "music" ? "music" : "sounds"}</Button>
      </PageHead>
      <Tabs
        label="Kind of sound"
        value={kind}
        onChange={() => {}}
        hrefFor={(k) => (k === "music" ? "/sounds/music" : "/sounds")}
        items={(["sfx", "music"] as const).map((k) => ({ id: k, label: KIND_WORDS[k].tab, count: data?.counts[k] ?? null }))}
      />
      <QueryState
        query={list}
        skeleton={<SkeletonRows rows={8} thumb />}
        isEmpty={(d) => !d.counts[kind]}
        empty={
          <EmptyState title={`No ${w.many} yet`} action={<Button onClick={() => setAdding(true)}>Add the first one</Button>}>
            Upload the files you already use. Claude can then find them by name and description.
          </EmptyState>
        }
      >
        {(d) => (
          <>
            <SoundsToolbar kind={kind} filters={filters} groups={groups} onQuery={setQ} onCategory={setCategory} onSort={setSort} />
            <div className={list.refreshing ? "sounds-list is-refreshing" : "sounds-list"} aria-busy={list.refreshing || undefined}>
              {d.sounds.length ? (
                <SoundsTable kind={kind} sounds={d.sounds} onOpen={setOpenId} />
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
            </div>
            <Pagination
              page={filters.page}
              pages={Math.ceil(d.total / PAGE_SIZE)}
              onChange={(p) => {
                setPage(p);
                window.scrollTo({ top: 0 });
              }}
              label={`Pages of ${w.many}`}
            />
            <p className="small muted">
              {d.total ? `${first + 1}–${first + d.sounds.length} of ${d.total} matching` : "None matching"}, {d.counts[kind]}{" "}
              {d.counts[kind] === 1 ? w.one : w.many} in all. {totalLength(d.ready.durationMs)} of audio, {fileSize(d.ready.size)} in storage.
            </p>
          </>
        )}
      </QueryState>
      {adding ? <AddSoundsDialog kind={kind} groups={groupNames} onClose={() => setAdding(false)} /> : null}
      {open ? <EditSoundDialog key={open.id} sound={open} groups={groupNames} onClose={() => setOpenId("")} /> : null}
    </div>
  );
}
