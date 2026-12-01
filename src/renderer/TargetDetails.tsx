import type { ReactNode } from "react";
import { isBuiltIn, inputLabel, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { entryInputs, ownLabel } from "../shared/monitorInputs";
import { hexCode } from "./OwnInputsEditor";
import { connection, isPrimary, mode, ordinal, portName, staleList, verifiedPorts, unnamed } from "./format";
import { Glyph, State, communication, inputState } from "./status";
import { useMonitorNames } from "./MonitorNames";
import { BlockHead } from "./ui";
import { visibleComputer } from "../shared/inputComputer";
import { useInputComputerAssignments } from "./InputComputerAssignments";

// Name, ordinal and mode of the selected target. A local name never hides the name the monitor reports.
export function PanelHead({ entry, index, text, tools, children }: { entry: InventoryEntry; index: number; text: Messages; tools?: ReactNode; children?: ReactNode }) {
  const { target } = entry;
  const names = useMonitorNames();
  const shown = names.forTarget(target) || unnamed(target, text);
  return (
    <div className="insp-head">
      <BlockHead
        text={text}
        help={text.physicalHelp}
        title={
          <div className="insp-title">
            <span className="ord live">{ordinal(index)}</span>
            <h2 title={shown}>{shown}</h2>
          </div>
        }
      >
        {tools}
      </BlockHead>
      <p className="insp-mode">
        <span className="num">{mode(target, text)}</span>
        {isPrimary(target) && <span className="label">{text.main}</span>}
        {target.name && !shown.includes(target.name) && <span className="muted">{target.name}</span>}
      </p>
      {children}
    </div>
  );
}

// What the monitor reported, kept apart from what was requested and from what is only remembered.
export function Readout({ entry, probing, text, topologyUnconfirmed }: { entry: InventoryEntry; probing: boolean; text: Messages; topologyUnconfirmed: boolean }) {
  const { reading, lastInput, pendingInput, online, stale } = entry;
  const fixed = entryInputs(entry);
  const unmapped = !!fixed.issue && !verifiedPorts(entry);
  const computer = visibleComputer(entry, useInputComputerAssignments().assignments);
  const state = communication(entry, probing, text);
  const retained = lastInput !== null && (stale || !online || reading?.input == null || !!reading.issue);
  const label = pendingInput !== null ? text.requestedInput : retained ? text.lastKnown : text.input;
  const value = pendingInput !== null ? portName(entry, pendingInput) : lastInput === null ? text.unknown : unmapped && !retained ? text.unmappedInput : portName(entry, lastInput);
  return (
    <div className="readout" data-input={inputState(entry)}>
      <div className="readout-main">
        <span className="label">{label}</span>
        <strong className="readout-value selectable">{value}</strong>
        {unmapped && pendingInput === null && !retained && online && !reading?.issue && lastInput !== null && (
          <span className="fine selectable">
            {text.reportedCode}: <span className="num">{inputLabel(lastInput, true)}</span>
            {reading?.raw !== undefined && <span className="num"> (0x{reading.raw.toString(16).toUpperCase().padStart(4, "0")})</span>}
          </span>
        )}
        {!unmapped && pendingInput === null && lastInput !== null && ownLabel(fixed.own, lastInput) && (
          <span className="fine selectable">
            {text.ownReadout} <span className="num">{hexCode(lastInput)}</span>
          </span>
        )}
      </div>
      <dl>
        {computer && (
          <div className="readout-row">
            <dt className="label">{text.associatedComputer}</dt>
            <dd className="readout-pc">{computer}</dd>
          </div>
        )}
        <div className="readout-row">
          <dt className="label">{text.communication}</dt>
          <dd role="status">
            <State kind={state.kind}>{state.label}</State>
          </dd>
        </div>
        {/* The cable Windows sees, kept beside the reading so a blocked switch never leaves the panel empty. */}
        <div className="readout-row">
          <dt className="label">{text.activePath}</dt>
          <dd>
            {connection(entry.target.connector, text)}
            {(!online || stale || topologyUnconfirmed) && ` · ${text.lastKnown}`}
          </dd>
        </div>
        {reading && (
          <div className="readout-row">
            <dt className="label">{text.readAt}</dt>
            <dd className="num">{new Date(reading.at).toLocaleTimeString(document.documentElement.lang)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function Issues({ entry, text }: { entry: InventoryEntry; text: Messages }) {
  const { reading, target } = entry;
  // The verified Samsung switches without its list, so its contradicted list is not an issue to report.
  const fixed = entryInputs(entry);
  const mappingIssue = verifiedPorts(entry) ? null : fixed.issue;
  // A list read without a usable current input is reported with the reason switching stays off.
  const readIssue = reading?.issue ?? (mappingIssue && reading?.portsUnavailable ? "portsUnavailable" : null);
  return (
    <>
      {readIssue && (
        <p className="notice warn">
          <Glyph kind="error" />
          <span>{text[readIssue]}</span>
        </p>
      )}
      {mappingIssue && (
        <p className="notice warn">
          <Glyph kind="error" />
          <span>{fixed.own && reading?.input != null ? text.ownUnlisted.replace("{code}", hexCode(reading.input)) : text[mappingIssue]}</span>
        </p>
      )}
      {!target.pathKnown && (
        <p className="notice">
          <span>{text.noPath}</span>
        </p>
      )}
    </>
  );
}

export function Facts({ entry, text }: { entry: InventoryEntry; text: Messages }) {
  const { target } = entry;
  return (
    <div className="block">
      <h3 className="label">{text.details}</h3>
      <dl className="facts">
        <dt>{text.originalName}</dt>
        <dd>{target.name || text.noData}</dd>
        <dt>{text.source}</dt>
        <dd className="num">{target.source || text.noData}</dd>
        <dt>{text.position}</dt>
        <dd>
          {target.bounds ? <span className="num">{`${target.bounds.x}, ${target.bounds.y}`}</span> : text.unknown}
          {isPrimary(target) && ` · ${text.primary}`}
        </dd>
        <dt>{text.orientation}</dt>
        <dd>{target.rotation >= 1 && target.rotation <= 4 ? <span className="num">{`${(target.rotation - 1) * 90}°`}</span> : text.unknown}</dd>
      </dl>
    </div>
  );
}

export function ReadButton({
  entry,
  probing,
  disabled,
  read,
  text,
  primary = false,
}: {
  entry: InventoryEntry;
  probing: boolean;
  disabled: boolean;
  read: () => void;
  text: Messages;
  primary?: boolean;
}) {
  return (
    <button className={primary ? "btn primary wide" : "btn wide"} type="button" disabled={disabled || !entry.online || !entry.target.pathKnown} onClick={read}>
      {probing && <Glyph kind="running" />}
      {probing ? text.reading : text.read}
    </button>
  );
}

// Diagnostics: the advertised inputs are indicators here. Codes stay raw when the monitor contradicts its list.
// A notebook's own screen: nothing to read or switch, said once instead of a failed read.
export function BuiltInNote({ text }: { text: Messages }) {
  return (
    <div className="block">
      <State kind="unavailable">{text.builtInNoDdc}</State>
      <p className="fine">{text.builtInHint}</p>
    </div>
  );
}

export function TargetDetails({
  entry,
  index,
  text,
  probing,
  disabled,
  topologyUnconfirmed,
  read,
}: {
  entry: InventoryEntry;
  index: number;
  text: Messages;
  probing: boolean;
  disabled: boolean;
  topologyUnconfirmed: boolean;
  read: () => void;
}) {
  return (
    <section className="inspector" aria-label={text.details}>
      <PanelHead entry={entry} index={index} text={text} />
      {isBuiltIn(entry.target) ? (
        <>
          <BuiltInNote text={text} />
          <Facts entry={entry} text={text} />
        </>
      ) : (
        <TargetReadings entry={entry} text={text} probing={probing} disabled={disabled} topologyUnconfirmed={topologyUnconfirmed} read={read} />
      )}
    </section>
  );
}

function TargetReadings({
  entry,
  text,
  probing,
  disabled,
  topologyUnconfirmed,
  read,
}: {
  entry: InventoryEntry;
  text: Messages;
  probing: boolean;
  disabled: boolean;
  topologyUnconfirmed: boolean;
  read: () => void;
}) {
  const { reading, stale, lastPorts, mappingIssue } = entry;
  const current = !stale && !reading?.issue && !mappingIssue ? reading?.input : null;
  return (
    <>
      <Readout entry={entry} probing={probing} text={text} topologyUnconfirmed={topologyUnconfirmed} />
      <div className="block">
        <h3 className="label">{text.advertised}</h3>
        {lastPorts.length ? (
          <ul className="keys" data-stale={staleList(entry) || undefined}>
            {lastPorts.map((code) => (
              <li key={code} className="key" data-current={code === current || undefined}>
                {inputLabel(code, !!mappingIssue)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{text.noData}</p>
        )}
        {lastPorts.length > 0 && staleList(entry) && <p className="fine">{text.lastKnown}</p>}
        {lastPorts.length > 0 && entry.portsAt !== undefined && (
          <p className="fine">
            {text.portsReadAt} <span className="num">{new Date(entry.portsAt).toLocaleString(document.documentElement.lang)}</span>
          </p>
        )}
        {reading?.portsUnavailable && <p className="fine">{text.portsUnavailable}</p>}
      </div>
      <Issues entry={entry} text={text} />
      <ReadButton entry={entry} probing={probing} disabled={disabled} read={read} text={text} primary />
      <Facts entry={entry} text={text} />
    </>
  );
}
