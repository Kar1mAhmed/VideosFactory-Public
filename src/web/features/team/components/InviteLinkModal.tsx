// The invite or reset link for one person, to copy and send them.
import { Button, CopyButton, Modal } from "../../../ui";

export interface InviteLink {
  name: string;
  url: string;
}

export interface InviteLinkModalProps {
  link: InviteLink;
  onClose: () => void;
}

export function InviteLinkModal({ link, onClose }: InviteLinkModalProps) {
  return (
    <Modal
      title={`Link for ${link.name}`}
      onClose={onClose}
      footer={
        <>
          <CopyButton text={link.url} label="Copy link" size="md" />
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <p>Send this link to {link.name}. They open it and choose their own password. It works once and expires in 7 days.</p>
      <div className="code-line">{link.url}</div>
    </Modal>
  );
}
