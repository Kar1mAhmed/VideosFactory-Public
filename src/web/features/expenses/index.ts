// The expenses feature's public surface: its page. Everything else in features/expenses is private to it.
import { lazyModule } from "../../lib/lazy";

export const expensesPageModule = lazyModule(() => import("./pages/ExpensesPage"));
