// The sidebar, the phone bar and the phone menu, grouped by what a person is doing (DESIGN.md).
import type { IconName } from "../ui";

export interface NavLinkItem {
  to: string;
  label: string;
  /** Shown on the phone bar and in the phone menu (the sidebar is text only). */
  icon: IconName;
  /** Active only on this exact path (Projects at /). */
  end?: boolean;
}

export interface NavGroupItem {
  /** Group heading; none for the first group. */
  group?: string;
  /** Folds away (Settings): closed by default, remembers being left open. */
  collapsible?: boolean;
  links: NavLinkItem[];
}

export const NAV: NavGroupItem[] = [
  {
    links: [
      { to: "/projects", label: "Projects", icon: "folder", end: true },
      { to: "/ideas", label: "Ideas", icon: "idea" },
      { to: "/tasks", label: "Tasks", icon: "checkSquare" },
      { to: "/videos", label: "Videos", icon: "film" },
    ],
  },
  {
    group: "Library",
    links: [
      { to: "/styles", label: "Styles", icon: "palette" },
      { to: "/sounds", label: "Sounds", icon: "music" },
    ],
  },
  {
    group: "Workspace",
    links: [
      { to: "/publishing", label: "Publishing", icon: "send", end: true },
      { to: "/publishing/health", label: "Channel health", icon: "pulse" },
      { to: "/analytics", label: "Analytics", icon: "chart" },
      { to: "/community", label: "Community", icon: "chat" },
      { to: "/accounts", label: "Accounts", icon: "shieldCheck" },
      { to: "/expenses", label: "Expenses", icon: "wallet" },
    ],
  },
  {
    group: "Settings",
    collapsible: true,
    links: [
      { to: "/configuration", label: "Configuration", icon: "sliders" },
      { to: "/skills", label: "Skills", icon: "book" },
      { to: "/claude", label: "Claude", icon: "sparkle" },
      { to: "/team", label: "Team", icon: "users" },
    ],
  },
];

/** The phone bar: the sidebar's first group (the pages used every day), then Menu. */
export const PHONE_TABS: NavLinkItem[] = NAV[0].links;

/** The phone menu (app/PhoneMenu.tsx): every other group, in the sidebar's order. */
export const MENU_GROUPS: NavGroupItem[] = NAV.slice(1);

/** A creator's sidebar: the start guide, their own projects, videos and styles, the team's library to use, their Claude tokens. */
export const CREATOR_NAV: NavGroupItem[] = [
  {
    links: [
      { to: "/start", label: "Start here", icon: "flag" },
      { to: "/projects", label: "Projects", icon: "folder", end: true },
      { to: "/videos", label: "Videos", icon: "film" },
    ],
  },
  {
    group: "Library",
    links: [
      { to: "/styles", label: "Styles", icon: "palette" },
      { to: "/sounds", label: "Sounds", icon: "music" },
    ],
  },
  {
    group: "Settings",
    links: [{ to: "/claude", label: "Claude", icon: "sparkle" }],
  },
];

/** The pages a creator may open; any other path takes them to their projects (CreatorGuard.tsx). */
export const CREATOR_PAGES = ["/start", "/projects", "/videos", "/styles", "/sounds", "/claude", "/account", "/more", "/components", "/skills"];

/** Whether a creator may open a page; the Claude page only once an admin turned Claude on for them. */
export const isCreatorPage = (pathname: string, claude = true) => CREATOR_PAGES.some((p) => isUnder(pathname, p)) && (claude || !isUnder(pathname, "/claude"));

/** A creator's sidebar without the Claude page, while Claude is off for them. */
const CREATOR_NAV_NO_CLAUDE = CREATOR_NAV.filter((g) => g.group !== "Settings");

/** The sidebar of a team member or of a creator (`claude`: whether Claude is on for the creator). */
export const navFor = (creator: boolean, claude = true): NavGroupItem[] => (creator ? (claude ? CREATOR_NAV : CREATOR_NAV_NO_CLAUDE) : NAV);

/** The phone bar of a team member or of a creator: the first group of their sidebar. */
export const phoneTabsFor = (creator: boolean): NavLinkItem[] => navFor(creator)[0].links;

/** The phone menu of a team member or of a creator: every other group of their sidebar. */
export const menuGroupsFor = (creator: boolean, claude = true): NavGroupItem[] => navFor(creator, claude).slice(1);

/** Projects owns / and everything under /projects. */
export const inProjects = (pathname: string) => pathname.startsWith("/projects");

export const isUnder = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

/** Pages reached through the phone menu: Menu shows as active on them, on Your account and on /more. */
const MENU_PATHS = [...MENU_GROUPS.flatMap((g) => g.links.map((l) => l.to)), "/account", "/more"];

export const inMenu = (pathname: string) => MENU_PATHS.some((p) => isUnder(pathname, p));
