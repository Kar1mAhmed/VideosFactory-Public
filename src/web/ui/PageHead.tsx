// The top of every page: title (also the browser tab title), one line of explanation, and the main
// action on the right. `back` adds a back arrow for pages under a list.
import type { ReactNode } from "react";
import { useDocumentTitle } from "../lib/hooks";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";

export interface PageHeadProps {
  title: ReactNode;
  lead?: ReactNode;
  back?: { to: string; label: string };
  /** The page's actions, right-aligned. */
  children?: ReactNode;
  /** The browser tab title when `title` is not plain text. */
  documentTitle?: string;
}

export function PageHead({ title, lead, back, children, documentTitle }: PageHeadProps) {
  useDocumentTitle(documentTitle ?? (typeof title === "string" ? title : null));
  return (
    <div className="page-head">
      <div className="page-head-title">
        {back ? (
          <IconButton to={back.to} label={back.label}>
            <Icon name="back" size={20} />
          </IconButton>
        ) : null}
        <div>
          <h1 className="h1">{title}</h1>
          {lead ? <p className="lead">{lead}</p> : null}
        </div>
      </div>
      {children ? <div className="row">{children}</div> : null}
    </div>
  );
}
