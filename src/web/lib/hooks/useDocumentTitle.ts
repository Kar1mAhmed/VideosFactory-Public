// Sets the browser tab title to "<title> | VideosFactory" while the component is shown.
import { useEffect } from "react";

export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} | VideosFactory`;
  }, [title]);
}
