import { useEffect, useState } from "react";
import type { PreferenceView } from "../shared/api";

// Window behavior and the app's own shortcuts, as the main process keeps them.
export function usePreferenceView() {
  const [view, setView] = useState<PreferenceView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    window.api.getPreferences().then(
      (current) => live && setView(current),
      () => live && setFailed(true),
    );
    const off = window.api.onPreferences(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  async function run(request: Promise<PreferenceView>) {
    setFailed(false);
    try {
      setView(await request);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  return { view, failed, run };
}
export type PreferenceState = ReturnType<typeof usePreferenceView>;
