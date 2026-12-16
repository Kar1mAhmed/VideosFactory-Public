// Changing a component from its page. Every change shows at once and goes back, with a toast, if
// the server refuses it (Always use and retire are switches; the details dialog closes on success).
import { useCallback } from "react";
import type { ComponentDetailView, ComponentPatchInput, ComponentResponse } from "../../../../shared/contracts/components";
import { errorMessage } from "../../lib/http";
import { getQueryData, invalidate, optimisticUpdate, setQueryData } from "../../lib/query";
import { useToast } from "../../ui";
import { COMPONENTS_KEY, componentKey, saveComponent } from "./api";

/**
 * Returns `patch(detail, change, success)`: true when saved, false (after a toast) when refused.
 * `routeId` and `version` are what the page loaded the component by (its slug or id).
 */
export function useComponentPatch(routeId: string, version: string) {
  const toast = useToast();
  return useCallback(
    async (detail: ComponentDetailView, change: ComponentPatchInput, success: string): Promise<boolean> => {
      const id = detail.component.id;
      const key = componentKey(routeId, version);
      // The page may still show the version it had while another one loads: only the cache entry
      // that holds this very record is changed in place; anything else refreshes after the save.
      const cached = getQueryData<ComponentDetailView>(key);
      const inPlace = cached?.component.id === id && cached.shown.version === detail.shown.version;
      const save = () => saveComponent(id, change);
      try {
        if (inPlace) {
          const { component } = await optimisticUpdate<ComponentDetailView | undefined, ComponentResponse>(
            key,
            (old) => (old ? { ...old, component: { ...old.component, ...change } } : old),
            save,
            // Only the fields of this change go back, so another change made meanwhile stays.
            (cur) => {
              if (!cur) return cur;
              const was = Object.fromEntries(Object.keys(change).map((f) => [f, detail.component[f as keyof typeof detail.component]]));
              return { ...cur, component: { ...cur.component, ...was } };
            },
          );
          setQueryData<ComponentDetailView | undefined>(key, (old) => (old ? { ...old, component } : old));
        } else {
          await save();
        }
        // The project's list and other versions show the same component: refresh what is on screen.
        void invalidate(COMPONENTS_KEY);
        toast(success);
        return true;
      } catch (err) {
        toast(errorMessage(err, "Could not save."), { tone: "danger" });
        return false;
      }
    },
    [toast, routeId, version],
  );
}
