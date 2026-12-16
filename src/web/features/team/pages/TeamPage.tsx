// Settings, Team: who can sign in. Admins add people (by an invite link) and creators (with a
// password they choose), send reset links, set a creator's password, change roles and deactivate accounts.
import { useState } from "react";
import type { TeamUserView } from "../../../../../shared/contracts/team";
import { useQuery } from "../../../lib/query";
import { Button, List, PageHead, QueryState, SkeletonRows } from "../../../ui";
import { useAuth } from "../../auth";
import { TEAM_KEY, listTeam } from "../api";
import { AddCreatorModal } from "../components/AddCreatorModal";
import { AddPersonModal } from "../components/AddPersonModal";
import { InviteLinkModal, type InviteLink } from "../components/InviteLinkModal";
import { PersonRow } from "../components/PersonRow";
import { SetPasswordModal } from "../components/SetPasswordModal";

export function TeamPage() {
  const { user: me } = useAuth();
  const isAdmin = me.role === "admin";
  const team = useQuery(TEAM_KEY, listTeam);
  const [adding, setAdding] = useState(false);
  const [addingCreator, setAddingCreator] = useState(false);
  const [passwordFor, setPasswordFor] = useState<TeamUserView | null>(null);
  const [link, setLink] = useState<InviteLink | null>(null);

  return (
    <div className="page">
      <PageHead
        title="Team"
        lead="Everyone on the team can see and edit every project, style and skill. Admins also manage people and Claude's access tokens. Creators see only their own work and the team's styles, and use Claude once you turn it on for them (More)."
      >
        {isAdmin ? (
          <>
            <Button variant="ghost" onClick={() => setAddingCreator(true)}>
              Add a creator
            </Button>
            <Button onClick={() => setAdding(true)}>Add a person</Button>
          </>
        ) : null}
      </PageHead>
      <QueryState query={team} skeleton={<SkeletonRows rows={4} />}>
        {(data) => (
          <List label="People">
            {data.users.map((u) => (
              <PersonRow key={u.id} person={u} isMe={u.id === me.id} isAdmin={isAdmin} onLink={setLink} onSetPassword={setPasswordFor} />
            ))}
          </List>
        )}
      </QueryState>
      {adding ? (
        <AddPersonModal
          onClose={() => setAdding(false)}
          onAdded={(next) => {
            setAdding(false);
            setLink(next);
          }}
        />
      ) : null}
      {addingCreator ? <AddCreatorModal onClose={() => setAddingCreator(false)} /> : null}
      {passwordFor ? <SetPasswordModal person={passwordFor} onClose={() => setPasswordFor(null)} /> : null}
      {link ? <InviteLinkModal link={link} onClose={() => setLink(null)} /> : null}
    </div>
  );
}
