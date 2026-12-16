// Picks one style from the library: a grid of frames as radio choices, with search and a technique
// filter once the library is big. Only styles with their example frames are offered. Loads the library itself (cached), so any page can embed it.
import { useState } from "react";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { MIN_EXAMPLE_FRAMES } from "../../../../../shared/domain/style";
import { useQuery } from "../../../lib/query";
import { EmptyState, LinkButton, QueryState, RadioGroup, SkeletonGrid } from "../../../ui";
import { listStyles, STYLES_KEY } from "../api";
import { filterStyles } from "../style-filter";
import { StyleCard, styleCardLabel } from "./StyleCard";
import { StyleFilter } from "./StyleFilter";

export interface StylePickerProps {
  /** The picked style's id. */
  value?: string;
  onPick: (style: StyleListItem) => void;
  /** The radio group's name ("Style"). */
  label: string;
  disabled?: boolean;
}

export function StylePicker({ value, onPick, label, disabled }: StylePickerProps) {
  const library = useQuery(STYLES_KEY, listStyles);
  const [query, setQuery] = useState("");
  const [technique, setTechnique] = useState("");
  return (
    <QueryState
      query={library}
      skeleton={<SkeletonGrid count={6} minWidth={140} aspect="9 / 16" />}
      isEmpty={(list) => !list.length}
      empty={
        <EmptyState
          compact
          title="The style library is empty"
          action={
            <LinkButton variant="ghost" size="sm" to="/styles">
              Go to Styles
            </LinkButton>
          }
        />
      }
    >
      {(all) => {
        // A style without its example frames cannot be picked (the server refuses it too).
        const styles = all.filter((s) => s.frames >= MIN_EXAMPLE_FRAMES);
        const waiting = all.length - styles.length;
        const shown = filterStyles(styles, query, technique);
        return (
          <>
            <StyleFilter styles={styles} query={query} onQuery={setQuery} technique={technique} onTechnique={setTechnique} />
            <RadioGroup
              label={label}
              className="grid styles"
              optionClassName={(on) => `style-card${on ? " selected" : ""}`}
              disabled={disabled}
              value={value}
              onChange={(id) => {
                const picked = shown.find((s) => s.id === id);
                if (picked) onPick(picked);
              }}
              options={shown.map((s) => ({ value: s.id, label: styleCardLabel(s), children: <StyleCard style={s} content /> }))}
            />
            {!shown.length ? <p className="muted">{styles.length ? "No style matches that search." : "No style is ready yet."}</p> : null}
            {waiting ? (
              <p className="small muted">
                {waiting} style{waiting === 1 ? " is" : "s are"} not shown: a style can be picked once it has {MIN_EXAMPLE_FRAMES} example frames.
              </p>
            ) : null}
          </>
        );
      }}
    </QueryState>
  );
}
