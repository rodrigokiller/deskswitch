import { useEffect, useRef, useState } from "react";
import { shortcutFromKeys, shortcutKeys } from "../shared/shortcuts";
import type { Messages } from "../shared/locale";
import { icons } from "./icons";

/** A combination as one engraved keycap: Ctrl+Alt+Shift+1, Win for the Windows key. */
export function Shortcut({ accelerator, refused, text }: { accelerator: string; refused?: boolean; text: Messages }) {
  return (
    <kbd className="shortcut num" data-refused={refused || undefined} title={refused ? text.shortcutRefused : undefined}>
      {shortcutKeys(accelerator).join("+")}
      {refused && <span className="sr-only"> · {text.shortcutRefused}</span>}
    </kbd>
  );
}

// Records a global shortcut: click, press the keys. While it listens, every global shortcut of the app steps aside
// (main process), or the keys would never reach the page. Esc cancels, Backspace removes.
export function ShortcutField({
  value,
  label,
  refused,
  taken,
  onChange,
  text,
}: {
  value: string | null;
  label: string;
  refused?: boolean;
  /** Who already uses this combination, if anyone. */
  taken: (accelerator: string) => string | null;
  onChange: (accelerator: string | null) => Promise<boolean> | boolean;
  text: Messages;
}) {
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const listening = useRef(false);
  useEffect(
    () => () => {
      if (listening.current) void window.api.pauseShortcuts(false).catch(() => {});
    },
    [],
  );
  const start = () => {
    setProblem(null);
    listening.current = true;
    setRecording(true);
    void window.api.pauseShortcuts(true).catch(() => {});
  };
  const stop = () => {
    if (!listening.current) return;
    listening.current = false;
    setRecording(false);
    void window.api.pauseShortcuts(false).catch(() => {});
  };
  const commit = async (accelerator: string | null) => {
    stop();
    if (!(await onChange(accelerator))) setProblem(text.shortcutSaveError);
  };
  return (
    <span className="shortcut-field">
      <button
        type="button"
        className="shortcut-btn"
        data-recording={recording || undefined}
        aria-label={`${label}: ${recording ? text.shortcutRecord : value ? shortcutKeys(value).join("+") : text.shortcutNone}`}
        title={text.shortcutRecordTitle}
        onClick={() => (recording ? stop() : start())}
        onBlur={stop}
        onKeyDown={(event) => {
          if (!recording) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.code === "Escape") return stop();
          if ((event.code === "Backspace" || event.code === "Delete") && !event.ctrlKey && !event.altKey && !event.metaKey) return void commit(null);
          const accelerator = shortcutFromKeys(event);
          if (!accelerator) return;
          if (accelerator === value) return stop();
          const owner = taken(accelerator);
          if (owner) {
            stop();
            setProblem(text.shortcutTaken.replace("{name}", owner));
            return;
          }
          void commit(accelerator);
        }}
      >
        {recording ? (
          <span className="shortcut-wait">{text.shortcutRecord}</span>
        ) : value ? (
          <Shortcut accelerator={value} refused={refused} text={text} />
        ) : (
          <span className="shortcut-none">{text.shortcutNone}</span>
        )}
      </button>
      {value && !recording && (
        <button type="button" className="icon-btn shortcut-clear" aria-label={`${text.shortcutClear}: ${label}`} title={text.shortcutClear} onClick={() => void commit(null)}>
          {icons.close}
        </button>
      )}
      {(problem || (refused && !recording)) && <span className="shortcut-problem">{problem ?? text.shortcutRefused}</span>}
    </span>
  );
}
