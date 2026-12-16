// Step 1 on the Claude page: the command that adds this dashboard's MCP server to Claude Code, and
// the first prompt of a session.
import { Card, CopyButton, PromptBox } from "../../../ui";

export interface ConnectSectionProps {
  mcpUrl: string;
}

const KICKOFF = "Connect to the videos-factory MCP server and call get_started. Follow the instructions it returns.";

export function ConnectSection({ mcpUrl }: ConnectSectionProps) {
  const command = `claude mcp add --transport http videos-factory ${mcpUrl} --header "Authorization: Bearer YOUR_TOKEN"`;
  return (
    <Card as="section" className="stack" title={<h2 className="h2">1. Connect a session</h2>}>
      <p className="prose">Add this server to a Claude Code session. Replace YOUR_TOKEN with an access token from step 2.</p>
      <div className="code-line">{command}</div>
      <div className="row">
        <CopyButton text={command} label="Copy command" />
        <CopyButton text={mcpUrl} label="Copy server URL" />
      </div>
      <PromptBox label="Then start the session with" prompt={KICKOFF} />
    </Card>
  );
}
