// A sidebar group that folds away (Settings). Closed by default, remembers being left open, and
// always open while you are on one of its pages.
import { useEffect, useState } from "react";
import { useLocalState } from "../lib/hooks";
import { Icon } from "../ui";
import { NavItem } from "./NavItem";
import { isUnder, type NavLinkItem } from "./nav";

export interface NavGroupProps {
  group: string;
  links: NavLinkItem[];
  pathname: string;
}

export function NavGroup({ group, links, pathname }: NavGroupProps) {
  const active = links.some((l) => isUnder(pathname, l.to));
  const [stored, setStored] = useLocalState<boolean>(`nav:${group}`, false);
  // Opened by visiting one of its pages: stays open for this visit without being remembered.
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  const open = stored || active || visited;
  const toggle = () => {
    setStored(!open);
    setVisited(!open);
  };
  const id = `nav-${group.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <>
      <button
        type="button"
        className="nav-group nav-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        disabled={active}
        title={active ? "You are on one of these pages" : undefined}
      >
        {group}
        <Icon name="chevronDown" size={12} strokeWidth={2.6} />
      </button>
      <div id={id} className="nav-sub" hidden={!open}>
        {links.map((n) => (
          <NavItem key={n.to} link={n} />
        ))}
      </div>
    </>
  );
}
