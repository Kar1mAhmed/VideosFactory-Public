// One choice out of a few, shown as pressable options (theme previews, colour swatches, style frames,
// a filter). The WAI-ARIA radio group: Tab reaches the checked option only (or the first, when none
// is checked); the arrows move and choose at once; Home and End go to the ends; disabled options are
// skipped. Each option's look is the caller's class; the kit gives the keyboard and the semantics.
import { forwardRef, useRef, type ForwardedRef, type KeyboardEvent, type ReactNode } from "react";

export interface RadioOption<T extends string> {
  value: T;
  /** The option's accessible name (and its tooltip when `title` is not set and there is no visible text). */
  label: string;
  /** What the option shows. Default: the label as text. */
  children?: ReactNode;
  disabled?: boolean;
  title?: string;
  className?: string;
}

export interface RadioGroupProps<T extends string> {
  options: RadioOption<T>[];
  /** The checked value; none is checked when it matches no option. */
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** The group's accessible name, or… */
  label?: string;
  /** …the id of the heading that names it. */
  labelledBy?: string;
  /** Layout of the group (a grid, a row of swatches). Default: a row of segmented options. */
  className?: string;
  /** Class of every option, or a function of whether it is checked. Default: a segmented option. */
  optionClassName?: string | ((checked: boolean) => string);
  disabled?: boolean;
}

function RadioGroupInner<T extends string>(
  { options, value, onChange, label, labelledBy, className, optionClassName, disabled }: RadioGroupProps<T>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const enabled = disabled ? [] : options.filter((o) => !o.disabled);
  const checked = options.find((o) => o.value === value);
  const tabStop = checked && !checked.disabled ? checked.value : enabled[0]?.value;

  const move = (e: KeyboardEvent, from: T) => {
    const i = enabled.findIndex((o) => o.value === from);
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % enabled.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    if (next === null || !enabled.length) return;
    e.preventDefault();
    const to = enabled[next].value;
    refs.current.get(to)?.focus();
    if (to !== value) onChange(to);
  };

  const optionClass = (on: boolean, extra?: string) => {
    const base = typeof optionClassName === "function" ? optionClassName(on) : (optionClassName ?? `radio-option${on ? " checked" : ""}`);
    return extra ? `${base} ${extra}` : base;
  };

  return (
    <div
      ref={ref}
      className={className ?? "radio-group"}
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              if (el) refs.current.set(o.value, el);
              else refs.current.delete(o.value);
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.children === undefined ? undefined : o.label}
            title={o.title}
            tabIndex={o.value === tabStop ? 0 : -1}
            disabled={disabled || o.disabled}
            className={optionClass(on, o.className)}
            onClick={() => !on && onChange(o.value)}
            onKeyDown={(e) => move(e, o.value)}
          >
            {o.children === undefined ? o.label : o.children}
          </button>
        );
      })}
    </div>
  );
}

/** A radio group of pressable options. Generic over the value type. */
export const RadioGroup = forwardRef(RadioGroupInner) as <T extends string>(
  props: RadioGroupProps<T> & { ref?: ForwardedRef<HTMLDivElement> },
) => ReturnType<typeof RadioGroupInner>;
