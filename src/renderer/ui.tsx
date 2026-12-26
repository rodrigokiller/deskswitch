import { useEffect, useId, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type Ref } from "react";
import type { Messages } from "../shared/locale";
import { icons } from "./icons";

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

// Block heading with the contextual help button on its right, as DESIGN.md requires. `find` is the mark the search of
// Settings looks for when it leads to the page of this block.
export function BlockHead({ title, help, text, find, children }: { title: ReactNode; help?: string; text: Messages; find?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="block-head" data-find={find}>
        {title}
        <div className="block-tools">
          {children}
          {help && (
            <button className="icon-btn help" type="button" aria-label={text.help} aria-expanded={open} onClick={() => setOpen(!open)}>
              ?
            </button>
          )}
        </div>
      </div>
      {help && open && <p className="hint">{help}</p>}
    </>
  );
}

// A search field: the lens on the left, the text, and a key that clears it once something was typed. Esc clears too.
export function SearchField({
  value,
  onChange,
  label,
  hint,
  title,
  clearLabel,
  onKeyDown,
  field,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  hint: string;
  title?: string;
  clearLabel: string;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  field?: Ref<HTMLInputElement>;
}) {
  return (
    <div className="search-field">
      {icons.search}
      <input
        ref={field}
        className="field"
        type="text"
        role="searchbox"
        spellCheck={false}
        aria-label={label}
        title={title}
        placeholder={hint}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) onChange("");
          onKeyDown?.(event);
        }}
      />
      {value && (
        <button className="icon-btn" type="button" aria-label={clearLabel} title={clearLabel} onClick={() => onChange("")}>
          {icons.close}
        </button>
      )}
    </div>
  );
}

// What a page needs only now and then waits behind one row. Closed, the row says how each option inside stands, and
// what differs from the usual reads in full ink, so nothing has to be opened to be checked. It stays as it was left
// while the app is open: leaving the page and coming back does not close it. The search of Settings opens it from
// outside when what was found waits inside.
const leftOpen = new Map<string, boolean>();
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};
function leave(id: string, open: boolean) {
  if ((leftOpen.get(id) ?? false) === open) return;
  leftOpen.set(id, open);
  watching.forEach((changed) => changed());
}
export const openMore = (id: string) => leave(id, true);

export interface OptionState {
  label: string;
  value: string;
  changed?: boolean;
}
/** Going back to the default: the names of the options that are not as they come, and what puts them back. `run`
 * resolves to what undoes it, or to null when nothing could be changed. */
export interface ResetOffer {
  changed: string[];
  run: () => Promise<(() => Promise<unknown>) | null>;
}
export function MoreOptions({ id, parts, reset, text, children }: { id: string; parts: OptionState[]; reset?: ResetOffer; text: Messages; children: ReactNode }) {
  const open = useSyncExternalStore(watch, () => leftOpen.get(id) ?? false);
  const body = useId();
  // After going back to the default, the way to undo it stays until something is changed again or the page is left.
  const [undo, setUndo] = useState<(() => Promise<unknown>) | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = reset?.changed ?? [];
  useEffect(() => {
    if (changed.length) setUndo(null);
  }, [changed.length]);
  const act = async (work: ResetOffer["run"]) => {
    setBusy(true);
    try {
      const back = await work();
      setUndo(() => back);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="more">
      <button className="more-row" type="button" aria-expanded={open} aria-controls={open ? body : undefined} onClick={() => leave(id, !open)}>
        {icons.chevron}
        <strong>{text.moreOptions}</strong>
        {!open && (
          <span className="more-sum">
            {parts.map((part) => (
              <span key={part.label}>
                {part.label}: {part.changed ? <b>{part.value}</b> : part.value}
              </span>
            ))}
          </span>
        )}
      </button>
      {open && (
        <div className="more-body" id={body}>
          {children}
          {reset && (changed.length > 0 || undo) && (
            <p className="more-foot">
              {changed.length > 0 ? (
                <>
                  <span>
                    {text.resetChanged}: {changed.join(", ")}
                  </span>
                  <button className="btn small" type="button" disabled={busy} onClick={() => void act(reset.run)}>
                    {text.resetRun}
                  </button>
                </>
              ) : (
                <>
                  <span role="status">{text.resetDone}</span>
                  <button
                    className="btn quiet small"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await undo?.();
                        return null;
                      })
                    }
                  >
                    {text.resetUndo}
                  </button>
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
