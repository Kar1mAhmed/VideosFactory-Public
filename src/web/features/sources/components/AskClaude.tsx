// Ready requests for Claude about one package (a source's Edit, Translate, Reuse; a component's Use,
// Change): pick one, copy it from the prompt box, fill in the bracketed part.
import { useState } from "react";
import { PromptBox, Tabs } from "../../../ui";

export interface ClaudeRequest {
  label: string;
  text: string;
}

export interface AskClaudeProps {
  /** What the requests are for ("Ask Claude to work on it"). */
  label: string;
  requests: ClaudeRequest[];
}

export function AskClaude({ label, requests }: AskClaudeProps) {
  const [picked, setPicked] = useState(requests[0]?.label ?? "");
  const current = requests.find((r) => r.label === picked) ?? requests[0];
  if (!current) return null;
  return (
    <div className="ask-claude">
      <span className="label">{label}</span>
      <Tabs label={label} size="sm" value={current.label} onChange={setPicked} items={requests.map((r) => ({ id: r.label, label: r.label }))} />
      <PromptBox label={`${current.label}: the request`} prompt={current.text}>
        Paste it into a Claude session connected to this dashboard and fill in the part in brackets.
      </PromptBox>
    </div>
  );
}
