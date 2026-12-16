// One idea: its pictures, status and actions, what is good about it, and the thread of notes.
import { useParams } from "react-router-dom";
import { useQuery } from "../../../lib/query";
import { PageHead, QueryState, Skeleton, SkeletonText } from "../../../ui";
import { getIdea, ideaKey } from "../api";
import { IdeaDetails } from "../components/IdeaDetails";

const BACK = { to: "/ideas", label: "All ideas" };

export function IdeaPage() {
  const { number = "" } = useParams();
  const idea = useQuery(ideaKey(number), () => getIdea(number));
  return (
    <div className="page">
      <QueryState
        query={idea}
        skeleton={
          <>
            <PageHead title={`Idea #${number}`} back={BACK} />
            <div className="idea-layout">
              <Skeleton height={360} radius="var(--r-lg)" />
              <SkeletonText lines={6} />
            </div>
          </>
        }
      >
        {(detail) => <IdeaDetails detail={detail} back={BACK} />}
      </QueryState>
    </div>
  );
}
