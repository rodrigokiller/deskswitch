import { useEffect, useState } from "react";

// Per-viewer conveniences kept in this browser profile (theme, language). Both windows share the same storage, and a
// change in one reaches the other through the storage event.
export function usePreference(key: string, values: readonly string[]) {
  const read = () => {
    try {
      const stored = localStorage.getItem(key);
      if (stored && values.includes(stored)) return stored;
    } catch {}
    return "system";
  };
  const [value, setValue] = useState(read);
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key === key) setValue(read());
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, [key]);
  return [
    value,
    (next: string) => {
      if (!values.includes(next)) return;
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {}
    },
  ] as const;
}
