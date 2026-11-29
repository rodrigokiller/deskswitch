import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { InputComputer } from "../shared/inputComputer";
import type { DisplayTarget } from "../shared/monitor";

function useLocalAssignments() {
  const [assignments, setAssignments] = useState<InputComputer[]>([]);
  // Names a paired computer gave to inputs of a monitor this one also sees; a name saved here always wins.
  const [remote, setRemoteState] = useState<InputComputer[]>([]);
  const setRemote = (next: InputComputer[]) => setRemoteState((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  async function load() {
    setStatus("loading");
    try {
      setAssignments(await window.api.listInputComputers());
      setStatus("ready");
    } catch {
      setStatus("failed");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save({ id, name, connector }: DisplayTarget, input: number, computer: string) {
    setAssignments(await window.api.saveInputComputer(id, name, connector, input, computer));
  }

  const same = (a: InputComputer, b: InputComputer) => a.input === b.input && a.connector === b.connector && a.model === b.model && a.path.toLowerCase() === b.path.toLowerCase();
  const merged = [...assignments, ...remote.filter((item) => !assignments.some((saved) => same(saved, item)))];
  return { assignments: merged, status, load, save, setRemote };
}

const Assignments = createContext<ReturnType<typeof useLocalAssignments> | null>(null);

export function InputComputerAssignmentsProvider({ children }: { children: ReactNode }) {
  return <Assignments.Provider value={useLocalAssignments()}>{children}</Assignments.Provider>;
}

export function useInputComputerAssignments() {
  const context = useContext(Assignments);
  if (!context) throw new Error("Missing input computer assignments provider");
  return context;
}
