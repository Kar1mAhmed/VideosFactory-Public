// The sound list's state: search, group, sort, page and the open sound live in the URL, and each
// combination is one cached server page. While a new page loads, the last one stays on screen.
import { SOUND_LIST_SORTS, type SoundKind, type SoundListSort } from "../../../../shared/contracts/sounds";
import { useUrlFields } from "../../lib/hooks";
import { useQuery } from "../../lib/query";
import { listSounds, soundsKey, type SoundListParams } from "./api";

export const PAGE_SIZE = 100;

export interface SoundFilters {
  q: string;
  category: string;
  sort: SoundListSort;
  page: number;
}

export function useSoundFilters() {
  const [url, setUrl] = useUrlFields({ q: "", category: "", sort: "group", page: "1", sound: "" });
  const sort = (SOUND_LIST_SORTS as readonly string[]).includes(url.sort) ? (url.sort as SoundListSort) : "group";
  const filters: SoundFilters = { q: url.q, category: url.category, sort, page: Math.max(1, Number(url.page) || 1) };
  return {
    filters,
    openId: url.sound,
    setOpenId: (sound: string) => setUrl({ sound }),
    // A new search, group or order starts again on page 1.
    setQ: (q: string) => setUrl({ q, page: "1" }),
    setCategory: (category: string) => setUrl({ category, page: "1" }),
    setSort: (s: string) => setUrl({ sort: s, page: "1" }),
    setPage: (page: number) => setUrl({ page: String(page) }),
    clear: () => setUrl({ q: "", category: "", page: "1" }),
  };
}

function soundListParams(kind: SoundKind, f: SoundFilters): SoundListParams {
  return { kind, q: f.q.trim(), category: f.category, sort: f.sort, limit: PAGE_SIZE, offset: (f.page - 1) * PAGE_SIZE };
}

export function useSoundPage(kind: SoundKind, filters: SoundFilters) {
  const params = soundListParams(kind, filters);
  return useQuery(soundsKey(params), () => listSounds(params), { keepPreviousData: true });
}
