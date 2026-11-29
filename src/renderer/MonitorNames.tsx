import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { monitorNames, type MonitorAlias } from "../shared/monitorAlias";
import type { DisplayTarget } from "../shared/monitor";

function useLocalNames() {
  const [items, setItems] = useState<MonitorAlias[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const names = useMemo(() => monitorNames(items), [items]);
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
