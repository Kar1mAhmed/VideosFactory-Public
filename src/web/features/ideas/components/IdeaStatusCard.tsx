// Where an idea stands and what can be done with it: take it, let it go, mark it done, drop it,
// take it over (admins), reopen. Every change shows at once and goes back if the server refuses.
import { useState } from "react";
import type { IdeaView } from "../../../../../shared/contracts/ideas";
import { Button, Card, Chip } from "../../../ui";
import { useAuth } from "../../auth";
import { useIdeaStatus } from "../hooks";
import { STATUS_WORDS, statusLine } from "../labels";
import { IdeaStatusModal, type StatusAsk } from "./IdeaStatusModal";

export interface IdeaStatusCardProps {
  idea: IdeaView;
}

export function IdeaStatusCard({ idea: i }: IdeaStatusCardProps) {
  const { user } = useAuth();
  const change = useIdeaStatus(i);
  const [ask, setAsk] = useState<StatusAsk | null>(null);
  const mine = i.assigneeId === user.id;
  const admin = user.role === "admin";
  const open = i.status === "open";
  const working = i.status === "in_progress";
  const closed = i.status === "done" || i.status === "dropped";
  const mayFinish = open || (working && (mine || admin));
  // One change at a time: the buttons wait while one runs.
  const busy = change.pending;

  return (
    <Card className="stack idea-status">
      <div className="row between">
        <Chip tone={STATUS_WORDS[i.status].chip}>{STATUS_WORDS[i.status].label}</Chip>
      </div>
      <p>{statusLine(i)}</p>
      {i.result ? (
        <p className="small">
          <strong>Became:</strong> {i.result}
        </p>
      ) : null}
      <div className="row">
        {open ? (
          <Button disabled={busy} onClick={() => void change.run({ action: "claim" })}>
            I'll take it
          </Button>
        ) : null}
        {working && (mine || admin) ? (
          <>
            <Button disabled={busy} onClick={() => setAsk("done")}>
              Mark done
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void change.run({ action: "release" })}>
              {mine ? "Let it go" : "Release"}
            </Button>
          </>
        ) : null}
        {working && !mine && admin ? (
          <Button variant="ghost" disabled={busy} onClick={() => setAsk("takeover")}>
            Take over
          </Button>
        ) : null}
        {open ? (
          <Button variant="ghost" disabled={busy} onClick={() => setAsk("done")}>
            Mark done
          </Button>
        ) : null}
        {mayFinish ? (
          <Button variant="ghost" disabled={busy} onClick={() => setAsk("drop")}>
            Drop
          </Button>
        ) : null}
        {closed ? (
          <Button variant="ghost" disabled={busy} onClick={() => void change.run({ action: "reopen" })}>
            Reopen
          </Button>
        ) : null}
      </div>
      {ask ? (
        <IdeaStatusModal
          ask={ask}
          idea={i}
          pending={busy}
          onClose={() => setAsk(null)}
          // Closes only when the server took it: on a refusal the dialog and what was typed stay.
          onSend={async (input) => {
            if (await change.run(input)) setAsk(null);
          }}
        />
      ) : null}
    </Card>
  );
}
