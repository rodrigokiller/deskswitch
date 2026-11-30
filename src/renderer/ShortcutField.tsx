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

/** Who holds a combination: its row in the shortcuts list and its name, null while that owner is out of sight. */
export interface ShortcutOwner {
  id: string;
  label: string | null;
}
/** A field being recorded, with the combination it was refused because another shortcut holds it. */
export interface ShortcutEdit {
  attempt?: string;
}

// Records a global shortcut: click, press the keys. While it listens, every global shortcut of the app steps aside
// (main process), or the keys would never reach the page. Esc cancels, Backspace removes. A combination that another
// shortcut holds is not taken: the field keeps listening and says whose it is, with a way to see both. The shortcuts
// list keeps the edit itself (edit, onEdit), so that walking back through the history finds the field as it was left.
export function ShortcutField({
  value,
  label,
  refused,
  taken,
  onChange,
  edit,
  onEdit,
  seeBoth,
  text,
}: {
  value: string | null;
  label: string;
  refused?: boolean;
  /** Who already uses this combination, if anyone. */
  taken: (accelerator: string) => ShortcutOwner | null;
  onChange: (accelerator: string | null) => Promise<boolean> | boolean;
  edit?: ShortcutEdit | null;
  onEdit?: (edit: ShortcutEdit | null) => void;
  /** Narrows the list to this shortcut and the one that holds the combination. */
  seeBoth?: (accelerator: string, owner: string) => void;
  text: Messages;
}) {
  const [own, setOwn] = useState<ShortcutEdit | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const current = onEdit ? (edit ?? null) : own;
  const setEdit = onEdit ?? setOwn;
  const recording = current !== null;
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!recording) return;
    // Found again through the history, the field takes the keys as when it was left.
    if (!wrap.current?.contains(document.activeElement)) button.current?.focus();
    void window.api.pauseShortcuts(true).catch(() => {});
    return () => void window.api.pauseShortcuts(false).catch(() => {});
  }, [recording]);
  const stop = () => {
    if (recording) setEdit(null);
  };
  const commit = async (accelerator: string | null) => {
    stop();
    if (!(await onChange(accelerator))) setProblem(text.shortcutSaveError);
  };
  const attempt = current?.attempt;
  const owner = attempt ? taken(attempt) : null;
  return (
    <span
      className="shortcut-field"
      ref={wrap}
      onBlur={(event) => {
        if (!wrap.current?.contains(event.relatedTarget as Node | null)) stop();
      }}
    >
      <button
        ref={button}
        type="button"
        className="shortcut-btn"
        data-recording={recording || undefined}
        aria-label={`${label}: ${recording ? text.shortcutRecord : value ? shortcutKeys(value).join("+") : text.shortcutNone}`}
        title={text.shortcutRecordTitle}
        onClick={() => {
          setProblem(null);
          setEdit(recording ? null : {});
        }}
        onKeyDown={(event) => {
          if (!recording) return;
          // Tab alone still leaves the field, to reach what the refusal offers.
          if (event.code === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.code === "Escape") return stop();
          if ((event.code === "Backspace" || event.code === "Delete") && !event.ctrlKey && !event.altKey && !event.metaKey) return void commit(null);
          const accelerator = shortcutFromKeys(event);
          if (!accelerator) return;
          if (accelerator === value) return stop();
          if (taken(accelerator)) return setEdit({ attempt: accelerator });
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
      {attempt && (
        <span className="shortcut-taken" role="status">
          <Shortcut accelerator={attempt} text={text} />
          {!owner ? (
            <>
              <span>{text.shortcutFree}</span>
              <button className="btn small" type="button" onClick={() => void commit(attempt)}>
                {text.shortcutUse}
              </button>
            </>
          ) : owner.label === null ? (
            <span>{text.shortcutUsedHidden}</span>
          ) : (
            <>
              <span>
                {text.shortcutUsedBy} <strong>{owner.label}</strong>
              </span>
              {seeBoth && (
                <button className="btn small" type="button" onClick={() => seeBoth(attempt, owner.id)}>
                  {text.shortcutSeeBoth}
                </button>
              )}
            </>
          )}
        </span>
      )}
      {(problem || (refused && !recording)) && <span className="shortcut-problem">{problem ?? text.shortcutRefused}</span>}
    </span>
  );
}
