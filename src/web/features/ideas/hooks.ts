// Keeping the board and an idea's page in step, and status changes that show at once.
import type { IdeaDetail, IdeaListResponse, IdeaStatusInput, IdeaView } from "../../../../shared/contracts/ideas";
import { useAction } from "../../lib/hooks";
import { getQueryData, optimisticUpdate, setQueryData } from "../../lib/query";
import { useAuth } from "../auth";
import { IDEAS_KEY, changeIdeaStatus, ideaKey } from "./api";
import { STATUS_DONE, predictStatus } from "./labels";

/** Puts a fresh idea from the server in the cache: its page and, when the board is cached, its card. */
export function storeIdea(detail: IdeaDetail) {
  setQueryData(ideaKey(detail.idea.number), detail);
  if (getQueryData<IdeaListResponse>(IDEAS_KEY))
    setQueryData<IdeaListResponse>(IDEAS_KEY, (old) => ({ ideas: (old?.ideas ?? []).map((i) => (i.id === detail.idea.id ? detail.idea : i)) }));
}

/** The fields a status change sets (labels.ts, predictStatus): what its undo puts back. */
const statusFields = ({ status, assigneeId, assigneeName, claimedAt, closedAt, result, dropReason }: IdeaView) => ({
  status,
  assigneeId,
  assigneeName,
  claimedAt,
  closedAt,
  result,
  dropReason,
});

/**
 * Claim, release, done, drop, reopen: the idea's page shows the new status at once, the server's
 * answer replaces it, and a refusal puts the old status back with the server's message.
 */
export function useIdeaStatus(idea: IdeaView) {
  const { user } = useAuth();
  return useAction(
    async (input: IdeaStatusInput) => {
      const predicted = (current: IdeaView) => predictStatus(current, input, user, new Date().toISOString());
      const key = ideaKey(idea.number);
      const before = getQueryData<IdeaDetail>(key)?.idea ?? idea;
      const reply = await optimisticUpdate<IdeaDetail, IdeaDetail>(
        key,
        (old) => (old ? { ...old, idea: predicted(old.idea) } : { idea: predicted(idea), images: [], notes: [] }),
        () => changeIdeaStatus(idea.number, input),
        // Only the status fields go back; pictures or notes added meanwhile stay.
        (cur) => (cur ? { ...cur, idea: { ...cur.idea, ...statusFields(before) } } : { idea: before, images: [], notes: [] }),
      );
      storeIdea(reply);
      return input;
    },
    { success: (input) => (input.takeOver ? "It is yours now" : STATUS_DONE[input.action]) },
  );
}
