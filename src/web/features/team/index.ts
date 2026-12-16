// The team feature's public surface: its page, the list of people (the Owner select of a
// project) and changing a profile photo (the account page). Everything else in features/team is private to it.
import { lazyModule } from "../../lib/lazy";

export const teamPageModule = lazyModule(() => import("./pages/TeamPage"));

export { TEAM_KEY, listTeam } from "./api";
export { PHOTO_ACCEPT, usePhoto } from "./hooks";
