import { useState, type ReactNode } from "react";
import { isBuiltIn, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import type { Assignment } from "../shared/profiles";
import type { SwitchResult } from "./SwitchResults";
import { BuiltInNote, Facts, Issues, PanelHead, ReadButton, Readout } from "./TargetDetails";
import { InputKeys } from "./InputKeys";
import { NameEditor } from "./NameEditor";
import { OwnInputsEditor } from "./OwnInputsEditor";
import { entryInputs } from "../shared/monitorInputs";
import { useMonitorNames } from "./MonitorNames";
import { State, switchState } from "./status";
import { icons } from "./icons";
import { portName, staleList } from "./format";
import { ComputerNames } from "./ComputerNames";
import { asksOwner } from "../shared/inputComputer";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { Crossings } from "./Crossings";
import { Elsewhere } from "./SyncMonitors";
import { Picture } from "./Picture";
import type { SyncView } from "../shared/sync";

// Side panel of the Monitors page: state first, then the controls that change it.
export function MonitorPanel({
  entry,
  entries,
  syncView,
  pictureOpen,
  togglePicture,
  index,
  text,
  probing,
  locked,
  topologyUnconfirmed,
  read,
  apply,
  result,
  naming = false,
  named,
}: {
  entry: InventoryEntry;
  entries: InventoryEntry[];
  syncView: SyncView;
  pictureOpen: boolean;
  togglePicture: () => void;
  index: number;
  text: Messages;
  probing: boolean;
  locked: boolean;
  topologyUnconfirmed: boolean;
  read: () => void;
  apply: (targets: Assignment[]) => void;
  result?: SwitchResult;
  /** The first-use guide asked for the Computers by input form of this monitor. */
  naming?: boolean;
  named?: () => void;
}) {
  const { target, online } = entry;
  const names = useMonitorNames();
  const [renaming, setRenaming] = useState(false);
  const [declaring, setDeclaring] = useState(false);
  const fixed = entryInputs(entry);
  const canDeclare = online && target.pathKnown && !!target.name;
  const canRename = online && target.pathKnown && !!target.name && names.status === "ready";
  const builtIn = isBuiltIn(target);
  // A screen with no owner on a desk that uses names asks whose it is right under the reading; once answered, the
  // names go back to their usual place after the keys.
  const { assignments } = useInputComputerAssignments();
  const asks = asksOwner(entry, assignments, syncView.peers.length > 0);
  const whose = <ComputerNames entry={entry} text={text} open={naming} opened={named} />;
  return (
    <section className="inspector" aria-label={text.selectedMonitor}>
      <PanelHead
        entry={entry}
        index={index}
        text={text}
        tools={
          <>
            {!builtIn && (
              <button className="icon-btn" type="button" aria-label={text.pictureToggle} title={text.pictureToggle} aria-pressed={pictureOpen} onClick={togglePicture}>
                {icons.sliders}
              </button>
            )}
            {canRename && (
              <button className="icon-btn" type="button" aria-label={text.renameMonitor} title={text.renameMonitor} aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>
                {icons.pencil}
              </button>
            )}
          </>
        }
      >
        {renaming && canRename && <NameEditor target={target} text={text} close={() => setRenaming(false)} />}
        {names.status === "failed" && (
          <p className="notice warn" role="alert">
            <span>{text.aliasLoadError}</span>
            <button className="btn" type="button" onClick={() => void names.load()}>
              {text.retry}
            </button>
          </p>
        )}
      </PanelHead>
      {builtIn ? (
        <>
          <BuiltInNote text={text} />
          <Crossings entry={entry} entries={entries} text={text} />
          <Facts entry={entry} text={text} />
        </>
      ) : (
        <>
          <Readout entry={entry} probing={probing} text={text} topologyUnconfirmed={topologyUnconfirmed} />
          <Issues entry={entry} text={text} />
          {asks && whose}
          <div className="block">
            <div className="block-head">
              <h3 className="label">{text.switchInput}</h3>
              {canDeclare && (
                <div className="block-tools">
                  <button className="icon-btn" type="button" aria-label={text.ownEdit} title={text.ownEdit} aria-expanded={declaring} onClick={() => setDeclaring(!declaring)}>
                    {icons.pencil}
                  </button>
                </div>
              )}
            </div>
            <InputKeys entry={entry} index={index} text={text} disabled={locked} apply={apply} />
            {/* A refusal from before the owner declared the inputs no longer says how things stand. */}
            {result?.input !== undefined && result.status && !(fixed.own && !fixed.issue && (result.status === "inputConflict" || result.status === "inputUnverified")) && (
              <p className="switch-line">
                <strong>{portName(entry, result.input)}</strong>
                <State kind={switchState(result.status)}>{text[result.status]}</State>
              </p>
            )}
            {fixed.own && !fixed.issue && entry.pendingInput === null && (
              <p className="fine">
                {text.ownKeysNote}
                {fixed.own.inputs.some((input) => input.seenAt === undefined) && ` ${text.ownKeysUnseen}`}
              </p>
            )}
            {declaring && canDeclare && <OwnInputsEditor entry={entry} text={text} close={() => setDeclaring(false)} />}
            {!fixed.own && entry.lastPorts.length > 0 && entry.pendingInput === null && !entry.mappingIssue && (
              <p className="fine">{staleList(entry) ? `${entry.reading?.portsUnavailable ? `${text.portsUnavailable} ` : ""}${text.cachedPorts}` : text.portsHint}</p>
            )}
          </div>
          {pictureOpen && <Picture entry={entry} text={text} />}
          {!asks && whose}
          <Crossings entry={entry} entries={entries} text={text} />
          <Elsewhere entry={entry} view={syncView} text={text} />
          <ReadButton entry={entry} probing={probing} disabled={locked} read={read} text={text} />
          <Facts entry={entry} text={text} />
        </>
      )}
    </section>
  );
}
