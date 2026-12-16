// The ideas board: reels someone saw and wants the team to make something like later. The status
// tab, "Only mine" and the search live in the URL. Claude uses the same ideas through MCP.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { IDEA_STATUSES, type IdeaStatus } from "../../../../../shared/contracts/ideas";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, PageHead, QueryState, SkeletonGrid } from "../../../ui";
import { useAuth } from "../../auth";
import { IDEAS_KEY, listIdeas } from "../api";
import { AddIdeaModal } from "../components/AddIdeaModal";
import { IdeasBoard } from "../components/IdeasBoard";

const isStatus = (v: string): v is IdeaStatus => (IDEA_STATUSES as readonly string[]).includes(v);

export function IdeasPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const ideas = useQuery(IDEAS_KEY, listIdeas);
  const [url, setUrl] = useUrlFields({ status: "open", mine: "", q: "" });
  const [adding, setAdding] = useState(false);

  return (
    <div className="page">
      <PageHead
        title="Ideas"
        lead="Reels worth making something like later. Add the link and a few screenshots; take one when you start on it so nobody does the same thing twice. Claude can read, add and take ideas too."
      >
        <Button onClick={() => setAdding(true)}>Add idea</Button>
      </PageHead>
      <QueryState
        query={ideas}
        skeleton={<SkeletonGrid count={8} minWidth={200} />}
        isEmpty={(d) => !d.ideas.length}
        empty={
          <EmptyState
            title="No ideas yet"
            action={
              <Button variant="ghost" onClick={() => setAdding(true)}>
                Add the first idea
              </Button>
            }
          >
            <p className="muted">Saw a reel worth copying? Paste its link, add a screenshot or two and say what is good about it.</p>
          </EmptyState>
        }
      >
        {(data) => (
          <IdeasBoard
            ideas={data.ideas}
            userId={user.id}
            status={isStatus(url.status) ? url.status : "open"}
            onStatus={(status) => setUrl({ status })}
            mine={url.mine === "1"}
            onMine={(on) => setUrl({ mine: on ? "1" : "" })}
            query={url.q}
            onQuery={(q) => setUrl({ q })}
            onClear={() => setUrl({ q: "", mine: "" })}
          />
        )}
      </QueryState>
      {adding ? (
        <AddIdeaModal
          onClose={() => setAdding(false)}
          onAdded={(number) => {
            setAdding(false);
            nav(`/ideas/${number}`);
          }}
        />
      ) : null}
    </div>
  );
}
