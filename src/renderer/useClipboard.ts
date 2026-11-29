import { useEffect, useState } from "react";
import { emptyClipboardView, type ClipboardView } from "../shared/clipboard";

export function useClipboard() {
  const [view, setView] = useState<ClipboardView>(emptyClipboardView);
  useEffect(() => {
    let live = true;
    window.api.getClipboard().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onClipboard(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  return { view, setView };
}
