// Our own confirm dialog, replacing the browser's: the title names the action and the button
// repeats it, so nobody has to decode "OK / Cancel".
//   const confirm = useConfirm();
//   if (await confirm("Archive project", "It leaves the list; you can bring it back.")) ...
// A destructive question opens with Cancel focused (WAI-ARIA alertdialog: the least destructive
// choice), so Enter right after it opens never deletes. A second question while one is open answers
// the first "no".
import { createContext, useCallback, useContext, useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export type ConfirmFn = (action: string, message: string, danger?: boolean) => Promise<boolean>;

interface Ask {
  action: string;
  message: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

const ConfirmContext = createContext<ConfirmFn>(async () => false);

/** Asks before an action. Resolves true when the person confirms. `danger` (default true) makes the button red. */
export const useConfirm = () => useContext(ConfirmContext);

export interface ConfirmProviderProps {
  children: ReactNode;
}

export function ConfirmProvider({ children }: ConfirmProviderProps) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const messageId = useId();
  const confirm = useCallback<ConfirmFn>(
    (action, message, danger = true) =>
      new Promise<boolean>((resolve) =>
        setAsk((prev) => {
          prev?.resolve(false);
          return { action, message, danger, resolve };
        }),
      ),
    [],
  );
  const answer = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {ask ? (
        <Modal
          // A new question is a new dialog: focus starts again on its safe button.
          key={`${ask.action}\n${ask.message}`}
          title={`${ask.action}?`}
          size="sm"
          role="alertdialog"
          describedBy={messageId}
          onClose={() => answer(false)}
          footer={
            <>
              <Button variant="ghost" autoFocus={ask.danger} onClick={() => answer(false)}>
                Cancel
              </Button>
              <Button variant={ask.danger ? "danger-solid" : "primary"} autoFocus={!ask.danger} onClick={() => answer(true)}>
                {ask.action}
              </Button>
            </>
          }
        >
          <p id={messageId}>{ask.message}</p>
        </Modal>
      ) : null}
    </ConfirmContext.Provider>
  );
}
