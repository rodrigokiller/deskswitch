import { useState, type ReactNode } from "react";
import type { Messages } from "../shared/locale";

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
