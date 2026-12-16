// Settings, Skills: the working knowledge every project follows, each switched on or off in the list.
import { useState } from "react";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, LinkButton, List, PageHead, QueryState, SkeletonRows } from "../../../ui";
import { SKILLS_KEY, listSkills } from "../api";
import { NewSkillModal } from "../components/NewSkillModal";
import { SkillRow } from "../components/SkillRow";

export function SkillsPage() {
  const skills = useQuery(SKILLS_KEY, listSkills);
  const [adding, setAdding] = useState(false);
  return (
    <div className="page">
      <PageHead
        title="Skills"
        lead="Working knowledge that applies to every project and every style: how to pace motion, direct a voiceover, mix sound. Claude reads the ones that are switched on before each video."
      >
        <Button onClick={() => setAdding(true)}>New skill</Button>
      </PageHead>
      <QueryState
        query={skills}
        skeleton={<SkeletonRows rows={8} />}
        isEmpty={(d) => !d.skills.length}
        empty={
          <EmptyState
            title="No skills yet"
            action={
              <LinkButton to="/styles" variant="ghost" size="sm">
                Go to Styles
              </LinkButton>
            }
          >
            <p className="muted">Add one here, or install the starter library from the Styles page.</p>
          </EmptyState>
        }
      >
        {(data) => (
          <List label="Skills">
            {data.skills.map((s) => (
              <SkillRow key={s.id} skill={s} />
            ))}
          </List>
        )}
      </QueryState>
      {adding ? <NewSkillModal onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
