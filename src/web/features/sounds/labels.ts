// The words the sound pages use for each kind of sound and each order of the list.
import type { SoundKind, SoundListSort } from "../../../../shared/contracts/sounds";

export interface KindWords {
  one: string;
  many: string;
  tab: string;
  /** What a sound of this kind is grouped by. */
  group: string;
  groupAll: string;
  /** Group names offered before the library has its own. */
  suggested: string[];
}

export const KIND_WORDS: Record<SoundKind, KindWords> = {
  sfx: {
    one: "sound effect",
    many: "sound effects",
    tab: "Sound effects",
    group: "Category",
    groupAll: "All categories",
    suggested: ["Whoosh", "Impact", "Pop", "Accent", "Interface", "Ambience", "Object", "Character", "Comedy", "Crowd"],
  },
  music: {
    one: "music track",
    many: "music tracks",
    tab: "Music",
    group: "Mood",
    groupAll: "All moods",
    suggested: ["Upbeat", "Playful", "Calm", "Mysterious", "Tense", "Epic", "Vintage"],
  },
};

export const sortWords = (sort: SoundListSort, kind: SoundKind): string =>
  ({ group: `By ${KIND_WORDS[kind].group.toLowerCase()}`, name: "Name, A to Z", used: "Most used by Claude", new: "Newest first", length: "Shortest first" })[
    sort
  ];

/** "3 times", "1 time". */
export const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;
