// The project page's tab bar. Each tab is a link (/projects/:id/:tab), so the open tab is in the URL;
// hovering, focusing or touching a tab starts loading its code.
import { useEffect, useRef, type SyntheticEvent } from "react";
import { Tabs } from "../../../ui";
import { useIsCreator } from "../../auth";
import { preloadTab, tabFromUrl, tabsFor, type ProjectTabId } from "../project-tabs";

export interface ProjectTabsBarProps {
  projectId: string;
  tab: ProjectTabId;
  /** Scripts waiting for review, shown on the Scripts tab. */
  scriptsToReview: number;
}

// One listener on the bar: the tab under the pointer or focus is read from its link.
const preloadFrom = (e: SyntheticEvent) => {
  const link = e.target instanceof Element ? e.target.closest("a[role='tab']") : null;
  const segment = link?.getAttribute("href")?.split("/").pop();
  if (segment) preloadTab(tabFromUrl(segment));
};

export function ProjectTabsBar({ projectId, tab, scriptsToReview }: ProjectTabsBarProps) {
  const creator = useIsCreator();
  const bar = useRef<HTMLDivElement>(null);
  // On a narrow screen the bar scrolls sideways: keep the open tab in sight (a link to a later tab).
  useEffect(() => {
    const list = bar.current?.querySelector<HTMLElement>("[role='tablist']");
    const active = list?.querySelector<HTMLElement>("[aria-selected='true']");
    if (!list || !active) return;
    const left = active.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + active.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left - 8;
  }, [tab]);
  return (
    <div ref={bar} className="projects-tabs" onMouseOver={preloadFrom} onFocus={preloadFrom} onTouchStart={preloadFrom}>
      <Tabs
        label="Project sections"
        value={tab}
        onChange={() => {}}
        hrefFor={(id) => `/projects/${projectId}/${id}`}
        panelIdFor={() => "project-tab-panel"}
        items={tabsFor(creator).map((t) => ({
          id: t.id,
          label: t.label,
          count: t.id === "scripts" && scriptsToReview ? scriptsToReview : null,
          title: t.id === "scripts" && scriptsToReview ? "Scripts waiting for your review" : undefined,
        }))}
      />
    </div>
  );
}
