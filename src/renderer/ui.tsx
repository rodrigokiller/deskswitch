import { useId, useState, type ReactNode } from "react";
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

// Block heading with the contextual help button on its right, as DESIGN.md requires.
export function BlockHead({ title, help, text, children }: { title: ReactNode; help?: string; text: Messages; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="block-head">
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

// What a page needs only now and then waits behind one row. Closed, the row says how each option inside stands, and
// what differs from the usual reads in full ink, so nothing has to be opened to be checked. It stays as it was left
// while the app is open: leaving the page and coming back does not close it.
const leftOpen = new Map<string, boolean>();
export interface OptionState {
  label: string;
  value: string;
  changed?: boolean;
}
export function MoreOptions({ id, parts, text, children }: { id: string; parts: OptionState[]; text: Messages; children: ReactNode }) {
  const [open, setOpen] = useState(() => leftOpen.get(id) ?? false);
  const body = useId();
  return (
    <div className="more">
      <button
        className="more-row"
        type="button"
        aria-expanded={open}
        aria-controls={open ? body : undefined}
        onClick={() => {
          leftOpen.set(id, !open);
          setOpen(!open);
        }}
      >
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
        </div>
      )}
    </div>
  );
}
