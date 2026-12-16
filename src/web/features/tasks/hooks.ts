// The number of open tasks assigned to the signed-in person, for the sidebar and More. It refreshes
// when the window regains focus and after any task change (MY_TASKS_KEY sits under TASKS_KEY).
import { useQuery } from "../../lib/query";
import { useIsCreator } from "../auth";
import { MY_TASKS_KEY, myTasks } from "./api";

export function useMyOpenTasks(): number {
  // Creators have no tasks (the Worker refuses them the tasks routes), so they never ask.
  const creator = useIsCreator();
  return useQuery(creator ? null : MY_TASKS_KEY, myTasks, { staleTime: 30_000 }).data?.open ?? 0;
}
