// One skill: its name, what it covers, its text (versioned), on/off, history and removal.
import { useParams } from "react-router-dom";
import { useQuery } from "../../../lib/query";
import { PageHead, QueryState, SkeletonText } from "../../../ui";
import { getSkill, skillKey } from "../api";
import { SkillEditor } from "../components/SkillEditor";

const BACK = { to: "/skills", label: "Back to skills" };

export function SkillPage() {
  const { id = "" } = useParams();
  const skill = useQuery(skillKey(id), () => getSkill(id));
  return (
    <div className="page">
      <QueryState
        query={skill}
        skeleton={
          <>
            <PageHead title="Skill" back={BACK} />
            <SkeletonText lines={10} />
          </>
        }
      >
        {/* Keyed by the skill only: a new version must not remount the editor and wipe unsaved edits
            (the editor's draft decides; see useServerDraft). */}
        {(data) => <SkillEditor key={data.skill.id} skill={data.skill} back={BACK} />}
      </QueryState>
    </div>
  );
}
