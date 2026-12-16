// A dialog over the page. Focus moves in when it opens (to the dialog, or to a field marked
// autoFocus), Tab stays inside, Escape and the backdrop close it, and focus goes back to what had it
// when it closes. Only the top dialog answers Escape when two are open (a confirm over a form).
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./IconButton";
import { Icon } from "./Icon";

export type ModalSize = "sm" | "md" | "lg" | "xl";

export interface ModalProps {
  /** The heading, also the dialog's accessible name (aria-labelledby). */
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** sm 420 px · md 540 px (default) · lg 820 px · xl 1080 px. */
  size?: ModalSize;
  /** Buttons at the bottom, right-aligned. */
  footer?: ReactNode;
  /** Extra class on the dialog box (a feature's layout, such as video-modal). */
  className?: string;
  /** alertdialog: a question that interrupts (our confirm). Default dialog. */
  role?: "dialog" | "alertdialog";
  /** Id of the text that says what the dialog is about (a confirm's message). */
  describedBy?: string;
  /** "sheet" rises from the bottom edge on a phone (the phone menu); on a wide screen it is a normal dialog. */
  placement?: "center" | "sheet";
}

const stack: string[] = [];

/** The page behind does not scroll while any dialog is open; the scrollbar's room is kept. */
function lockScroll(locked: boolean) {
  const html = document.documentElement;
  if (locked) html.classList.add("modal-open");
  else html.classList.remove("modal-open");
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), audio[controls], video[controls], summary';

function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true");
}

export function Modal({ title, onClose, children, size = "md", footer, className, role = "dialog", describedBy, placement = "center" }: ModalProps) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Callers pass a new onClose on every render. Keep the latest in a ref so the effects below run
  // once: re-running them on each keystroke used to pull the focus out of the field being typed in.
  const close = useRef(onClose);
  // What had the focus before the dialog, read while rendering: a field inside marked autoFocus (the
  // confirm's Cancel) takes the focus during the commit, before any effect runs.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  close.current = onClose;

  useEffect(() => {
    stack.push(id);
    lockScroll(true);
    // Focus the dialog when it opens, unless a field inside already took focus (autoFocus).
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = focusableIn(ref.current);
      if (!items.length) {
        e.preventDefault();
        ref.current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const at = stack.lastIndexOf(id);
      if (at >= 0) stack.splice(at, 1);
      if (!stack.length) lockScroll(false);
      if (opener?.isConnected) opener.focus();
    };
  }, [id, opener]);

  const sizeClass = size === "md" ? "" : size;
  return createPortal(
    <div className={placement === "sheet" ? "modal-back sheet-back" : "modal-back"} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={["modal", sizeClass, placement === "sheet" ? "sheet" : "", className].filter(Boolean).join(" ")}
        role={role}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={describedBy}
        tabIndex={-1}
        ref={ref}
      >
        <div className="modal-head">
          <h2 className="h2" id={`${id}-title`}>
            {title}
          </h2>
          <IconButton label="Close" onClick={onClose} title="Close (Esc)">
            <Icon name="close" />
          </IconButton>
        </div>
        {children}
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
