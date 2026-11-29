import { useEffect, useState } from "react";
import { emptySyncView, type SyncView } from "../shared/sync";

// DeskSwitch Sync as the main process reports it, with the actions the Settings section offers.
export function useSync() {
  const [view, setView] = useState<SyncView>(emptySyncView);
  useEffect(() => {
    let live = true;
    window.api.getSyncView().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onSyncView(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  const act = (request: Promise<SyncView>) => void request.then(setView, () => {});
  return {
    view,
    setEnabled: (enabled: boolean) => act(window.api.setSyncEnabled(enabled)),
    pair: (deviceId: string) => act(window.api.startPairing(deviceId)),
    answer: (accept: boolean) => act(window.api.answerPairing(accept)),
    unpair: (peerId: string) => act(window.api.unpairComputer(peerId)),
    /** Resolves false when the name was refused or could not be saved. */
    rename: (name: string) =>
      window.api.renameComputer(name).then(
        (next) => {
          setView(next);
          return true;
        },
        () => false,
      ),
  };
}
export type Sync = ReturnType<typeof useSync>;
