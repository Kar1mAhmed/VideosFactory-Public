// The quiet zone at the end of a library style's page: take the style out of the library.
import { useNavigate } from "react-router-dom";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { useAction } from "../../../lib/hooks";
import { getQueryData, setQueryData } from "../../../lib/query";
import { Button, useConfirm } from "../../../ui";
import { archiveStyle, STYLES_KEY } from "../api";

export interface RemoveFromLibraryProps {
  style: { id: string; name: string };
}

export function RemoveFromLibrary({ style }: RemoveFromLibraryProps) {
  const nav = useNavigate();
  const confirm = useConfirm();
  const remove = useAction(() => archiveStyle(style.id), {
    success: "Removed from the library",
    onSuccess: () => {
      if (getQueryData<StyleListItem[]>(STYLES_KEY)) setQueryData<StyleListItem[]>(STYLES_KEY, (list = []) => list.filter((s) => s.id !== style.id));
      nav("/styles");
    },
  });
  const ask = async () => {
    if (await confirm("Remove from library", `"${style.name}" will no longer be offered to new projects. Projects that already use it keep their copy.`))
      void remove.run();
  };
  return (
    <div className="quiet-zone">
      <div>
        <strong>Remove this style from the library</strong>
        <p className="small muted">Projects that already use it keep their own copy. New projects can no longer pick it.</p>
      </div>
      <Button variant="danger" size="sm" pending={remove.pending} onClick={() => void ask()}>
        Remove from library
      </Button>
    </div>
  );
}
