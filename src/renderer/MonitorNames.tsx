import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { monitorNames, type MonitorAlias } from "../shared/monitorAlias";
import type { DisplayTarget } from "../shared/monitor";
import { useSync } from "./useSync";

function useLocalNames() {
  const [items, setItems] = useState<MonitorAlias[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const { view } = useSync();
  // Names given on paired computers travel with the physical screen, so the Samsung named on the desktop is the
  // Samsung on the notebook too, until the notebook names it itself.
  const shared = useMemo(() => new Map(view.peers.flatMap((peer) => peer.state?.monitors.flatMap((item) => (item.alias ? [[item.physical, item.alias] as const] : [])) ?? [])), [view.peers]);
  const names = useMemo(() => monitorNames(items, shared), [items, shared]);
  async function load() {
    setStatus("loading");
    try {
      setItems(await window.api.listMonitorAliases());
      setStatus("ready");
    } catch {
      setStatus("failed");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function save(target: DisplayTarget, alias: string) {
    setItems(await window.api.saveMonitorAlias(target.id, target.name, alias));
  }
  return { ...names, status, load, save };
}
const Names = createContext<ReturnType<typeof useLocalNames> | null>(null);
export function MonitorNamesProvider({ children }: { children: ReactNode }) {
  return <Names.Provider value={useLocalNames()}>{children}</Names.Provider>;
}
export function useMonitorNames() {
  const names = useContext(Names);
  if (!names) throw new Error("Missing monitor names provider");
  return names;
}
