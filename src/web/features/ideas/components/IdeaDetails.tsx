// The idea's page body: head with the reel link and Edit, pictures on the left; status, description
// and thread on the right; Delete (admins) at the end.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { IdeaDetail } from "../../../../../shared/contracts/ideas";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, Chip, Markdown, PageHead, buttonClass, useConfirm } from "../../../ui";
import { useAuth } from "../../auth";
import { IDEAS_KEY, deleteIdea } from "../api";
import { PLATFORM_NAMES } from "../labels";
import { EditIdeaModal } from "./EditIdeaModal";
import { IdeaGallery } from "./IdeaGallery";
import { IdeaStatusCard } from "./IdeaStatusCard";
import { IdeaThread } from "./IdeaThread";

export interface IdeaDetailsProps {
  detail: IdeaDetail;
  back: { to: string; label: string };
}

export function IdeaDetails({ detail, back }: IdeaDetailsProps) {
  const nav = useNavigate();
  const confirm = useConfirm();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const i = detail.idea;
  const remove = useAction(() => deleteIdea(i.number), {
    success: "Idea deleted",
    onSuccess: () => {
      void invalidate(IDEAS_KEY);
      nav("/ideas");
    },
  });
  const askRemove = async () => {
    if (await confirm("Delete idea", `Idea #${i.number} and its thread disappear from the board. To keep a record, drop it instead.`, true)) void remove.run();
  };
  const platform = PLATFORM_NAMES[i.platform];

  return (
    <>
      <PageHead
        back={back}
        title={
          <>
            <span className="muted">#{i.number}</span> {i.title}
          </>
        }
        documentTitle={`#${i.number} ${i.title}`}
        lead={`Added ${when(i.createdAt)}${i.createdByName ? ` by ${i.createdByName}` : ""}.`}
      >
        {i.url ? (
          <a className={buttonClass({ variant: "ghost" })} href={i.url} target="_blank" rel="noopener noreferrer">
            Open the reel{platform ? ` on ${platform}` : ""} ↗
          </a>
        ) : null}
        <Button variant="ghost" onClick={() => setEditing(true)}>
          Edit
        </Button>
      </PageHead>

      <div className="idea-layout">
        <IdeaGallery detail={detail} />
        <div className="stack idea-side">
          <IdeaStatusCard idea={i} />
          <section className="stack tight" aria-labelledby="idea-about">
            <h2 className="h3" id="idea-about">
              What is good about it
            </h2>
            {i.description ? <Markdown text={i.description} /> : <p className="muted">No description yet.</p>}
            {i.tags.length ? (
              <div className="row idea-tags">
                {i.tags.map((t) => (
                  <Chip key={t} tone="soft">
                    {t}
                  </Chip>
                ))}
              </div>
            ) : null}
          </section>
          <IdeaThread number={i.number} notes={detail.notes} />
        </div>
      </div>

      {user.role === "admin" ? (
        <div className="quiet-zone">
          <div>
            <strong>Delete this idea</strong>
            <p className="small muted">It and its thread leave the board. To keep a record, drop it instead.</p>
          </div>
          <Button variant="danger" size="sm" pending={remove.pending} onClick={() => void askRemove()}>
            Delete idea
          </Button>
        </div>
      ) : null}

      {editing ? <EditIdeaModal idea={i} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
