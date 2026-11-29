import { createContext, useContext, useState, type ReactNode } from "react";

// How screens and keys show the computer behind an input. Kept with the theme and the language in local storage.
export interface ComputerDisplay {
  // What a key says: its port, the port with the computer under it, or the computer alone (the port when unnamed).
  keys: "port" | "both" | "computer";
  // What comes first and big: on each screen of the map and in two-line keys.
  lead: "port" | "computer";
  // Unnamed inputs can wait behind a +N key; the current input always stays in view.
  unnamed: "show" | "collapse";
}
const choices = { keys: ["port", "both", "computer"], lead: ["port", "computer"], unnamed: ["show", "collapse"] } as const;
const storageKey = "computerDisplay";

function pick<K extends keyof ComputerDisplay>(key: K, value: unknown): ComputerDisplay[K] {
  return ((choices[key] as readonly string[]).includes(value as string) ? value : choices[key][0]) as ComputerDisplay[K];
}
function stored(): ComputerDisplay {
  let saved: Partial<Record<keyof ComputerDisplay, unknown>> = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") ?? {};
  } catch {}
  return { keys: pick("keys", saved.keys), lead: pick("lead", saved.lead), unnamed: pick("unnamed", saved.unnamed) };
}

function useStoredDisplay() {
  const [display, setDisplay] = useState(stored);
  function set<K extends keyof ComputerDisplay>(key: K, value: string) {
    setDisplay((previous) => {
      const next = { ...previous, [key]: pick(key, value) };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  return { display, set };
}

const Display = createContext<ReturnType<typeof useStoredDisplay> | null>(null);

export function ComputerDisplayProvider({ children }: { children: ReactNode }) {
  return <Display.Provider value={useStoredDisplay()}>{children}</Display.Provider>;
}

export function useComputerDisplay() {
  const context = useContext(Display);
  if (!context) throw new Error("Missing computer display provider");
  return context;
}
