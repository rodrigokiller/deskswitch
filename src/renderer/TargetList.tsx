import type { InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { connection, mode, ordinal, portName, unnamed } from "./format";
import { State, communication, inputState } from "./status";
import { useMonitorNames } from "./MonitorNames";

interface ListProps {
  entries: InventoryEntry[];
  selected?: string;
  select: (id: string) => void;
  text: Messages;
}

// Ordinal keys. They reach every target, including clones that overlap and targets Windows did not place. The last
// key, when there is more than one monitor, selects all of them at once (brightness of every monitor together).
export const allMonitors = "*";
export function Rail({ entries, selected, select, text, all }: ListProps & { all?: boolean }) {
  const names = useMonitorNames();
  return (
    <div className="rail" role="group" aria-label={text.inventory}>
      {entries.map((entry, index) => {
        const name = names.forTarget(entry.target) || unnamed(entry.target, text);
        return (
          <button
            key={entry.target.id}
            type="button"
            aria-pressed={entry.target.id === selected}
            aria-label={`${ordinal(index)} ${name}${entry.online ? "" : ` · ${text.absent}`}`}
            title={entry.online ? name : `${name} · ${text.absent}`}
            data-offline={!entry.online || undefined}
            onClick={() => select(entry.target.id)}
          >
            {ordinal(index)}
          </button>
        );
      })}
      {all && (
        <button type="button" className="rail-all" aria-pressed={selected === allMonitors} title={text.allMonitorsTitle} aria-label={text.allMonitorsTitle} onClick={() => select(allMonitors)}>
          {text.allMonitors}
        </button>
      )}
    </div>
  );
}

export function TargetTable({ entries, selected, select, text, busy, topologyUnconfirmed }: ListProps & { busy: string | null; topologyUnconfirmed: boolean }) {
  const names = useMonitorNames();
  return (
    <div className="targets">
      <div className="targets-head label" aria-hidden="true">
        <span />
        <span>{text.monitor}</span>
        <span className="wide-only">{text.activePath}</span>
        <span className="wide-only">{text.resolution}</span>
        <span>{text.input}</span>
        <span>{text.communication}</span>
      </div>
      <ul>
        {entries.map((entry, index) => {
          const { target, lastInput } = entry,
            state = communication(entry, busy === target.id, text);
          return (
            <li key={target.id}>
              <button type="button" className="target-row" aria-pressed={target.id === selected} onClick={() => select(target.id)}>
                <span className="ord">{ordinal(index)}</span>
                <span className="target-name">
                  <strong>{names.forTarget(target) || unnamed(target, text)}</strong>
                  <small className="num">{target.source || text.noData}</small>
                </span>
                <span className="wide-only clip">
                  {connection(target.connector, text)}
                  {(!entry.online || topologyUnconfirmed) && ` · ${text.lastKnown}`}
                </span>
                <span className="wide-only clip num">{mode(target, text)}</span>
                <State kind={inputState(entry)}>{lastInput === null ? text.unknown : portName(entry, lastInput)}</State>
                <State kind={state.kind}>{state.label}</State>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
