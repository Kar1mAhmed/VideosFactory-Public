// The card the signed-out screens sit in: the app icon, a title, a line under it.
import type { ReactNode } from "react";
import { useDocumentTitle } from "../../../lib/hooks";
import { AppIcon } from "../../../ui";

export interface AuthCardProps {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  /** The browser tab title ("<this> | VideosFactory") when it differs from the heading. */
  documentTitle?: string;
}

export function AuthCard({ title, lead, children, documentTitle }: AuthCardProps) {
  useDocumentTitle(documentTitle ?? title);
  return (
    <div className="auth">
      <div className="auth-card">
        <AppIcon size="lg" />
        <div className="auth-head">
          <h1 className="h1">{title}</h1>
          {lead ? <p className="muted">{lead}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
