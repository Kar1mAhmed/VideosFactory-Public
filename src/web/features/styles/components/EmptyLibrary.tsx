// What the style library shows when it is empty: install the starter library (admins), with the
// progress of each item, or design a style with Claude.
import { useState } from "react";
import { useAuth } from "../../auth";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { Button, EmptyState } from "../../../ui";
import { installStarterLibrary } from "../../settings";
import { STYLES_KEY } from "../api";

export function EmptyLibrary() {
  const { user } = useAuth();
  const [progress, setProgress] = useState("");
  const install = useAction(() => installStarterLibrary(setProgress), {
    success: (n) => (n ? `Installed ${n} items` : "The starter library is already installed"),
    onSuccess: () => void invalidate(STYLES_KEY),
    onError: () => setProgress(""),
  });
  return (
    <EmptyState
      title="The library is empty"
      action={
        user.role === "admin" ? (
          <Button pending={install.pending} pendingLabel={progress || "Installing the starter library…"} onClick={() => void install.run()}>
            Install the starter library
          </Button>
        ) : (
          <p className="small muted">An admin can install the starter library.</p>
        )
      }
    >
      Install the ten starter styles and the global skills, or design a new style with Claude.
    </EmptyState>
  );
}
