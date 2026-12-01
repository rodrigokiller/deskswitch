import { useState } from "react";
import { inputLabel, samsungInputLabel, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import type { SwitchStatus } from "../shared/inputSwitch";
import type { SyncMonitor, SyncPeer, SyncView } from "../shared/sync";
import { State, switchState } from "./status";
import { Glyph } from "./status";

// A name the other computer's owner gave the input comes first.
const portOf = (monitor: SyncMonitor, code: number) => monitor.labels?.find((item) => item.input === code)?.label ?? ((monitor.verified && samsungInputLabel(code)) || inputLabel(code));
const computerOf = (peer: SyncPeer, monitor: SyncMonitor, code: number) => peer.state?.computers.find((item) => item.physical === monitor.physical && item.input === code)?.computer;

// What the paired computers report about the selected monitor: same screen, matched by its EDID serial.
export function Elsewhere({ entry, view, text }: { entry: InventoryEntry; view: SyncView; text: Messages }) {
  const physical = entry.target.physical;
  const seen = physical ? view.peers.flatMap((peer) => (peer.online ? (peer.state?.monitors ?? []).filter((monitor) => monitor.physical === physical).map((monitor) => ({ peer, monitor })) : [])) : [];
  if (!seen.length) return null;
  return (
    <div className="block">
      <h3 className="label">{text.syncElsewhere}</h3>
      <ul className="computers">
        {seen.map(({ peer, monitor }) => (
          <li key={peer.id} className="computer-row">
            <strong>{peer.name}</strong>
            <span className="elsewhere-input">
              {text.syncSeesInput} {monitor.input !== null ? portOf(monitor, monitor.input) : text.unknown}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Monitors only a paired computer reaches, with that computer's keys. A click asks it to switch; it confirms by reading.
export function RemoteMonitors({ view, entries, text, locked }: { view: SyncView; entries: InventoryEntry[]; text: Messages; locked: boolean }) {
  const [pending, setPending] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, { input: number; status: SwitchStatus }>>({});
  const local = new Set(entries.map((entry) => entry.target.physical).filter(Boolean));
  const remote = view.peers.flatMap((peer) => (peer.online ? (peer.state?.monitors ?? []).filter((monitor) => !local.has(monitor.physical)).map((monitor) => ({ peer, monitor })) : []));
  if (!remote.length) return null;
  return (
    <section className="block remote" aria-labelledby="remote-heading">
      <h2 id="remote-heading" className="label">
        {text.syncRemote}
      </h2>
      <ul className="remote-list">
        {remote.map(({ peer, monitor }) => {
          const key = `${peer.id}/${monitor.physical}`;
          const result = results[key];
          return (
            <li key={key} className="remote-row">
              <div className="remote-id">
                <strong>{monitor.alias || monitor.model}</strong>
                <span className="fine">
                  {text.syncSwitchVia} {peer.name}
                </span>
              </div>
              <span className="remote-input">{monitor.input !== null ? portOf(monitor, monitor.input) : text.unknown}</span>
              <div className="keys" role="group" aria-label={`${text.syncSwitchVia} ${peer.name}: ${monitor.alias || monitor.model}`}>
                {monitor.inputs.map((code) => {
                  const port = portOf(monitor, code);
                  const computer = computerOf(peer, monitor, code);
                  const busy = pending === key && result?.input === code;
                  const current = monitor.input === code && pending !== key;
                  return (
                    <button
                      key={code}
                      type="button"
                      className="key"
                      aria-label={`${text.syncSwitchVia} ${peer.name} · ${monitor.alias || monitor.model} · ${port}`}
                      title={computer ? `${port} · ${computer}` : port}
                      aria-pressed={current || busy}
                      data-current={current || undefined}
                      data-pending={busy || undefined}
                      disabled={locked || pending !== null || current}
                      onClick={async () => {
                        setPending(key);
                        setResults((previous) => ({ ...previous, [key]: { input: code, status: "sentUnconfirmed" } }));
                        let status: SwitchStatus;
                        try {
                          status = await window.api.remoteSwitch(peer.id, monitor.physical, code);
                        } catch {
                          status = "deliveryUnknown";
                        }
                        setResults((previous) => ({ ...previous, [key]: { input: code, status } }));
                        setPending(null);
                      }}
                    >
                      {busy && <Glyph kind="running" />}
                      {port}
                    </button>
                  );
                })}
              </div>
              {result && pending !== key && (
                <p className="switch-line">
                  <strong>{portOf(monitor, result.input)}</strong>
                  <State kind={switchState(result.status)}>{text[result.status]}</State>
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="hint">{text.syncRemoteHint}</p>
    </section>
  );
}
