// The words for how one source relates to another, and the ready requests a person copies to Claude.

export const RELATION_WORDS: Record<string, string> = { edit: "Edited copy", translation: "Translation", remix: "Remix" };

/** What a person pastes into a Claude session to work on a video's source. The bracketed part is theirs. */
export const sourcePrompts = (id: string, title: string) => [
  {
    label: "Edit",
    text: `In VideosFactory, open the source ${id} of the video "${title}" (get_video_source) and change this: [what to change, and in which shot]. Save the result as a new version of the same source and register the new render.`,
  },
  {
    label: "Translate",
    text: `In VideosFactory, make a version of the video "${title}" in [language], starting from its source ${id} (get_video_source). Keep the pictures; redo the script, the voiceover and the on-screen text. Save it as a new source with made_from ${id} and relation translation.`,
  },
  {
    label: "Reuse",
    text: `In VideosFactory, make a new video about [topic] that reuses the code of "${title}" (source ${id}, get_video_source): keep [the characters / the format / the sets] and change the rest. Save it as a new source with made_from ${id} and relation remix.`,
  },
];
