import { useEffect, useId, useState } from "react";
import { asksOwner, availableComputerInputs, computerForInput, likelyOwner, shownInput } from "../shared/inputComputer";
import type { InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { maxAliasLength, validAliasText } from "../shared/monitorAlias";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { portName } from "./format";
import { icons } from "./icons";
import { useSync } from "./useSync";

// Whose picture this monitor shows. The usual case is one question about the input it shows now, answered by one key
// with the exact name of this computer or of a paired one. The pencil opens one form for every input; a blank name
// there clears that association. Named inputs stay in a short list, the one on screen first.
export function ComputerNames({ entry, text, open = false, opened }: { entry: InventoryEntry; text: Messages; open?: boolean; opened?: () => void }) {
  const { assignments, status, load, save } = useInputComputerAssignments();
  const [drafts, setDrafts] = useState<Record<number, string> | null>(null);
  // Asked by the owner (Change, or Say whose it is); a screen with no owner on a desk that uses names asks by itself.
  const [asking, setAsking] = useState(false);
  // The name being typed when none of the keys is the answer, or null while the keys are shown.
  const [other, setOther] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const listId = useId();
  const askId = useId();
  // Asked from the first-use guide: the form opens by itself, once per asking.
  useEffect(() => {
    if (!open) return;
    setDrafts((current) => current ?? {});
    opened?.();
  }, [open]);
  const { view } = useSync();
  // This computer, the paired ones and the names already in use: one keystroke picks the same spelling again.
  const known = [...new Set([view.me.name, ...view.peers.map((peer) => peer.name), ...assignments.map((item) => item.computer)].filter(Boolean))];
  // A name only links an input to a computer when it is that computer name in Sync, whatever the case. The keys write
  // it exactly; the list says which names are computers and which are just labels.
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
  const shown = shownInput(entry);
  const owner = shown !== null ? saved(shown) : "";
  const wanted = shown !== null && (asking || asksOwner(entry, assignments, view.peers.length > 0));
  const guess = wanted && !owner ? likelyOwner(entry.target.physical, view.me.name, view.peers) : null;
  // The answers on offer: this computer and the paired ones.
  const answers = [
    ...(view.me.name ? [{ name: view.me.name, note: text.computerThis }] : []),
    ...view.peers.map((peer) => ({ name: peer.name, note: peer.online ? text.computerPaired : text.whosePeerAway })),
  ];
  async function answer(name: string) {
    if (shown === null || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await save(entry.target, shown, name);
      setAsking(false);
      setOther(null);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  const named = inputs.filter((input) => saved(input)).sort((a, b) => Number(b === shown) - Number(a === shown));
  const rest = inputs.length - named.length - (shown !== null && !owner ? 1 : 0);
  return (
    <div className="block">
      <div className="block-head">
        <h3 className="label">{text.whoseTitle}</h3>
        {status === "ready" && !drafts && (
          <div className="block-tools">
            <button className="icon-btn" type="button" aria-label={text.whoseEditAll} title={text.whoseEditAll} onClick={() => setDrafts({})}>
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
      {status === "ready" && !drafts && wanted && (
        <div className="ask" role="group" aria-labelledby={askId}>
          <p id={askId}>
            <strong>{text.whoseAsk}</strong>
          </p>
          <p className="fine">{text.whoseAskInput.replace("{port}", portName(entry, shown))}</p>
          {other === null ? (
            <>
              <div className="ask-keys">
                {answers.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className="ask-key"
                    data-hint={(guess && same(guess, item.name)) || undefined}
                    aria-pressed={same(owner, item.name)}
                    disabled={saving}
                    onClick={() => void answer(item.name)}
                  >
                    {item.name}
                    <small>{item.note}</small>
                  </button>
                ))}
              </div>
              {guess && <p className="fine">{text.whoseSuggest.replace("{name}", guess)}</p>}
              <div className="ask-foot">
                <button className="btn small" type="button" disabled={saving} onClick={() => setOther(owner && !kind(owner) ? owner : "")}>
                  {text.whoseOther}
                </button>
                {asking && (
                  <button className="btn quiet small" type="button" disabled={saving} onClick={() => setAsking(false)}>
                    {text.cancel}
                  </button>
                )}
              </div>
            </>
          ) : (
            <form
              className="ask-other"
              onSubmit={(event) => {
                event.preventDefault();
                if (other.trim() && validAliasText(other)) void answer(other.trim());
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !saving) setOther(null);
              }}
            >
              <input
                className="field"
                autoFocus
                aria-label={text.whoseOther}
                value={other}
                maxLength={maxAliasLength}
                list={listId}
                disabled={saving}
                onChange={(event) => setOther(event.target.value)}
              />
              <datalist id={listId} aria-label={text.computerSuggestions}>
                {known.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <button className="btn primary" disabled={saving || !other.trim() || !validAliasText(other)}>
                {text.saveComputers}
              </button>
              <button className="btn" type="button" disabled={saving} onClick={() => setOther(null)}>
                {text.whoseOtherBack}
              </button>
              <p className="fine">{text.whoseOtherNote}</p>
            </form>
          )}
          {failed && (
            <p className="notice warn" role="alert">
              <span>{text.inputComputerSaveError}</span>
            </p>
          )}
        </div>
      )}
      {status === "ready" && !drafts && (
        <>
          {(named.length > 0 || (!wanted && shown !== null)) && (
            <dl className="computers">
              {named.map((input) => (
                <div key={input} className="computer-row">
                  <dt>
                    <span className="key">{portName(entry, input)}</span>
                    {input === shown && <span className="now-tag">{text.whoseNow}</span>}
                  </dt>
                  <dd>
                    <span className="computer-name">{saved(input)}</span>
                    <small className="computer-kind" data-linked={kind(saved(input)) ? true : undefined} title={kind(saved(input)) ? undefined : text.computerLabelOnlyTip}>
                      {kind(saved(input)) ?? text.computerLabelOnly}
                    </small>
                  </dd>
                </div>
              ))}
              {!wanted && shown !== null && !owner && (
                <div className="computer-row">
                  <dt>
                    <span className="key">{portName(entry, shown)}</span>
                    <span className="now-tag">{text.whoseNow}</span>
                  </dt>
                  <dd>
                    <span className="fine">{text.noComputer}</span>
                  </dd>
                </div>
              )}
            </dl>
          )}
          {!wanted && (
            <div className="ask-foot">
              <span className="fine">{rest > 0 && (rest === 1 ? text.whoseRestOne : text.whoseRestMany.replace("{n}", String(rest)))}</span>
              {shown !== null && (
                <button className="btn small" type="button" onClick={() => setAsking(true)}>
                  {owner ? text.whoseChange : text.whoseTell}
                </button>
              )}
            </div>
          )}
        </>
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
