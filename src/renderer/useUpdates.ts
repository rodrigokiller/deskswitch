import { useEffect, useState } from "react";
import type { UpdateStatus } from "../shared/update";

// The updater's state as the main process reports it; a development build always reads "off".
export function useUpdates() {
  const [status, setStatus] = useState<UpdateStatus>({ state: "off" });
  useEffect(() => {
    let live = true;
    window.api.getUpdateStatus().then(
      (current) => live && setStatus(current),
      () => {},
    );
    const off = window.api.onUpdateStatus(setStatus);
    return () => {
      live = false;
      off();
    };
  }, []);
  return {
    status,
    check: () => void window.api.checkForUpdates().then(setStatus, () => {}),
    install: () => void window.api.installUpdate().catch(() => {}),
  };
}
export type Updates = ReturnType<typeof useUpdates>;
