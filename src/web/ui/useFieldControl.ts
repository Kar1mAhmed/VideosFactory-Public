// How a kit control inside a Field gets its label and messages: Field makes the ids and puts them in
// a context; the first control that claims it takes the `id` (so `<label htmlFor>` names it),
// `aria-describedby` (the help or the error) and `aria-invalid`. Only one control per Field claims
// it, so a field holding a checkbox and a slider never gives the same id twice. A control's own
// props win over the Field's.
import { createContext, useContext, useEffect, useId } from "react";

export interface FieldIds {
  /** The id the control takes; the label's htmlFor. */
  id: string;
  /** The label element's id, for controls named by aria-labelledby (a group, a custom widget). */
  labelId: string;
  /** The help or error text's id, when there is one. */
  describedBy?: string;
  invalid: boolean;
  /** Which control took the ids (internal). */
  owner: { current: string | null };
  /** The claiming control has an id of its own: the label points at it (internal). */
  adopt: (id: string) => void;
}

export const FieldContext = createContext<FieldIds | null>(null);

export interface FieldControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
  invalid?: boolean;
}

export interface FieldControlAttributes {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/**
 * The attributes a control spreads on its element: its own props, filled in from the Field.
 * `claim` false: the control has a label of its own (a Checkbox with text) and leaves the Field's
 * ids to another control.
 */
export function useFieldControl(own: FieldControlProps = {}, claim = true): FieldControlAttributes {
  const field = useContext(FieldContext);
  const me = useId();
  if (claim && field && field.owner.current === null) field.owner.current = me;
  const mine = field && field.owner.current === me ? field : null;
  const owner = field?.owner;
  const adopt = field?.adopt;
  // A control given its own id keeps it, and the Field's label points at that id instead.
  const ownId = mine ? own.id : undefined;
  useEffect(() => {
    if (ownId) adopt?.(ownId);
  }, [ownId, adopt]);
  // Release the claim only when the control goes away (the owner box lives as long as the Field).
  useEffect(
    () => () => {
      if (owner && owner.current === me) owner.current = null;
    },
    [owner, me],
  );
  const describedBy = [own["aria-describedby"], mine?.describedBy].filter(Boolean).join(" ") || undefined;
  const invalid = own.invalid || own["aria-invalid"] === true || own["aria-invalid"] === "true" || mine?.invalid;
  return { id: own.id ?? mine?.id, "aria-describedby": describedBy, "aria-invalid": invalid || undefined };
}
