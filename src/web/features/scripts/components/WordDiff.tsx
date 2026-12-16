// The words added and removed between two versions of a script.
import { useMemo } from "react";
import { diffWords } from "../word-diff";

export interface WordDiffProps {
  from: string;
  to: string;
}

export function WordDiff({ from, to }: WordDiffProps) {
  const parts = useMemo(() => diffWords(from, to), [from, to]);
  return (
    <>
      {parts.map((p, i) => (p.kind === "same" ? <span key={i}>{p.text}</span> : p.kind === "add" ? <ins key={i}>{p.text}</ins> : <del key={i}>{p.text}</del>))}
    </>
  );
}
