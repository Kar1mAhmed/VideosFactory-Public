// The voice feature's public surface: a project's Voice tab, starting a voiceover on the team's
// voice models, and which voice service a project uses. Everything else in features/voice is
// private to it.
import { lazyModule } from "../../lib/lazy";

export const voiceTabModule = lazyModule(() => import("./components/VoiceTab"));

export { GenerateVoiceoverDialog } from "./components/GenerateVoiceoverDialog";
export { usesLocalVoice } from "./labels";
