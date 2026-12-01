import { useEffect, useId, useState } from "react";
import { availableComputerInputs, computerForInput } from "../shared/inputComputer";
import type { InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { maxAliasLength, validAliasText } from "../shared/monitorAlias";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { portName } from "./format";
import { icons } from "./icons";
import { useSync } from "./useSync";

// The computer behind each input of this monitor, so a screen can say whose picture it shows.
// Rows stay read-only; the pencil opens one form for every input. A blank name clears that association.
export function ComputerNames({ entry, text, open = false, opened }: { entry: InventoryEntry; text: Messages; open?: boolean; opened?: () => void }) {
  const { assignments, status, load, save } = useInputComputerAssignments();
  const [drafts, setDrafts] = useState<Record<number, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const listId = useId();
  // Asked from the first-use guide: the form opens by itself, once per asking.
  useEffect(() => {
    if (!open) return;
    setDrafts((current) => current ?? {});
    opened?.();
  }, [open]);
  const { view } = useSync();
  // This computer, the paired ones and the names already in use: one keystroke picks the same spelling again.
  const known = [...new Set([view.me.name, ...view.peers.map((peer) => peer.name), ...assignments.map((item) => item.computer)].filter(Boolean))];
  // A name only links an input to a computer when it is that computer's name in Sync, whatever the case. The keys
  // under each field write it exactly; the list says which names are computers and which are just labels.
  const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const computers = [view.me.name, ...view.peers.map((peer) => peer.name)].filter(Boolean);
  const kind = (name: string) => (same(name, view.me.name) ? text.computerThis : view.peers.some((peer) => same(name, peer.name)) ? text.computerPaired : null);
  const inputs = availableComputerInputs(entry);
  if (!inputs.length) return null;
  const saved = (input: number) => computerForInput(entry.target, input, assignments) ?? "";
  const draft = (input: number) => drafts?.[input] ?? saved(input);
  const changed = drafts ? inputs.filter((input) => draft(input).trim() !== saved(input)) : [];
  const valid = inputs.every((input) => validAliasText(draft(input)));
  const close = () => {
    setDrafts(null);
    setFailed(false);
  };
  return (
    <div className="block">
      <div className="block-head">
        <h3 className="label">{text.inputComputers}</h3>
        {status === "ready" && !drafts && (
          <div className="block-tools">
            <button className="icon-btn" type="button" aria-label={`${text.edit}: ${text.inputComputers}`} title={text.edit} onClick={() => setDrafts({})}>
              {icons.pencil}
            </button>
          </div>
        )}
      </div>
      {status === "loading" && <p className="fine">{text.loading}</p>}
      {status === "failed" && (
        <p className="notice warn" role="alert">
          <span>{text.inputComputerLoadError}</span>
          <button className="btn" type="button" onClick={() => void load()}>
            {text.retry}
          </button>
        </p>
      )}
      {status === "ready" && !drafts && (
        <dl className="computers">
          {inputs.map((input) => (
            <div key={input} className="computer-row">
              <dt>
                <span className="key">{portName(entry, input)}</span>
              </dt>
              <dd>
                {saved(input) ? (
                  <>
                    <span className="computer-name">{saved(input)}</span>
                    <small className="computer-kind" data-linked={kind(saved(input)) ? true : undefined} title={kind(saved(input)) ? undefined : text.computerLabelOnlyTip}>
                      {kind(saved(input)) ?? text.computerLabelOnly}
                    </small>
                  </>
                ) : (
                  <span className="fine">{text.noComputer}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {drafts && (
        <form
          className="rename"
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || !valid || !changed.length) return;
            setSaving(true);
            setFailed(false);
            try {
              // The store saves one input at a time; each answer replaces the whole list.
              for (const input of changed) await save(entry.target, input, draft(input).trim());
              close();
            } catch {
              setFailed(true);
            } finally {
              setSaving(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !saving) close();
          }}
        >
          {inputs.map((input, index) => (
            <div key={input} className="rename-field">
              <label className="rename-field">
                <span className="label">{portName(entry, input)}</span>
                <input
                  className="field"
                  autoFocus={index === 0}
                  value={draft(input)}
                  maxLength={maxAliasLength}
                  placeholder={text.noComputer}
                  list={listId}
                  disabled={saving}
                  onChange={(event) => setDrafts((previous) => ({ ...previous, [input]: event.target.value }))}
                />
              </label>
              <div className="computer-picks">
                {computers.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="key"
                    aria-label={`${portName(entry, input)}: ${text.computerPick} ${name}`}
                    aria-pressed={same(draft(input), name)}
                    disabled={saving}
                    onClick={() => setDrafts((previous) => ({ ...previous, [input]: same(draft(input), name) ? "" : name }))}
                  >
                    {name}
                    {same(name, view.me.name) && <small>{text.computerThis}</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <datalist id={listId} aria-label={text.computerSuggestions}>
            {known.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <p className="fine">{text.inputComputerHint}</p>
          {failed && (
            <p className="notice warn" role="alert">
              <span>{text.inputComputerSaveError}</span>
            </p>
          )}
          <div className="rename-actions">
            <button className="btn primary" disabled={saving || !valid || !changed.length}>
              {text.saveComputers}
            </button>
            <button className="btn" type="button" disabled={saving} onClick={close}>
              {text.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
