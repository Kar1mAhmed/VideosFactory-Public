// The tasks feature's public surface: its page and the sidebar's count of one's open tasks. Everything else in features/tasks is private to it.
import { lazyModule } from "../../lib/lazy";

export const tasksPageModule = lazyModule(() => import("./pages/TasksPage"));

export { useMyOpenTasks } from "./hooks";
