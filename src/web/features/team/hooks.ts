// Changing a person's profile photo: pick a picture (through a hidden FileInput the caller renders
// with `inputRef` and `onFile`), upload it, or remove the photo. The Team list shows the change at
// once; when it is your own photo, the session is read again so the sidebar shows it too.
import { useRef, type ChangeEvent } from "react";
import { AVATAR_MAX_BYTES, AVATAR_TYPES } from "../../../../shared/contracts/auth";
import type { AvatarView, TeamListView } from "../../../../shared/contracts/team";
import { useAction } from "../../lib/hooks";
import { setQueryData } from "../../lib/query";
import { useAuth } from "../auth";
import { TEAM_KEY, removeAvatar, uploadAvatar } from "./api";

/** The `accept` of a photo's file chooser. */
export const PHOTO_ACCEPT = AVATAR_TYPES.join(",");

export function usePhoto(person: { id: string; name: string }) {
  const { user, refresh } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const mine = person.id === user.id;
  const saved = async (r: AvatarView) => {
    setQueryData<TeamListView | undefined>(
      TEAM_KEY,
      (old) => old && { users: old.users.map((u) => (u.id === person.id ? { ...u, avatarUrl: r.avatarUrl } : u)) },
    );
    if (mine) await refresh();
  };
  const upload = useAction(
    async (file: File) => {
      if (file.size > AVATAR_MAX_BYTES) throw new Error("That picture is over 2 MB. Pick a smaller one.");
      await saved(await uploadAvatar(person.id, file));
    },
    { success: mine ? "Your photo is saved" : `${person.name}'s photo is saved` },
  );
  const remove = useAction(async () => saved(await removeAvatar(person.id)), { success: mine ? "Your photo is removed" : `${person.name}'s photo is removed` });
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // choosing the same file again still uploads it
    if (file) void upload.run(file);
  };
  return { inputRef, onFile, choose: () => inputRef.current?.click(), upload, remove, pending: upload.pending || remove.pending };
}
