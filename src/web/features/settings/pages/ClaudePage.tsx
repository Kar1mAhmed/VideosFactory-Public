// Settings, Claude: how a Claude session connects (the MCP server and an access token) and the
// instructions every session reads first.
import { useQuery } from "../../../lib/query";
import { PageHead, QueryState, SkeletonText } from "../../../ui";
import { useAuth } from "../../auth";
import { CLAUDE_KEY, getClaudeConnection } from "../api";
import { ConnectSection } from "../components/ConnectSection";
import { InstructionsSection } from "../components/InstructionsSection";
import { TokensSection } from "../components/TokensSection";

export function ClaudePage() {
  const { user } = useAuth();
  const connection = useQuery(CLAUDE_KEY, getClaudeConnection);
  return (
    <div className="page">
      <PageHead
        title="Claude"
        lead="Claude reads projects, styles and skills from this dashboard through one connection, and saves what it changes back here. It never touches the database directly."
      />
      <QueryState query={connection} skeleton={<SkeletonText lines={8} />}>
        {(data) => (
          <>
            <ConnectSection mcpUrl={data.mcpUrl} />
            <TokensSection tokens={data.tokens} isAdmin={user.role === "admin"} isCreator={user.kind === "creator"} />
            {/* The instructions are the team's to edit; a creator's sessions read them through get_started. */}
            {user.kind === "creator" ? null : <InstructionsSection saved={data.instructions} defaultText={data.defaultInstructions} />}
          </>
        )}
      </QueryState>
    </div>
  );
}
