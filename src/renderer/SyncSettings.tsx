import { useEffect, useRef, useState } from "react";
import type { Messages } from "../shared/locale";
import { pairingCode } from "../shared/sync";
import { newerVersion } from "../shared/stagedUpdate";
import type { Sync } from "./useSync";
import { Segmented } from "./ui";
import { State } from "./status";

// DeskSwitch Sync in Settings: the switch, the pairing card with the code both screens show, the paired computers and
// the ones found on the network. Pairing happens only when the owner confirms the same code on both computers.
export function SyncSettings({ sync, text }: { sync: Sync; text: Messages }) {
  const { view } = sync;
  const pairing = view.pairing;
  const unpaired = view.devices.filter((device) => !device.paired);
  // This computer's version, to tell when a paired one runs another: some things between them need the same one.
  const [version, setVersion] = useState("");
  useEffect(() => {
    window.api.getVersion().then(setVersion, () => {});
  }, []);
  // A connected computer behind this one is told once, under the list: what this version brings may not work with it.
  const behind = view.peers.filter((peer) => peer.online && peer.state && !!version && (!peer.state.version || newerVersion(version, peer.state.version)));
  // A pairing request may arrive while this section is scrolled away: bring the code into view.
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pairing?.stage === "confirm") card.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [pairing?.stage]);
  return (
    <section className="block sync" aria-labelledby="sync-heading">
      <div className="block-head" data-find="sync">
        <h2 id="sync-heading" className="label">
          {text.sync}
        </h2>
        <div className="block-tools">
          <Segmented
            label={text.sync}
            value={view.enabled ? "on" : "off"}
            onChange={(value) => sync.setEnabled(value === "on")}
            options={[
              { value: "off", label: text.syncOffLabel },
              { value: "on", label: text.syncOnLabel },
            ]}
          />
        </div>
      </div>
      <p className="muted">{text.syncIntro}</p>
      {view.me.name && (
        <p className="fine">
          {text.syncThis}: <span className="num">{view.me.name}</span>
        </p>
      )}
      {view.problem && (
        <p className="notice warn" role="alert">
          <span>{text.syncProblem}</span>
        </p>
      )}
      {pairing && (
        <div ref={card} className="pairing" role="status" data-stage={pairing.stage}>
          <span className="label">
            {pairing.role === "responder" && pairing.stage === "confirm" ? `${text.syncRequest} · ` : ""}
            {text.syncPairingWith} {pairing.name}
          </span>
          {pairing.code && <strong className="pairing-code num">{pairingCode(pairing.code)}</strong>}
          <p className="fine">
            {pairing.stage === "connecting"
              ? text.syncConnecting
              : pairing.stage === "confirm"
                ? text.syncCompare
                : pairing.stage === "waiting"
                  ? text.syncWaiting
                  : pairing.stage === "done"
                    ? text.syncDone
                    : text.syncFailed}
          </p>
          {pairing.stage === "confirm" && (
            <div className="rename-actions">
              <button className="btn primary" type="button" onClick={() => sync.answer(true)}>
                {text.syncCodesMatch}
              </button>
              <button className="btn" type="button" onClick={() => sync.answer(false)}>
                {text.cancel}
              </button>
            </div>
          )}
        </div>
      )}
      <div className="sync-list">
        <h3 className="label">{text.syncPaired}</h3>
        {view.peers.length ? (
          <ul>
            {view.peers.map((peer) => (
              <li key={peer.id} className="sync-row">
                <strong>{peer.name}</strong>
                <State kind={peer.online ? "confirmed" : "unavailable"}>{peer.online ? text.syncOnline : text.syncOffline}</State>
                {peer.state && (
                  <span
                    className="sync-version"
                    data-differs={(!!version && peer.state.version !== version) || undefined}
                    title={version && peer.state.version !== version ? `${text.syncVersionDiffers} (${version})` : undefined}
                  >
                    <span className="num">{peer.state.version ?? text.syncVersionOld}</span>
                    {!!version && peer.state.version !== version && <span className="sr-only"> · {text.syncVersionDiffers}</span>}
                  </span>
                )}
                <button className="btn quiet" type="button" onClick={() => sync.unpair(peer.id)}>
                  {text.syncUnpair}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fine">{text.syncNone}</p>
        )}
        {behind.map((peer) => (
          <p key={peer.id} className="fine">
            {text.syncVersionBehind.replace("{name}", peer.name).replace("{version}", version)}
          </p>
        ))}
      </div>
      {view.enabled && (
        <div className="sync-list">
          <h3 className="label">{text.syncNearby}</h3>
          {unpaired.length ? (
            <ul>
              {unpaired.map((device) => (
                <li key={device.id} className="sync-row">
                  <strong>{device.name}</strong>
                  <span className="num muted">{device.address}</span>
                  <button className="btn" type="button" disabled={!!pairing && pairing.stage !== "done" && pairing.stage !== "failed"} onClick={() => sync.pair(device.id)}>
                    {text.syncPair}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fine">{text.syncSearching}</p>
          )}
          <p className="hint">{text.syncFirewall}</p>
        </div>
      )}
    </section>
  );
}
