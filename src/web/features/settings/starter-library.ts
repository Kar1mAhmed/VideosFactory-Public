// Installs the starter styles and skills, one item per request so no request runs long. Used by the
// first-run setup (features/auth) and the Styles page (features/styles).
import { installNextStarter } from "./api";

/** Returns how many items were installed; reports each one through `onProgress`. */
export async function installStarterLibrary(onProgress: (text: string) => void): Promise<number> {
  let installed = 0;
  for (let i = 0; i < 80; i++) {
    const r = await installNextStarter();
    if (r.installed) {
      installed += 1;
      onProgress(`Installed ${r.installed} (${r.total - r.remaining} of ${r.total})`);
    }
    if (r.done) break;
  }
  return installed;
}
