// One skill in the list: its name (a link to its page), what it covers, and the on/off switch.
import { Link } from "react-router-dom";
import type { SkillListItem } from "../../../../../shared/contracts/skills";
import { when, wholeNumber } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { ListRow, Switch } from "../../../ui";
import { getSkill, skillKey } from "../api";
import { useSkillSwitch } from "../hooks";

export interface SkillRowProps {
  skill: SkillListItem;
}

export function SkillRow({ skill: s }: SkillRowProps) {
  const toggle = useSkillSwitch(s);
  const prefetch = () => prefetchQuery(skillKey(s.id), () => getSkill(s.id));
  return (
    <ListRow
      className={`skill-row${s.isEnabled ? "" : " skill-row-off"}`}
      title={
        <Link to={`/skills/${s.id}`} className="row-link skill-row-link" onMouseEnter={prefetch} onFocus={prefetch}>
          {s.name}
        </Link>
      }
      sub={
        <>
          <span className="skill-row-desc">{s.description}</span>
          <span className="skill-row-meta">
            {wholeNumber(s.words)} words, version {s.version}, updated {when(s.updatedAt)}
          </span>
        </>
      }
      end={
        <Switch
          className="skill-row-switch"
          label={s.isEnabled ? "On" : "Off"}
          aria-label={`Use ${s.name}`}
          title={s.isEnabled ? "Claude reads this skill" : "Claude skips this skill"}
          checked={s.isEnabled}
          onChange={(on) => void toggle.run(on)}
        />
      }
    />
  );
}
