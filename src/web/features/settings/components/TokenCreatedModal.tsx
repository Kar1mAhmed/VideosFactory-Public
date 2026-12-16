// The one time a new access token is shown, with a copy button.
import { Button, CopyButton, Modal } from "../../../ui";

export interface TokenCreatedModalProps {
  token: string;
  onClose: () => void;
}

export function TokenCreatedModal({ token, onClose }: TokenCreatedModalProps) {
  return (
    <Modal
      title="Your new token"
      onClose={onClose}
      footer={
        <>
          <CopyButton text={token} label="Copy token" size="md" />
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <p>Copy it now. This is the only time it is shown; the dashboard keeps only a fingerprint of it.</p>
      <div className="code-line">{token}</div>
    </Modal>
  );
}
