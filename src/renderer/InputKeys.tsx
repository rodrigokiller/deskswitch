import { useState } from "react";
import { verifiedSamsungPorts, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { entryInputs, unseenInput } from "../shared/monitorInputs";
import type { Assignment } from "../shared/profiles";
import { useMonitorNames } from "./MonitorNames";
import { computerForInput } from "../shared/inputComputer";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { useComputerDisplay } from "./ComputerDisplay";
import { Glyph } from "./status";
import { ordinal, portName, staleList, verifiedPorts, unnamed as unnamedScreen } from "./format";

// Input keys of one target, as on the source menu of a monitor. One click sends one switch request.
// Ports come from the last list the monitor advertised; a dashed key marks a list that is not fresh.
// The verified Samsung is the exception: its keys are the two inputs proven on the bench, whatever its list says.
// The computer behind each input can label the key (Settings → Computers on screens). In two-line keys, every key of
// the monitor grows together so the row stays even; collapsed unnamed inputs wait behind a +N key, never the current one.
// Once a monitor has one input named, its other inputs carry a small amber dot until they are named too.
export function InputKeys({
  entry,
  index,
  text,
  disabled,
  apply,
  compact = false,
}: {
  entry: InventoryEntry;
  index: number;
  text: Messages;
  disabled: boolean;
  apply: (targets: Assignment[]) => void;
  compact?: boolean;
}) {
  const { target, reading } = entry;
  const names = useMonitorNames();
  const { assignments } = useInputComputerAssignments();
  const { display } = useComputerDisplay();
  const [expanded, setExpanded] = useState(false);
  const verified = verifiedPorts(entry);
  // The owner's inputs, when the monitor has any, stand for its list: here and in what may be switched.
  const fixed = entryInputs(entry);
  const ports = verified ? [...verifiedSamsungPorts] : fixed.ports;
  const cached = verified || fixed.own ? entry.stale || !entry.online : staleList(entry);
  const unavailable = !entry.online || !target.pathKnown || reading?.issue === "ambiguous" || reading?.issue === "changed" || reading?.issue === "noPhysical";
  const name = `${ordinal(index)} · ${names.forTarget(target) || unnamedScreen(target, text)}`;
  // Without a reading that matches the advertised list, codes cannot be tied to ports: no keys at all.
  if (fixed.issue && !verified) return <p className={compact ? "tile-note" : "tile-note wide"}>{text.unmappedPorts}</p>;
  if (!ports.length) {
    if (compact) return null;
    return (
      <p className="muted">
        {!entry.online ? text.absent : !target.pathKnown ? text.noPath : entry.stale || !reading ? text.notRead : reading.portsUnavailable ? text.portsUnavailable : text.noPorts}
      </p>
    );
  }
  const computers = new Map(
    ports.flatMap((input) => {
      const computer = computerForInput(target, input, assignments);
      return computer ? [[input, computer] as const] : [];
    }),
  );
  const inView = (input: number) => entry.pendingInput === input || reading?.input === input || entry.lastInput === input;
  const unnamed = ports.filter((input) => !computers.has(input) && !inView(input)).length;
  const collapsible = display.unnamed === "collapse" && computers.size > 0 && unnamed > 0;
  const shown = collapsible && !expanded ? ports.filter((input) => computers.has(input) || inView(input)) : ports;
  const tall = display.keys === "both" && computers.size > 0;
  return (
    <div
      className={compact ? "keys tile-keys" : "keys"}
      role="group"
      aria-label={`${text.switchInput}: ${name}`}
      data-stale={(cached && entry.pendingInput === null) || undefined}
      data-tall={tall || undefined}
    >
      {shown.map((input) => {
        const pending = entry.pendingInput === input;
        const current = entry.pendingInput === null && entry.online && !entry.stale && !reading?.issue && reading?.input === input;
        const historical = entry.pendingInput === null && !current && entry.lastInput === input;
        const port = portName(entry, input);
        const label = `${name}: ${text.switchInput} · ${port}`;
        const computer = computers.get(input);
        const portText = compact ? portName(entry, input, true) : port;
        const [main, sub] =
          !computer || display.keys === "port" ? [portText, ""] : display.keys === "computer" ? [computer, ""] : display.lead === "computer" ? [computer, portText] : [portText, computer];
        const hint = pending ? text.pendingInput : unavailable ? text.absent : cached ? text.cachedPorts : text.portsHint;
        const unnamedKey = !computer && computers.size > 0;
        return (
          <button
            key={input}
            type="button"
            className="key"
            title={`${label}${computer ? ` · ${computer}` : unnamedKey ? ` · ${text.unnamedInput}` : ""}. ${historical ? `${text.lastKnown}. ` : ""}${hint}`}
            aria-label={pending ? `${label} · ${text.pendingInput}` : label}
            aria-description={`${historical ? text.lastKnown : hint}${unnamedKey ? ` ${text.unnamedInput}.` : ""}`}
            aria-pressed={pending || current}
            data-current={current || undefined}
            data-pending={pending || undefined}
            data-last-known={historical || undefined}
            data-unnamed={unnamedKey || undefined}
            data-manual={unseenInput(fixed.own, input) || undefined}
            disabled={disabled || unavailable || pending || current}
            onClick={() => apply([{ path: target.id, name: target.name, input }])}
          >
            {pending && <Glyph kind="running" />}
            {tall ? (
              <span className="key-lines">
                <span className="key-main">{main}</span>
                <span className="key-sub">{sub}</span>
              </span>
            ) : (
              main
            )}
          </button>
        );
      })}
      {collapsible && (
        <button
          type="button"
          className="key more"
          aria-expanded={expanded}
          aria-label={expanded ? text.hideUnnamedInputs : `${text.showUnnamedInputs}: ${unnamed}`}
          title={expanded ? text.hideUnnamedInputs : text.showUnnamedInputs}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "−" : `+${unnamed}`}
        </button>
      )}
    </div>
  );
}
