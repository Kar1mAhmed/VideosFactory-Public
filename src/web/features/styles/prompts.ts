// The chat openers for designing a new style and changing an existing one with Claude.

// The chat opener a person gives Claude to design a new style with them.
export function newStylePrompt(idea: string, closest: string) {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    "I want to add a new video style to the library. Design it with me, then save it.",
    "",
    `What I have in mind: ${idea.trim() || "(I will describe it when you ask)"}`,
    closest ? `Closest existing style: ${closest}. Use it as a reference for the level of detail, not as something to copy.` : "",
    "",
    "Work in this order:",
    "1. Call list_styles, then get_style on the closest existing style, so the new one follows the same package shape and does not repeat a look we already have.",
    "2. Ask me what you still need to know: the kind of topics, the language (English, Egyptian Arabic or both), whether it has characters, the mood, and any references I can share.",
    "3. Propose the style in chat: palette with a role for each colour, Latin and Arabic fonts, how things are drawn (outline, shadow, texture, depth), captions, motion, characters and sound.",
    "4. Make three sample frames at 9:16 (a hook frame, a middle frame, a closing frame), rendered in Remotion, and show them to me. Do not save anything yet.",
    "5. Change the proposal and the frames until I say I approve.",
    "6. After I approve: call create_style with the full tokens and the four guides (style guide, characters, motion, sound), then upload the three approved frames right away with the curl command its reply gives, as examples, each with a caption that says what it shows and which rule it demonstrates.",
    "7. The style is not usable until it has three example frames: no project can pick it before then. Do not stop while an upload reply says frames are still missing (get_style_upload_link gives a fresh link).",
    "8. Tell me the style's name so I can review it in the dashboard under Styles.",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
}

// The chat opener for changing an existing style with Claude.
export function editStylePrompt(style: { id: string; name: string; version: number; project: string | null }, change: string) {
  return [
    "Connect to the videos-factory MCP server and call get_started.",
    "",
    "I want to change a video style. Work on it with me, then save it.",
    "",
    `Style: ${style.name}`,
    `Style id: ${style.id}`,
    `Version now: ${style.version}`,
    style.project
      ? `It is the private style of the project "${style.project}", so the change affects only that project.`
      : "It is a library style. Projects that already use it keep their own copy; new projects get the new version.",
    "",
    `What I want changed: ${change.trim() || "(I will describe it when you ask)"}`,
    "",
    "Work in this order:",
    "1. Call get_style with the style id above and read the whole package: tokens, guides, example frames and components.",
    "2. Tell me which parts of the package the change touches and show each one as before and after. If what I asked for is unclear, ask before going further.",
    "3. If the change can be seen (colours, fonts, how things are drawn, characters, captions, motion), make one or two sample frames at 9:16 that show it and show them to me. Do not save anything yet.",
    "4. Adjust until I say I approve.",
    "5. Save with update_style using the style id above. Send only the parts that change, and write a note that says what changed and why.",
    "6. Keep the package in agreement with itself: if a token changes, update every guide that mentions the old value, and tell me which example frames no longer match.",
    "7. If I approved new sample frames, attach them with add_style_asset, each with a caption that says what it shows and which rule it demonstrates.",
    "8. Tell me the new version number and list what changed. I can review it in the dashboard and restore an older version from History.",
    "",
    "Change only what I asked for. Do not restyle anything else.",
  ].join("\n");
}
