// What Claude is told about the image library: the rule written into get_started and every brief,
// the library summary, one line per image, and what to do when an image's link no longer works.
import type { ImageKind, ImageView } from "../../../../shared/contracts/images";
import type { Env } from "../../platform/env";
import { listImages } from "./images.service";

/** What a session does when an image cannot be downloaded from its link: written into get_images. */
export const IMAGE_FALLBACK =
  "If the link fails, or there is none: search the web with the image's search terms (or its subject), free-licensed sources first (Wikimedia Commons, Openverse, Flickr's Creative Commons), and take the same picture or a similar one that shows the same thing. It does not have to be the exact file. Record what you found with `update_image` (`file_url`, `source_url`, licence and rights) so the next session gets the working link. If nothing close exists, use another real image or a video clip that tells the same thing, or draw it, as the Real images and clips skill says.";

const IMAGE_RULE =
  "Some moments need the real thing, not a drawing: when a video is about one specific, named thing (this building, this yacht, this watch), the viewer wants to see it. Whether a shot uses a real image, a drawn version, or both is a judgement made from the script, the style and the project's instructions, by the Real images and clips skill; there is no fixed count. The same goes for a company or brand the script names: its real logo says more than a made-up sign. Look in the VideosFactory image library first with `search_images`, and get the ones you pick with `get_images`. The library stores no files: each image is a record of its file link, the page that states its licence, and the search terms that find it. `get_images` gives the link to download; when a link has died, find the same picture or a similar one with its search terms and carry on, an exact match is not needed. Search outside (free-licensed sources first, as the skill lists them) when the library has nothing that fits, and record what you use with `add_image`: the direct file link, the source page, the words you searched with, author, licence, credit line and how sure the rights are, so the next video can find it again. Never upload the picture anywhere. Never use an image without recording where it came from, never pass off a render or a generated picture as a photograph of the real thing, and never redraw or alter a logo. Blend every image the way the project's style says under Photographs. Short video clips from the internet follow the same skill (its Video clips section: licensed sources only, 2 to 8 s, original audio muted by default, link and search terms recorded in the video, never the file); the library has no clip records yet, so `add_image` is for pictures only. Pass the slugs of the images a video used to `add_video`.";

export async function imageLibrarySection(env: Env): Promise<string> {
  const images = await listImages(env);
  const n = (kind: ImageKind) => images.filter((i) => i.kind === kind).length;
  const subjects = [...new Set(images.filter((i) => i.kind === "photo" && i.subject).map((i) => i.subject))];
  const logos = [...new Set(images.filter((i) => i.kind === "logo").map((i) => i.subject || i.name))];
  return [
    "## Image library",
    IMAGE_RULE,
    `- Photographs: ${n("photo")}${subjects.length ? `. Subjects: ${subjects.slice(0, 40).join("; ")}${subjects.length > 40 ? "; …" : ""}` : ""}\n- Logos: ${n("logo")}${logos.length ? `. Of: ${logos.slice(0, 60).join("; ")}${logos.length > 60 ? "; …" : ""}` : ""}\n- Textures: ${n("texture")}`,
  ].join("\n\n");
}

export const imageLine = (i: ImageView) =>
  `- \`${i.slug}\` **${i.name}** (${i.kind}${i.subject ? `, shows ${i.subject}` : ""}${i.width && i.height ? `, ${i.width}×${i.height}` : ""}, rights: ${i.rights}${i.fileUrl ? "" : ", no file link: find it by its search terms"}): ${i.description || "no description"}${i.searchTerms ? ` Search terms: ${i.searchTerms}.` : ""}${i.license ? ` Licence: ${i.license}.` : ""}${i.credit ? ` Credit: ${i.credit}.` : ""}${i.notes ? ` Notes: ${i.notes}` : ""}`;
