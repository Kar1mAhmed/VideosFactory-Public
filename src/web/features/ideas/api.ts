// The ideas feature's calls: the board, one idea with its pictures and thread, status changes,
// notes, pictures. A picture is first stored under its hash (POST /images/upload), then attached to
// the idea by its key.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { IdeaCreateInput, IdeaDetail, IdeaImageInput, IdeaListResponse, IdeaStatusInput, IdeaUpdateInput } from "../../../../shared/contracts/ideas";
import type { StoredImage } from "../../../../shared/contracts/images";
import { request, sendFile } from "../../lib/http";
import { imageSize, shrinkImage } from "./picture-file";

export const IDEAS_KEY = "/ideas";
export const ideaKey = (number: number | string) => `/ideas/${number}`;
/** The URL that serves one of an idea's pictures. */
export const ideaImageUrl = (imageId: string) => `/api/idea-images/${imageId}`;

export const listIdeas = () => request<IdeaListResponse>("GET", IDEAS_KEY);
export const getIdea = (number: number | string) => request<IdeaDetail>("GET", ideaKey(number));
export const createIdea = (input: IdeaCreateInput) => request<IdeaDetail>("POST", IDEAS_KEY, input);
export const updateIdea = (number: number, input: IdeaUpdateInput) => request<IdeaDetail>("PATCH", ideaKey(number), input);
export const changeIdeaStatus = (number: number, input: IdeaStatusInput) => request<IdeaDetail>("POST", `${ideaKey(number)}/status`, input);
export const addIdeaNote = (number: number, body: string) => request<IdeaDetail>("POST", `${ideaKey(number)}/notes`, { body });
export const addIdeaImage = (number: number, input: IdeaImageInput) => request<IdeaDetail>("POST", `${ideaKey(number)}/images`, input);
export const removeIdeaImage = (number: number, imageId: string) => request<IdeaDetail>("DELETE", `${ideaKey(number)}/images/${imageId}`);
export const deleteIdea = (number: number) => request<OkResponse>("DELETE", ideaKey(number));

/** Optimises a picture in the browser and stores it in the image store; returns what attaches it to an idea. */
export async function uploadIdeaPicture(picked: File): Promise<IdeaImageInput> {
  const file = await shrinkImage(picked);
  const { key } = await sendFile<StoredImage>("/images/upload", file, { fallbackType: "image/jpeg" });
  const size = await imageSize(file);
  return { key, width: size?.width, height: size?.height };
}
