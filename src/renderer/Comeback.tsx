import { useEffect, useState } from "react";
import { idleComeback, type ComebackChange, type ComebackView } from "../shared/comeback";
import { inputLabel, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { useMonitorNames } from "./MonitorNames";
import { Glyph, State, switchState } from "./status";
import { portName } from "./format";

export function useComeback() {
  const [view, setView] = useState<ComebackView>(idleComeback("notify"));
  useEffect(() => {
    let live = true;
    window.api.getComeback().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onComeback(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  return view;
}

const confirmed = (change: ComebackChange) => change.status === "switchConfirmed" || change.status === "alreadyActive";

// Coming back to this computer, above the map: what moved by itself while the owner was away, with the way to bring
// it back; then how each switch back went. Nothing here switches on its own: that is the "bring back" setting.
export function ComebackNotice({ view, entries, text }: { view: ComebackView; entries: InventoryEntry[]; text: Messages }) {
  const names = useMonitorNames();
  if (view.stage === "idle") return null;
  const describe = (change: ComebackChange) => {
    const entry = entries.find((item) => item.target.id === change.id && item.target.name === change.name);
    const port = (code: number) => (entry ? portName(entry, code) : inputLabel(code));
    return { name: names.forAssignment({ path: change.id, name: change.name }) || change.name, port };
  };
  const dismiss = (
    <button className="btn quiet" type="button" onClick={() => void window.api.dismissComeback().catch(() => {})}>
      {text.comebackDismiss}
    </button>
  );
  if (view.stage === "restoring")
    return (
      <div className="notice comeback" role="status">
        <State kind="running">{text.comebackRestoring}</State>
      </div>
    );
  if (view.stage === "done" && !view.changes.length)
    return (
      <div className="notice comeback" role="status">
        <span>{text.comebackHomeNothing}</span>
        {dismiss}
      </div>
    );
  const found = view.stage === "found";
  const failed = !found && view.changes.some((change) => !confirmed(change));
  return (
    <div className={found || failed ? "notice warn comeback" : "notice comeback"} role={found ? "alert" : "status"}>
      {found && <Glyph kind="error" />}
      <div className="comeback-text">
        <strong>{found ? text.comebackFound : view.requested ? text.comebackHomeDone : text.comebackDone}</strong>
        <ul>
          {view.changes.map((change) => {
            const { name, port } = describe(change);
            return (
              <li key={change.id}>
                <b>{name}</b>
                <span className="num">{found ? `${port(change.from)} → ${change.to === null ? "?" : port(change.to)}` : port(change.from)}</span>
                {change.status && <State kind={switchState(change.status)}>{text[change.status]}</State>}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="comeback-actions">
        {found && (
          <button className="btn primary" type="button" onClick={() => void window.api.restoreComeback().catch(() => {})}>
            {text.comebackBring}
          </button>
        )}
        {dismiss}
      </div>
    </div>
  );
}
