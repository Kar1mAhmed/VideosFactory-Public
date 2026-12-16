// The style library: every library style as a frame. Search and the technique filter live in the URL.
import { useState } from "react";
import { useUrlFields } from "../../../lib/hooks";
import { invalidate, useQuery } from "../../../lib/query";
import { Button, EmptyState, PageHead, QueryState, SkeletonGrid } from "../../../ui";
import { useIsCreator } from "../../auth";
import { listStyles, STYLES_KEY } from "../api";
import { EmptyLibrary } from "../components/EmptyLibrary";
import { NewStyleModal } from "../components/NewStyleModal";
import { StyleCard } from "../components/StyleCard";
import { StyleFilter } from "../components/StyleFilter";
import { filterStyles } from "../style-filter";

export function StylesPage() {
  const library = useQuery(STYLES_KEY, listStyles);
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useUrlFields({ q: "", technique: "" });
  const { q: query, technique } = url;
  const creator = useIsCreator();

  return (
    <div className="page">
      <PageHead
        title="Styles"
        lead={
          creator
            ? "Your styles and the team's. The team's are shared with you to read and start projects from; copy one with New style to change it."
            : "The library every project picks from. A project gets its own private copy, so editing a style here never changes a project that is already running."
        }
      >
        <Button onClick={() => setAdding(true)}>New style</Button>
      </PageHead>
      <QueryState
        query={library}
        skeleton={<SkeletonGrid count={10} minWidth={140} aspect="9 / 16" />}
        isEmpty={(list) => !list.length}
        empty={<EmptyLibrary />}
      >
        {(styles) => {
          const shown = filterStyles(styles, query, technique);
          return (
            <div className="stack">
              <StyleFilter
                styles={styles}
                query={query}
                onQuery={(q) => setUrl({ q })}
                technique={technique}
                onTechnique={(next) => setUrl({ technique: next })}
              />
              {shown.length ? (
                <div className="grid styles">
                  {shown.map((s) => (
                    <StyleCard key={s.id} style={s} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  title="Nothing matches"
                  action={
                    <Button variant="ghost" size="sm" onClick={() => setUrl({ q: "", technique: "" })}>
                      Clear search and filters
                    </Button>
                  }
                />
              )}
            </div>
          );
        }}
      </QueryState>
      {adding ? (
        <NewStyleModal
          styles={library.data ?? []}
          onClose={() => {
            setAdding(false);
            void invalidate(STYLES_KEY);
          }}
        />
      ) : null}
    </div>
  );
}
