import { useState, type ReactNode } from "react";
import { isBuiltIn, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import type { Assignment } from "../shared/profiles";
import type { SwitchResult } from "./SwitchResults";
import { BuiltInNote, Facts, Issues, PanelHead, ReadButton, Readout } from "./TargetDetails";
import { InputKeys } from "./InputKeys";
import { NameEditor } from "./NameEditor";
import { useMonitorNames } from "./MonitorNames";
import { State, switchState } from "./status";
import { icons } from "./icons";
import { portName, staleList } from "./format";
import { ComputerNames } from "./ComputerNames";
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
}) {
  const { target, online } = entry;
  const names = useMonitorNames();
  const [renaming, setRenaming] = useState(false);
  const canRename = online && target.pathKnown && !!target.name && names.status === "ready";
  const builtIn = isBuiltIn(target);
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
          <div className="block">
            <h3 className="label">{text.switchInput}</h3>
            <InputKeys entry={entry} index={index} text={text} disabled={locked} apply={apply} />
            {result?.input !== undefined && result.status && (
              <p className="switch-line">
                <strong>{portName(entry, result.input)}</strong>
                <State kind={switchState(result.status)}>{text[result.status]}</State>
              </p>
            )}
            {entry.lastPorts.length > 0 && entry.pendingInput === null && !entry.mappingIssue && (
              <p className="fine">{staleList(entry) ? `${entry.reading?.portsUnavailable ? `${text.portsUnavailable} ` : ""}${text.cachedPorts}` : text.portsHint}</p>
            )}
          </div>
          {pictureOpen && <Picture entry={entry} text={text} />}
          <ComputerNames entry={entry} text={text} />
          <Crossings entry={entry} entries={entries} text={text} />
          <Elsewhere entry={entry} view={syncView} text={text} />
          <ReadButton entry={entry} probing={probing} disabled={locked} read={read} text={text} />
          <Facts entry={entry} text={text} />
        </>
      )}
    </section>
  );
}
