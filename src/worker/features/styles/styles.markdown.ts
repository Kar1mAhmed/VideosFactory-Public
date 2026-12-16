// One style as a Markdown document a Claude session works from (get_style and the production
// brief). Kept with styles so the style tools do not depend on the brief feature.
import { buildStyleContract, buildThemeModule, type StylePackage } from "../../../../shared/domain/style";
import type { LoadedStyle } from "./styles.types";

export function styleMarkdown(loaded: LoadedStyle): string {
  const { style, version } = loaded;
  const pkg: StylePackage = loaded.package;
  const out: string[] = [];
  out.push(`## Style: ${style.name} (version ${version})`);
  out.push(
    `Style id: \`${style.id}\` · scope: ${style.scope}${style.origin_style_id ? ` · copied from library style \`${style.origin_style_id}\` v${style.origin_version}` : ""}`,
  );
  if (style.summary) out.push(style.summary);
  if (pkg.tokens.identity.tagline) out.push(`> ${pkg.tokens.identity.tagline}`);

  out.push("### Style contract (binding on every video)");
  out.push(buildStyleContract(pkg.tokens));

  out.push("### Tokens");
  out.push("```json\n" + JSON.stringify(pkg.tokens, null, 2) + "\n```");

  out.push("### Theme module");
  out.push("Save this as the video's `theme.ts` and import colours and values from it. Never retype a hex value or a font name in scene code.");
  out.push("```ts\n" + buildThemeModule(style.name, pkg.tokens) + "```");

  for (const doc of pkg.docs) {
    if (!doc.body.trim()) continue;
    out.push(`### Guide: ${doc.title}`);
    out.push(doc.body.trim());
  }

  if (pkg.assets.length) {
    out.push("### Example frames and references");
    out.push(`Look at these before designing a shot: call \`get_style_asset\` with style \`${style.id}\` and the asset id.`);
    out.push(pkg.assets.map((a) => `- \`${a.id}\` (${a.kind}, ${a.contentType}): ${a.caption || "no caption"}`).join("\n"));
  }

  if (pkg.components.length) {
    out.push("### Older component notes");
    out.push(
      "Pieces noted before components were stored. The code is in the renderer repository at these paths, or in the source package of the video it was built for; none of it can be fetched as a component yet. When you take one of them for a video, lift it into a component (Components skill) so the next session can fetch it.",
    );
    out.push(pkg.components.map((c) => `- ${c.kind}: **${c.name}** \`${c.path}\`${c.notes ? `: ${c.notes}` : ""}`).join("\n"));
  }
  return out.join("\n\n");
}
