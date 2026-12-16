// Tabs: one choice out of a few, shown side by side.
// - segmented (default): a grey track with the active tab in ink. Sections inside a page, filters, small toggles.
// - underline: a line under the active tab. Sections of a detail view (the video dialog).
// Keyboard: Tab reaches the active tab only (roving tabindex); arrows, Home and End move and select.
// Pass `hrefFor` for tabs that are routes (each tab is then a link, replacing the history entry).
// When the tabs do not fit, the track scrolls sideways, keeps the active tab in view, and fades at an
// edge that has more tabs past it (data-more: start, end or both).
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** A number after the label, such as how many items wait. */
  count?: number | null;
  disabled?: boolean;
  /** Tooltip. */
  title?: string;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** The tab list's accessible name ("Filter by status"). */
  label: string;
  variant?: "segmented" | "underline";
  size?: "md" | "sm";
  /** Makes each tab a link to this path. */
  hrefFor?: (id: T) => string;
  /** Id of the panel each tab controls, when there is one (sets aria-controls). */
  panelIdFor?: (id: T) => string;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, label, variant = "segmented", size = "md", hrefFor, panelIdFor, className }: TabsProps<T>) {
  const refs = useRef(new Map<T, HTMLElement>());
  const track = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState<"start" | "end" | "both" | undefined>();
  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const update = () => {
      const start = list.scrollLeft > 1;
      const end = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
      setMore(start && end ? "both" : start ? "start" : end ? "end" : undefined);
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    resize?.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      resize?.disconnect();
    };
  }, [items.length]);
  // Sideways only: the page itself never scrolls to reach the tabs.
  useEffect(() => {
    const list = track.current;
    const tab = refs.current.get(value);
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const outer = list.getBoundingClientRect();
    const inner = tab.getBoundingClientRect();
    if (inner.left < outer.left) list.scrollLeft -= outer.left - inner.left + 8;
    else if (inner.right > outer.right) list.scrollLeft += inner.right - outer.right + 8;
  }, [value]);
  const enabled = items.filter((t) => !t.disabled);
  // The tab that Tab lands on: the active one, or the first when none is active.
  const focusId = items.some((t) => t.id === value) ? value : enabled[0]?.id;

  const move = (e: KeyboardEvent, from: T) => {
    const i = enabled.findIndex((t) => t.id === from);
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % enabled.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    if (next === null) return;
    e.preventDefault();
    const id = enabled[next].id;
    const el = refs.current.get(id);
    el?.focus();
    // A link tab navigates by its own click (which also calls onChange).
    if (hrefFor && el) el.click();
    else onChange(id);
  };

  const listClass = [variant === "underline" ? "tabs-underline" : "tabs", className].filter(Boolean).join(" ");
  const tabClass = (active: boolean) =>
    [variant === "underline" ? "tab-underline" : "tab", variant === "segmented" && size === "sm" && "mini", active && "active"].filter(Boolean).join(" ");

  return (
    <div ref={track} className={listClass} role="tablist" aria-label={label} data-more={more}>
      {items.map((t) => {
        const active = t.id === value;
        const common = {
          role: "tab" as const,
          "aria-selected": active,
          "aria-controls": panelIdFor?.(t.id),
          tabIndex: t.id === focusId ? 0 : -1,
          className: tabClass(active),
          title: t.title,
          onKeyDown: (e: KeyboardEvent) => move(e, t.id),
          ref: (el: HTMLElement | null) => {
            if (el) refs.current.set(t.id, el);
            else refs.current.delete(t.id);
          },
        };
        const body = (
          <>
            {t.label}
            {t.count != null ? <span className="count">{t.count}</span> : null}
          </>
        );
        return hrefFor && !t.disabled ? (
          <Link key={t.id} to={hrefFor(t.id)} replace onClick={() => onChange(t.id)} {...common}>
            {body}
          </Link>
        ) : (
          <button key={t.id} type="button" disabled={t.disabled} onClick={() => onChange(t.id)} {...common}>
            {body}
          </button>
        );
      })}
    </div>
  );
}
