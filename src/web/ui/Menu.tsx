// A small dropdown of row actions ("More"). Opens on click, Enter, Space or Arrow Down; arrows,
// Home/End and a typed letter move; Escape closes and returns focus to the button; a click outside,
// Tab, scrolling or resizing the window closes it.
// The list is drawn in a portal with fixed position, next to its button, so no ancestor with
// `overflow: hidden` (a List, a flush Card, a dialog) can cut it off. It opens below the button, or
// above when there is no room below, and stays inside the window.
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./Button";
import { Icon } from "./Icon";

export interface MenuItem {
  label: ReactNode;
  onSelect: () => void;
  /** Red: a destructive action. */
  tone?: "danger";
  /** Shown but not chosen (it stays reachable with the arrows, as WAI-ARIA asks, and says why in its label). */
  disabled?: boolean;
  /** Makes the item a checkbox (role menuitemcheckbox) with a tick when true, such as a column that shows. */
  checked?: boolean;
  /** The menu stays open after this item is chosen, so several can be switched in a row. */
  keepOpen?: boolean;
}

export interface MenuProps {
  /** The button's text ("More"). */
  label: ReactNode;
  /** The accessible name when `label` is an icon. */
  ariaLabel?: string;
  items: MenuItem[];
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Which edge the list lines up with. Default end (right). */
  align?: "start" | "end";
  /** Extra class on the wrapper. */
  className?: string;
  /** The button is busy (an item's work is running): a spinner-free busy state, clicks ignored. */
  pending?: boolean;
}

const GAP = 6;
const MARGIN = 8;

export const Menu = forwardRef<HTMLButtonElement, MenuProps>(function Menu(
  { label, ariaLabel, items, variant = "ghost", size = "sm", align = "end", className, pending },
  ref,
) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current as HTMLButtonElement);
  const list = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const firstOnOpen = useRef<"first" | "last">("first");

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    setPlace(null);
    if (refocus) trigger.current?.focus();
  }, []);

  // Place the list before it paints: below the button, flipped above when it does not fit.
  useLayoutEffect(() => {
    if (!open || !trigger.current || !list.current) return;
    const button = trigger.current.getBoundingClientRect();
    const height = list.current.offsetHeight;
    const width = list.current.offsetWidth;
    const below = button.bottom + GAP;
    const fitsBelow = below + height <= window.innerHeight - MARGIN;
    const fitsAbove = button.top - GAP - height >= MARGIN;
    const top = fitsBelow || !fitsAbove ? Math.max(MARGIN, Math.min(below, window.innerHeight - MARGIN - height)) : button.top - GAP - height;
    const wanted = align === "start" ? button.left : button.right - width;
    const left = Math.max(MARGIN, Math.min(wanted, window.innerWidth - MARGIN - width));
    setPlace({ top, left });
  }, [open, align, items.length]);

  // Focus the first (or last) item once per opening, when the list is placed and so visible.
  const focusedThisOpening = useRef(false);
  useEffect(() => {
    if (!open) {
      focusedThisOpening.current = false;
      return;
    }
    if (!place || focusedThisOpening.current) return;
    focusedThisOpening.current = true;
    const live = itemsRef.current.filter((b): b is HTMLButtonElement => !!b);
    const enabled = live.filter((b) => b.getAttribute("aria-disabled") !== "true");
    (firstOnOpen.current === "first" ? (enabled[0] ?? live[0]) : (enabled[enabled.length - 1] ?? live[live.length - 1]))?.focus();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => t instanceof Node && (!!list.current?.contains(t) || !!trigger.current?.contains(t));
    const outside = (e: MouseEvent) => {
      if (!inside(e.target)) close(false);
    };
    // The list is fixed to where the button was: when the page under it moves, close it.
    const scrolled = (e: Event) => {
      if (!(e.target instanceof Node && list.current?.contains(e.target))) close(false);
    };
    const resized = () => close(false);
    document.addEventListener("mousedown", outside);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", resized);
    };
  }, [open, close]);

  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      firstOnOpen.current = e.key === "ArrowDown" ? "first" : "last";
      setOpen(true);
    }
  };

  const onListKey = (e: KeyboardEvent) => {
    const live = itemsRef.current.filter((b): b is HTMLButtonElement => !!b);
    const at = live.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => {
      e.preventDefault();
      live[(i + live.length) % live.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(live.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      // Back to the button first, so the browser's Tab moves on from there and not from the end
      // of the page, where the list is drawn.
      close(true);
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Type-ahead: the next item whose text starts with the letter.
      const key = e.key.toLowerCase();
      for (let step = 1; step <= live.length; step++) {
        const i = (at + step) % live.length;
        if ((live[i].textContent ?? "").trim().toLowerCase().startsWith(key)) {
          go(i);
          break;
        }
      }
    }
  };

  const listClass = place ? "menu-items" : "menu-items measuring";
  return (
    <div className={className ? `menu ${className}` : "menu"}>
      <button
        ref={trigger}
        type="button"
        className={buttonClass({ variant, size })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        aria-busy={pending || undefined}
        aria-disabled={pending || undefined}
        onClick={() => {
          if (pending) return;
          firstOnOpen.current = "first";
          if (open) close(false);
          else setOpen(true);
        }}
        onKeyDown={onTriggerKey}
      >
        {label}
      </button>
      {open
        ? createPortal(
            <div ref={list} className={listClass} role="menu" id={id} aria-label={ariaLabel} onKeyDown={onListKey} style={place ?? undefined}>
              {items.map((item, i) => (
                <button
                  key={i}
                  ref={(el) => {
                    itemsRef.current[i] = el;
                  }}
                  type="button"
                  role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                  aria-checked={item.checked}
                  aria-disabled={item.disabled || undefined}
                  tabIndex={-1}
                  className={item.tone === "danger" ? "danger" : undefined}
                  onClick={() => {
                    if (item.disabled) return;
                    if (!item.keepOpen) close(true);
                    item.onSelect();
                  }}
                >
                  {item.checked === undefined ? null : (
                    <span className="menu-check" aria-hidden="true">
                      {item.checked ? <Icon name="check" size={12} strokeWidth={3} /> : null}
                    </span>
                  )}
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});
