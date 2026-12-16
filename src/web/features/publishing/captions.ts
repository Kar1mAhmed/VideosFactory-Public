// Caption errors for the platforms a video is about to be posted to. The rules are in
// shared/domain/captions.ts, so this screen, the save and the post agree.
import { captionProblems, type Captions } from "../../../../shared/domain/captions";
import type { Platform } from "../../../../shared/domain/platforms";
import { PLATFORM_LABELS } from "./labels";

/** Errors in the captions of the given platforms, as "YouTube: …" lines. */
export function captionErrors(captions: Captions, platforms: Platform[]): string[] {
  return platforms.flatMap((p) => {
    const c = captions[p];
    return c ? captionProblems(p, c).errors.map((e) => `${PLATFORM_LABELS[p]}: ${e}`) : [];
  });
}
