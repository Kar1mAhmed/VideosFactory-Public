// The account feature's public surface: what app/ and other features may import. Everything else in
// features/account is private to it.
import { lazyModule } from "../../lib/lazy";

export const accountPagesModule = lazyModule(() => import("./pages"));

export { AppearanceSection } from "./components/AppearanceSection";
