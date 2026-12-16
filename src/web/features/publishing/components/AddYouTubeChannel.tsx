// Add a YouTube channel: sign in with the Google account that owns it (the browser leaves the
// dashboard and comes back to the Distribution tab), or create a link for the channel's owner.
import { useState, type FormEvent } from "react";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, CopyButton, Field, Input, buttonClass } from "../../../ui";
import { CONNECT_LINKS_KEY, createConnectLink, googleConnectUrl } from "../api";
import { inviteMessage } from "../connect";

export interface AddYouTubeChannelProps {
  project: { id: string; name: string };
  googleReady: boolean;
}

export function AddYouTubeChannel({ project, googleReady }: AddYouTubeChannelProps) {
  const [label, setLabel] = useState("");
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const create = useAction(() => createConnectLink({ projectId: project.id, label }), {
    onSuccess: ({ url }) => {
      setCreatedUrl(url);
      setLabel("");
      void invalidate(CONNECT_LINKS_KEY);
    },
  });

  if (!googleReady)
    return (
      <p className="small muted">
        Google sign-in is not set up yet: set the <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> secrets on the Worker.
      </p>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void create.run();
  };

  return (
    <div className="add-channel">
      <div className="add-channel-own">
        <a className={buttonClass({ size: "sm" })} href={googleConnectUrl(project.id)}>
          Connect a channel I own
        </a>
        <span className="small muted">Sign in with the Google account that owns the channel and pick it.</span>
      </div>
      <form className="add-channel-link" onSubmit={submit}>
        <Field
          label="Or send a link to the channel's owner"
          help="They open it, sign in with Google and pick the channel. No dashboard account needed. Works for 7 days."
        >
          <Input placeholder={`Who it is for, e.g. "Ahmed's channel"`} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Button type="submit" variant="ghost" size="sm" pending={create.pending}>
          Create connect link
        </Button>
      </form>
      {createdUrl ? (
        <div className="link-created" role="status" data-theme="light">
          <span className="label">Link for {project.name}</span>
          <code className="link-url">{createdUrl}</code>
          <div className="row">
            <CopyButton text={createdUrl} label="Copy link" />
            <CopyButton text={inviteMessage(createdUrl, project.name)} label="Copy message with instructions" />
          </div>
          <p className="small">
            This is the only time the link is shown. Send it privately: anyone with it can connect a channel to this project until it expires.
          </p>
        </div>
      ) : null}
    </div>
  );
}
