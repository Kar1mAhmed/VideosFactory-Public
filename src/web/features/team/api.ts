// The team feature's calls: the people who can sign in, invite and reset links, roles, access and photos.
import type { OkView } from "../../../../shared/contracts/auth";
import type {
  AvatarView,
  InviteLinkView,
  NewCreatorInput,
  NewCreatorView,
  NewUserInput,
  NewUserView,
  TeamListView,
  UserUpdateInput,
} from "../../../../shared/contracts/team";
import { request, sendFile } from "../../lib/http";

export const TEAM_KEY = "/users";

export const listTeam = () => request<TeamListView>("GET", TEAM_KEY);
export const addPerson = (input: NewUserInput) => request<NewUserView>("POST", TEAM_KEY, input);
export const addCreator = (input: NewCreatorInput) => request<NewCreatorView>("POST", "/creators", input);
export const setCreatorPassword = (id: string, password: string) => request<OkView>("POST", `/users/${id}/password`, { password });
/** Turns Claude (their own tokens and the MCP server) on or off for a creator. */
export const setClaudeAccess = (id: string, on: boolean) => request<OkView>("PUT", `/users/${id}/claude-access`, { on });
export const newInviteLink = (id: string) => request<InviteLinkView>("POST", `/users/${id}/invite`);
export const updatePerson = (id: string, input: UserUpdateInput) => request<OkView>("PATCH", `/users/${id}`, input);
export const uploadAvatar = (id: string, file: File) => sendFile<AvatarView>(`/users/${id}/avatar`, file);
export const removeAvatar = (id: string) => request<AvatarView>("DELETE", `/users/${id}/avatar`);
