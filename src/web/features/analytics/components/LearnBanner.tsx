// With one project chosen: a ready request for a Claude session to turn the numbers into lines for
// the project's "What works" section (written only after the person agrees).
import { PromptBox } from "../../../ui";

export interface LearnBannerProps {
  project: { id: string; name: string };
}

const learnPrompt = (p: LearnBannerProps["project"]) =>
  `Connect to the videos-factory MCP server. For the project ${p.name} (id \`${p.id}\`): call get_performance, then open the source of the two strongest and the two weakest videos with get_video_source. ` +
  `Tell me what the strongest videos share and the weakest lack: topic, the opening line, length, pacing, visuals. ` +
  `Then propose up to five short lines for the project instructions' "## What works" section, each backed by the numbers. Write them with edit_project_instructions only after I agree.`;

export function LearnBanner({ project }: LearnBannerProps) {
  return (
    <div className="an-learn">
      <p className="small">
        <strong>Learn from {project.name}'s numbers.</strong> Claude already sees the strongest and weakest videos in every production brief. To turn the
        patterns into project instructions, give a Claude session this request.
      </p>
      <PromptBox label="Request for Claude" prompt={learnPrompt(project)}>
        Claude proposes lines for the project instructions and writes them only after you agree.
      </PromptBox>
    </div>
  );
}
