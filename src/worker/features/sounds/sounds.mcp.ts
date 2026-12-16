// MCP tools of sounds: the sound library: browse, search, overview, describe, download and add sounds. Listed in mcp/registry.ts.
// The tools read their arguments, call the sound services and write Markdown.
import type { SoundKind, SoundView } from "../../../../shared/contracts/sounds";
import { S, obj } from "../../mcp/schema";
import type { Args, Tool } from "../../mcp/types";
import { fail } from "../../platform/errors";
import { lengthWithSeconds } from "../../platform/format";
import { text } from "../../platform/validate";
import { type SoundSearch, searchSounds } from "./search.service";
import { soundFileName } from "./sounds.files";
import { SOUND_RULE } from "./sounds.markdown";
import { pageSounds, registerSound, reviseSound, soundLink, soundVocabulary, takeSounds } from "./sounds.service";
import { soundView } from "./sounds.view";

const soundFacts = (s: SoundView) =>
  [
    lengthWithSeconds(s.durationMs),
    s.isLoop ? "loops" : "",
    s.loudnessLufs != null ? `${s.loudnessLufs} LUFS` : "",
    s.peakOffsetMs != null && s.kind === "sfx" ? `peak at ${s.peakOffsetMs} ms` : "",
    s.risk !== "safe" ? `${s.risk}${s.riskNote ? `: ${s.riskNote}` : ""}` : "",
  ]
    .filter(Boolean)
    .join(", ");
const soundLine = (s: SoundView) =>
  `- \`${s.slug}\` **${s.name}** (${s.kind === "music" ? "music" : "effect"}, ${s.category || "uncategorised"}, ${soundFacts(s)}): ${s.description || "no description"}${s.useFor ? ` Use for: ${s.useFor}.` : ""}${s.tags.length ? ` Tags: ${s.tags.join(", ")}.` : ""}${s.notes ? ` Notes: ${s.notes}` : ""}${s.credit ? ` Credit: ${s.credit}.` : ""}`;

// list_sounds without a query or category stops here; deeper pages cost more than a search.
const MAX_BROWSE_OFFSET = 400;

export const soundTools: Tool[] = [
  {
    name: "list_sounds",
    description:
      "Browse one category or mood of the sound library, a page at a time: each sound with its length, description, use, tags and notes. The library holds over ten thousand sounds: never page through all of it. To find the sound for a moment use `search_sounds`; use this only to look over one `category` (or a `query`) when a search was not enough. " +
      SOUND_RULE,
    inputSchema: obj({
      kind: { type: "string", enum: ["sfx", "music"], description: "Only sound effects or only music. Leave out for both." },
      query: S('Words that must all appear in the name, aliases, use, tags, category or description, e.g. "whoosh short"'),
      category: S("Only one category (sound effects) or mood (music), exactly as sound_library_overview lists it"),
      limit: { type: "number", description: "Sounds per page, 1 to 100. Default 40." },
      offset: { type: "number", description: "Skip this many sounds, to read the next page" },
    }),
    run: async (env, a) => {
      const limit = Math.min(Math.max(typeof a.limit === "number" ? Math.round(a.limit) : 40, 1), 100);
      const offset = Math.max(typeof a.offset === "number" ? Math.round(a.offset) : 0, 0);
      const query = text(a.query, 100);
      const category = text(a.category, 40);
      // Every page re-reads the pages before it, so deep paging through the whole library is refused.
      if (offset >= MAX_BROWSE_OFFSET && !query && !category)
        return `The library is too large to read page by page. Find sounds with \`search_sounds\` (several cues in one call with \`searches\`), or browse one \`category\` from \`sound_library_overview\`.`;
      const { rows, total } = await pageSounds(env, {
        kind: a.kind === "sfx" || a.kind === "music" ? (a.kind as SoundKind) : undefined,
        query,
        category,
        withFileOnly: true,
        limit,
        offset,
        count: false,
      });
      const sounds = rows.map(soundView);
      if (!sounds.length)
        return offset
          ? "This page is past the end of the matching sounds."
          : "Nothing in the sound library matches. Try fewer words, or read `sound_library_overview` for the categories.";
      const line = (s: (typeof sounds)[number]) =>
        `- \`${s.slug}\` **${s.name}** (${soundFacts(s)}): ${s.description || "no description"}${s.useFor ? ` Use for: ${s.useFor}.` : ""}${s.tags.length ? ` Tags: ${s.tags.join(", ")}.` : ""}${s.notes ? ` Notes: ${s.notes}` : ""}${s.credit ? ` Credit: ${s.credit}.` : ""}`;
      const out: string[] = [`Sounds ${offset + 1} to ${offset + sounds.length}.`];
      for (const kind of ["sfx", "music"] as SoundKind[]) {
        const of = sounds.filter((s) => s.kind === kind);
        if (!of.length) continue;
        out.push(`## ${kind === "sfx" ? "Sound effects" : "Music"} (${of.length})`);
        for (const cat of [...new Set(of.map((s) => s.category || "Uncategorised"))])
          out.push(
            `### ${cat}\n\n${of
              .filter((s) => (s.category || "Uncategorised") === cat)
              .map(line)
              .join("\n")}`,
          );
      }
      if (offset + sounds.length < total) out.push(`More follow: call again with \`offset: ${offset + sounds.length}\`, or narrow with \`query\`.`);
      out.push("Download the ones you pick with `get_sounds`.");
      return out.join("\n\n");
    },
  },
  {
    name: "search_sounds",
    description:
      "Search the sound library for what a moment needs, ranked by how well each sound fits. Use it instead of generating a sound: describe the moment in a few words and it looks in names, tags, categories, descriptions and notes, and understands near-synonyms (whoosh, swish, transition; hit, boom, impact; funny, cartoon, comedy). Pass `searches` to look for every cue of a video in one call: do that rather than one call per cue, and do not repeat a search you already ran. Narrow with `kind`, `tags_any`, `tags_all`, `category`, `min_seconds`, `max_seconds` and `loop`. When a search finds nothing it returns the closest sounds and the tags that exist, so try other words before deciding the library has nothing.",
    inputSchema: obj({
      query: S('What the moment needs, e.g. "soft transition between paper scenes" or "funny fail"'),
      searches: {
        type: "array",
        maxItems: 20,
        description:
          "Several searches in one call, one per cue. Each item takes the same fields as the top level; top-level fields are the defaults for every item.",
        items: {
          type: "object",
          properties: {
            label: S("Your name for the cue, echoed back"),
            query: S("What this cue needs"),
            kind: { type: "string", enum: ["sfx", "music"] },
            tags_any: { type: "array", items: { type: "string" } },
            tags_all: { type: "array", items: { type: "string" } },
            category: S("Category or mood"),
            min_seconds: { type: "number" },
            max_seconds: { type: "number" },
            loop: { type: "boolean" },
            limit: { type: "number" },
          },
        },
      },
      kind: { type: "string", enum: ["sfx", "music"], description: "Only sound effects or only music" },
      tags_any: { type: "array", items: { type: "string" }, description: "Keep sounds that have at least one of these tags" },
      tags_all: { type: "array", items: { type: "string" }, description: "Keep sounds that have every one of these tags" },
      category: S("Only this category (sound effects) or mood (music), exactly as sound_library_overview lists it"),
      min_seconds: { type: "number", description: "Shortest acceptable length" },
      max_seconds: { type: "number", description: "Longest acceptable length" },
      loop: { type: "boolean", description: "True for beds and ambiences made to loop, false for one-shots" },
      source: S('Only sounds from this source, e.g. "ElevenLabs" or "Pixabay"'),
      sort: {
        type: "string",
        enum: ["relevance", "name", "shortest", "longest", "newest", "most_used"],
        description: "Default: relevance when there is a query, otherwise library order",
      },
      limit: { type: "number", description: "Results per search, 1 to 60. Default 8." },
      include_risky: {
        type: "boolean",
        description:
          "Also return sounds flagged risky (brand or trademark sounds, unclear rights). Default false: never put a risky sound in a video without the user's say-so.",
      },
      include_credit: { type: "boolean", description: "Also return sounds whose licence needs a credit line. Default false." },
    }),
    run: async (env, a) => {
      const strings = (v: unknown) => (Array.isArray(v) ? v.map((t) => text(t, 30)).filter(Boolean) : undefined);
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
      const pick = (item: Args, key: string) => (item[key] !== undefined ? item[key] : a[key]);
      const one = async (item: Args) => {
        const kind = pick(item, "kind");
        const sort = text(pick(item, "sort"), 20) as SoundSearch["sort"];
        const opts: SoundSearch = {
          kind: kind === "sfx" || kind === "music" ? kind : undefined,
          query: text(item.query, 200),
          tagsAny: strings(pick(item, "tags_any")),
          tagsAll: strings(pick(item, "tags_all")),
          category: text(pick(item, "category"), 40),
          minSeconds: num(pick(item, "min_seconds")),
          maxSeconds: num(pick(item, "max_seconds")),
          loop: typeof pick(item, "loop") === "boolean" ? (pick(item, "loop") as boolean) : null,
          source: text(pick(item, "source"), 80),
          sort: sort || undefined,
          limit: num(pick(item, "limit")) ?? 8,
          includeRisky: a.include_risky === true,
          includeCredit: a.include_credit === true,
          count: false,
        };
        const found = await searchSounds(env, opts);
        const title = text(item.label, 80) || opts.query || "All sounds that pass the filters";
        if (!found.hits.length) {
          // Nothing passed: drop the filters and show what is nearest, so the next try is informed.
          const near = await searchSounds(env, {
            query: opts.query,
            kind: opts.kind,
            limit: 4,
            includeRisky: opts.includeRisky,
            includeCredit: opts.includeCredit,
            count: false,
          });
          const vocab = await soundVocabulary(env);
          const part = opts.kind === "music" ? vocab.music : vocab.sfx;
          return [
            `### ${title}\n\nNo sound passes this search.`,
            near.hits.length
              ? `Closest without the filters:\n${near.hits.map((h) => soundLine(soundView(h.row))).join("\n")}`
              : "No sound matches these words even without the filters.",
            `Tags in use: ${
              part.tags
                .slice(0, 40)
                .map(([t]) => t)
                .join(", ") || "none"
            }.\nCategories: ${part.categories.map(([c]) => c).join(", ") || "none"}.`,
          ].join("\n\n");
        }
        const top = found.hits[0].score;
        return `### ${title}\n\n${found.hits
          .map(
            (h) =>
              `${soundLine(soundView(h.row))}${opts.query ? ` _(${top > 0 && h.score >= top * 0.75 ? "strong" : h.score >= top * 0.4 ? "fair" : "weak"} match on: ${h.matched.join(", ")})_` : ""}`,
          )
          .join("\n")}${found.more ? "\n\nMore sounds pass this search. Narrow it with more exact words or filters rather than raising `limit`." : ""}`;
      };
      const searches = Array.isArray(a.searches) && a.searches.length ? (a.searches as Args[]).slice(0, 20) : [a];
      const parts: string[] = [];
      for (const s of searches) parts.push(await one(s && typeof s === "object" ? s : {}));
      parts.push("Download the ones you pick with `get_sounds`. If a result is close but its description or tags are wrong, fix them with `update_sound`.");
      return parts.join("\n\n");
    },
  },
  {
    name: "sound_library_overview",
    description:
      "What the sound library holds and the words it is described with: counts, every category and mood, every tag with how many sounds carry it, and the sources. Read it once before searching so your searches use words that exist, and before adding a sound so you reuse existing categories and tags.",
    inputSchema: obj({}),
    run: async (env) => {
      const v = await soundVocabulary(env);
      const list = (items: [string, number][]) => items.map(([t, n]) => `${t} (${n})`).join(", ") || "none";
      return [
        "# Sound library overview",
        SOUND_RULE,
        `## Sound effects: ${v.sfx.count}\n\n- Categories: ${list(v.sfx.categories)}\n- Made to loop: ${v.sfx.loops}\n- Tags: ${list(v.sfx.tags)}`,
        `## Music: ${v.music.count}\n\n- Moods: ${list(v.music.categories)}\n- Made to loop: ${v.music.loops}\n- Tags: ${list(v.music.tags)}`,
        `## Sources\n\n${list(v.sources)}`,
        "Find every cue in one `search_sounds` call with `searches`, download with `get_sounds`. No need to read this overview again in this session.",
      ].join("\n\n");
    },
  },
  {
    name: "update_sound",
    description:
      "Improve how a sound in the library is described: its name, description, category, tags, mixing notes, loop flag, length, loudness, source and licence. Use it when you find a sound that is hard to search for, wrongly tagged, or when you learn something worth recording after using it (where the peak lands, a good gain). It cannot replace the audio file.",
    inputSchema: obj(
      {
        sound: S("Sound slug or id"),
        name: S("New name"),
        description: S("What it sounds like and when to use it"),
        category: S("Category (sound effect) or mood (music)"),
        tags: { type: "array", items: { type: "string" }, description: "Replaces the whole tag list" },
        add_tags: { type: "array", items: { type: "string" }, description: "Tags to add to the current list" },
        remove_tags: { type: "array", items: { type: "string" }, description: "Tags to take off the current list" },
        notes: S("Mixing notes. Replaces the current notes, so include what should stay."),
        loop: { type: "boolean" },
        duration_ms: { type: "number" },
        loudness_lufs: { type: "number" },
        source: S("Where it came from"),
        source_url: S("Page it came from"),
        license: S("Licence"),
        credit: S("Artist or credit line"),
      },
      ["sound"],
    ),
    run: async (env, a, actor) => {
      const changes: Record<string, unknown> = {};
      const map: Record<string, string> = {
        name: "name",
        description: "description",
        category: "category",
        notes: "notes",
        loop: "isLoop",
        duration_ms: "durationMs",
        loudness_lufs: "loudnessLufs",
        source: "source",
        source_url: "sourceUrl",
        license: "license",
        credit: "credit",
      };
      for (const [from, to] of Object.entries(map)) if (a[from] !== undefined) changes[to] = a[from];
      const saved = await reviseSound(env, text(a.sound, 100), { ...changes, tags: a.tags, addTags: a.add_tags, removeTags: a.remove_tags }, actor);
      return `Saved \`${saved.slug}\`.\n\n${soundLine(soundView(saved))}`;
    },
  },
  {
    name: "get_sounds",
    description:
      "Get download links for sounds from the library, by slug. Returns one curl command per file; the links work for two hours. Ask only for the sounds you are going to use: each call is counted as a use.",
    inputSchema: obj({ sounds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 40, description: "Sound slugs from list_sounds" } }, [
      "sounds",
    ]),
    run: async (env, a, actor) => {
      const wanted = Array.isArray(a.sounds) ? [...new Set(a.sounds.map((s) => text(s, 100)).filter(Boolean))].slice(0, 40) : [];
      if (!wanted.length) throw fail(400, "Name at least one sound.");
      const origin = actor.origin ?? "";
      const out: string[] = [];
      for (const { wanted: w, row } of await takeSounds(env, wanted)) {
        if (!row || !row.file_key) {
          out.push(`- \`${w}\`: not in the library${row ? " yet (its file was never uploaded)" : ""}.`);
          continue;
        }
        const url = await soundLink(env, origin, "get", row.id);
        out.push(
          `### ${row.name} (\`${row.slug}\`)\n\n${row.kind === "music" ? "Music" : "Sound effect"}, ${lengthWithSeconds(row.duration_ms)}${row.is_loop ? ", loops" : ""}${row.loudness_lufs != null ? `, ${row.loudness_lufs} LUFS` : ""}. ${row.description}${row.notes ? `\n\nNotes: ${row.notes}` : ""}${row.license ? `\n\nLicence: ${row.license}${row.credit ? `. Credit: ${row.credit}` : ""}` : ""}\n\n\`\`\`bash\ncurl -fsSL -o "${soundFileName(row)}" "${url}"\n\`\`\``,
        );
      }
      return out.join("\n\n");
    },
  },
  {
    name: "add_sound",
    description:
      "Add a new sound effect or music track to the library, after you made or sourced one because nothing in the library fit. Describe it well: the description is how the next session finds it. Returns a curl command that uploads the file; the sound appears in the library once the upload succeeds.",
    inputSchema: obj(
      {
        kind: { type: "string", enum: ["sfx", "music"] },
        name: S('Short name, e.g. "Soft paper swish"'),
        description: S("What it sounds like and when to use it, in one or two sentences"),
        category: S(
          "Category for a sound effect (e.g. Whoosh, Impact, Ambience, Character) or mood for music (e.g. Playful, Tense). Reuse a category from list_sounds when one fits.",
        ),
        tags: { type: "array", items: { type: "string" }, description: "A few search words" },
        duration_ms: { type: "number", description: "Length in milliseconds (measure with ffprobe)" },
        loudness_lufs: { type: "number", description: "Integrated loudness in LUFS, if measured" },
        loop: { type: "boolean", description: "True if it is made to loop (a bed or ambience)" },
        source: S('Where it came from, e.g. "ElevenLabs sound effects", "Freesound"'),
        source_url: S("Page it was downloaded from, if any"),
        license: S('Licence, e.g. "ElevenLabs generated, commercial use" or "CC0"'),
        credit: S("Artist or credit line, if the licence asks for one"),
        notes: S("Mixing notes: where the peak lands, the prompt that generated it, a suggested gain"),
      },
      ["kind", "name", "description", "source", "license"],
    ),
    run: async (env, a, actor) => {
      const row = await registerSound(
        env,
        {
          kind: a.kind,
          name: a.name,
          description: a.description,
          category: a.category,
          tags: a.tags,
          durationMs: a.duration_ms,
          loudnessLufs: a.loudness_lufs,
          isLoop: a.loop,
          source: a.source,
          sourceUrl: a.source_url,
          license: a.license,
          credit: a.credit,
          notes: a.notes,
        },
        actor,
      );
      const url = await soundLink(env, actor.origin ?? "", "put", row.id);
      return `Registered \`${row.slug}\`. Now upload the file (MP3, WAV, OGG, M4A, AAC or FLAC, up to 30 MB). Set the content type to match the file:\n\n\`\`\`bash\ncurl -fsS -X PUT -H "Content-Type: audio/mpeg" --data-binary @"path/to/file.mp3" "${url}"\n\`\`\`\n\nThe link works for two hours and takes one upload.`;
    },
  },
];
