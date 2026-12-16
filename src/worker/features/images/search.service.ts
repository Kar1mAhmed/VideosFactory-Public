// Ranked search over the image library: filters, then a score per query word weighted by where
// it matched (subject and name, tags and search terms, description, the rest). The scoring is pure: the caller
// passes the images (listImages, as views).
import type { ImageKind, ImageRights, ImageView } from "../../../../shared/contracts/images";

const wordsOf = (t: string) =>
  t
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter((w) => w.length > 1);

export interface ImageSearch {
  kind?: ImageKind;
  query?: string;
  tagsAny?: string[];
  rights?: ImageRights;
  minWidth?: number | null;
  limit?: number;
}
interface ImageHit {
  image: ImageView;
  score: number;
  matched: string[];
}

function scoreImage(i: ImageView, queryWords: string[]): { score: number; matched: string[] } {
  if (!queryWords.length) return { score: 0, matched: [] };
  const fields: [string[], number][] = [
    [wordsOf(`${i.subject} ${i.name} ${i.slug}`), 6],
    [[...i.tags.flatMap(wordsOf), ...wordsOf(i.searchTerms)], 5],
    [wordsOf(i.description), 2.5],
    [wordsOf(`${i.notes} ${i.source} ${i.author}`), 1],
  ];
  let score = 0;
  const matched: string[] = [];
  for (const q of queryWords) {
    let best = 0;
    for (const [words, weight] of fields) {
      for (const w of words) {
        const m = w === q ? 1 : q.length >= 3 && (w.startsWith(q) || q.startsWith(w)) ? 0.7 : 0;
        if (m * weight > best) best = m * weight;
      }
    }
    if (best > 0) matched.push(q);
    score += best;
  }
  return { score: score * (0.5 + 0.5 * (matched.length / queryWords.length)), matched };
}

/** Filter and rank images; `total` counts every hit before the limit. */
export function rankImages(images: ImageView[], o: ImageSearch): { hits: ImageHit[]; total: number } {
  const any = (o.tagsAny ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
  const queryWords = [...new Set(wordsOf(o.query ?? ""))];
  const hits = images
    .filter((i) => !o.rights || i.rights === o.rights)
    .filter((i) => o.minWidth == null || (i.width != null && i.width >= o.minWidth))
    .filter((i) => !any.length || any.some((t) => i.tags.includes(t)))
    .map((image) => ({ image, ...scoreImage(image, queryWords) }))
    .filter((h) => !queryWords.length || h.score > 0)
    .sort((a, b) => b.score - a.score || a.image.name.localeCompare(b.image.name));
  return { hits: hits.slice(0, Math.min(Math.max(o.limit ?? 12, 1), 60)), total: hits.length };
}
