import { useState } from "react";
import type { Messages } from "../shared/locale";
import type { InputMode, InputSettings as Settings, Side } from "../shared/input";
import type { SyncView } from "../shared/sync";
import { Segmented } from "./ui";
import { State, type StateKind } from "./status";
import { useInput } from "./useInput";
import { useMonitorNames } from "./MonitorNames";

// DeskSwitch Input in Settings: what this computer does with keyboard and mouse, where each paired computer sits,
// following the screens, and how it stands now. Off until the owner turns it on.
export function InputSettings({ sync, text }: { sync: SyncView; text: Messages }) {
  const { view, setView } = useInput();
  const [failed, setFailed] = useState(false);
  const names = useMonitorNames();
  const { settings, state } = view;
  async function update(patch: Partial<Settings>) {
    setFailed(false);
    try {
      setView(await window.api.setInput(patch));
    } catch {
      setFailed(true);
    }
  }
  const sideOptions: { value: Side | "none"; label: string }[] = [
    { value: "none", label: text.inputSideNone },
    { value: "left", label: text.inputSideLeft },
    { value: "right", label: text.inputSideRight },
    { value: "top", label: text.inputSideTop },
    { value: "bottom", label: text.inputSideBottom },
  ];
  const line: { kind: StateKind; label: string } =
    state.role === "sending"
      ? { kind: "confirmed", label: `${text.inputSending} ${state.name}` }
      : state.role === "receiving"
        ? { kind: "confirmed", label: `${text.inputReceiving} ${state.name}` }
        : { kind: settings.mode === "off" ? "idle" : "confirmed", label: settings.mode === "off" ? text.inputOff : text.inputHere };
  return (
    <section className="block input-settings">
      <h2 className="label">{text.inputTitle}</h2>
      <p className="muted">{text.inputIntro}</p>
      <div className="prefs">
        <div className="pref">
          <span>{text.inputMode}</span>
          <Segmented<InputMode>
            label={text.inputMode}
            value={settings.mode}
            onChange={(mode) => void update({ mode })}
            options={[
              { value: "off", label: text.inputOff },
              { value: "receive", label: text.inputReceive },
              { value: "both", label: text.inputBoth },
            ]}
          />
        </div>
        {settings.mode === "both" && (
          <div className="pref">
            <span>{text.inputFollow}</span>
            <Segmented
              label={text.inputFollow}
              value={settings.follow ? "yes" : "no"}
              onChange={(value) => void update({ follow: value === "yes" })}
              options={[
                { value: "yes", label: text.awakeYes },
                { value: "no", label: text.awakeNo },
              ]}
            />
          </div>
        )}
      </div>
      {settings.mode === "both" && <p className="fine">{text.inputFollowNote}</p>}
      <p className="input-state">
        <State kind={line.kind}>{line.label}</State>
      </p>
      {view.problem === "capture" && settings.mode === "both" && (
        <p className="notice warn" role="alert">
          <span>{text.inputCaptureProblem}</span>
        </p>
      )}
      {settings.mode === "both" && (
        <>
          <h3 className="label">{text.inputWhere}</h3>
          {sync.peers.length ? (
            <ul className="input-peers">
              {sync.peers.map((peer) => {
                const accepts = !!peer.state?.input?.accepts;
                return (
                  <li key={peer.id}>
                    <span className="input-peer">
                      <strong>{peer.name}</strong>
                      {!peer.online ? <State kind="unavailable">{text.inputPeerOffline}</State> : !accepts ? <State kind="unknown">{text.inputPeerOff}</State> : null}
                    </span>
                    <select
                      className="field"
                      aria-label={`${text.inputWhere}: ${peer.name}`}
                      value={settings.neighbors[peer.id] ?? "none"}
                      onChange={(event) => {
                        const value = event.currentTarget.value as Side | "none";
                        const { [peer.id]: _old, ...rest } = settings.neighbors;
                        void update({ neighbors: value === "none" ? rest : { ...rest, [peer.id]: value } });
                      }}
                    >
                      {sideOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="fine">{text.inputNoPeers}</p>
          )}
          <h3 className="label">{text.inputPortals}</h3>
          {view.portals.length ? (
            <ul className="input-portals">
              {view.portals.map((portal) => (
                <li key={portal.screen}>
                  <span>{names.forAssignment({ path: portal.screen, name: portal.model }) || portal.model || text.name}</span>
                  <b>{portal.name}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">{text.inputNoPortals}</p>
          )}
        </>
      )}
      {view.last && (
        <p className="fine">
          {view.last.role === "sent" ? text.inputLastSent : text.inputLastReceived} {view.last.name}:{" "}
          <span className="num">
            {view.last.events} {text.inputEvents}
          </span>
        </p>
      )}
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.inputError}</span>
        </p>
      )}
      <p className="hint">{text.inputNote}</p>
    </section>
  );
}
