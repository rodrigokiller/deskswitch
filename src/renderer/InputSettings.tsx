import { useState } from "react";
import type { Messages } from "../shared/locale";
import { inputOptionsChanged, inputOptionsReset, peerWay, type InputMode, type InputOption, type InputSettings as Settings, type Side, type WayIssue } from "../shared/input";
import type { InventoryEntry } from "../shared/monitor";
import type { SyncView } from "../shared/sync";
import type { UsbView } from "../shared/usbFollow";
import { BlockHead, MoreOptions, Segmented, type OptionState, type ResetOffer } from "./ui";
import { State, type StateKind } from "./status";
import { useInput } from "./useInput";
import { useMonitorNames } from "./MonitorNames";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { LockScreenRow, useLockService } from "./LockScreenRow";
import { InputHistoryKey } from "./InputHistory";
import { Shortcut } from "./ShortcutField";
import { usbLine } from "./UsbSettings";
import type { OtherWay } from "./InputWays";
import type { PreferenceState } from "./usePreferences";

// DeskSwitch Input in Settings. In view: what this computer does with keyboard and mouse, how it stands now, and for
// each paired computer whether the cursor gets there and through what. What is set once and left alone (following the
// screens, reaching the lock screen, a side for a computer no shared screen leads to, the other ways) waits in More
// options, whose closed row says how each stands and whose last line puts back what one choice sets. Off until the
// owner turns it on.
export function InputSettings({
  sync,
  entries,
  usb,
  prefs,
  openWay,
  openMonitors,
  text,
}: {
  sync: SyncView;
  entries: InventoryEntry[];
  usb: UsbView;
  prefs: PreferenceState;
  openWay: (way: OtherWay) => void;
  openMonitors: () => void;
  text: Messages;
}) {
  const { view, setView } = useInput();
  const [failed, setFailed] = useState(false);
  const names = useMonitorNames();
  const lock = useLockService();
  // Every input that carries a computer name, with whether its monitor is on this desktop now: what tells why no
  // screen leads to a paired computer.
  const { assignments } = useInputComputerAssignments();
  const named = assignments.map((item) => ({
    computer: item.computer,
    listed: entries.some((entry) => entry.online && entry.target.id.toLowerCase() === item.path.toLowerCase() && entry.target.name === item.model),
  }));
  const wayIssues: Record<WayIssue, string> = { unnamed: text.inputWayUnnamed, elsewhere: text.inputWayElsewhere, gone: text.inputWayGone };
  const { settings, state } = view;
  const both = settings.mode === "both";
  async function update(patch: Partial<Settings>) {
    setFailed(false);
    try {
      setView(await window.api.setInput(patch));
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  const sideNames: Record<Side, string> = { left: text.inputSideLeft, right: text.inputSideRight, top: text.inputSideTop, bottom: text.inputSideBottom };
  const bySide: Record<Side, string> = { left: text.inputBySideLeft, right: text.inputBySideRight, top: text.inputBySideTop, bottom: text.inputBySideBottom };
  const list = new Intl.ListFormat(document.documentElement.lang || undefined, { style: "long", type: "conjunction" });
  const line: { kind: StateKind; label: string } =
    state.role === "sending"
      ? { kind: "confirmed", label: `${text.inputSending} ${state.name}` }
      : state.role === "receiving"
        ? { kind: "confirmed", label: `${text.inputReceiving} ${state.name}` }
        : { kind: "confirmed", label: text.inputHere };
  const keys = prefs.view?.shortcuts;
  const usable = (action: "home" | "input") => (keys?.[action] && !prefs.view?.refusedShortcuts.includes(action) ? keys[action] : null);
  const home = usable("home");
  const only = usable("input");
  // The other ways: in view while in use, in More options otherwise.
  const follow = usbLine(usb, text);
  const usbInUse = usb.settings.enabled && !!usb.settings.device;
  const usbShort = usbInUse && usb.available ? text.wayUsbOn : !usb.settings.device ? text.wayUsbNoDevice : usb.settings.enabled ? follow.label : text.wayUsbOff;
  const usbRow = (
    <li key="usb">
      <strong>{text.wayUsb}</strong>
      <span className="way-row">
        <State kind={follow.kind}>{follow.label}</State>
        <button className="btn small" type="button" aria-label={`${text.inputWayOpen}: ${text.wayUsb}`} onClick={() => openWay("usb")}>
          {text.inputWayOpen}
        </button>
      </span>
    </li>
  );
  const deskhopRow = (
    <li key="deskhop">
      <strong>{text.wayDeskhop}</strong>
      <span className="way-row">
        <State kind={usb.deskhop ? "confirmed" : "unavailable"}>{usb.deskhop ? text.wayDeskhopFound : text.wayDeskhopNone}</State>
        <button className="btn small" type="button" aria-label={`${text.inputWayOpen}: ${text.wayDeskhop}`} onClick={() => openWay("deskhop")}>
          {text.inputWayOpen}
        </button>
      </span>
    </li>
  );
  const placed = sync.peers.filter((peer) => settings.neighbors[peer.id]);
  const installed = lock.view.state !== "absent";
  const parts: OptionState[] = [
    ...(both
      ? [
          { label: text.inputFollow, value: settings.follow ? text.inputSumYes : text.inputSumNo, changed: !settings.follow },
          {
            label: text.inputWhere,
            value: placed.length ? placed.map((peer) => `${peer.name} ${sideNames[settings.neighbors[peer.id]!].toLocaleLowerCase()}`).join(", ") : text.inputSumScreens,
            changed: placed.length > 0,
          },
        ]
      : []),
    ...(settings.mode !== "off"
      ? [
          {
            label: text.inputSumLock,
            value: !installed
              ? text.inputSumLockOff
              : lock.view.state === "stopped"
                ? text.inputLockStopped.toLocaleLowerCase()
                : lock.view.outdated
                  ? text.inputLockOutdated.toLocaleLowerCase()
                  : text.inputSumLockOn,
            changed: installed,
          },
        ]
      : []),
    ...(usbInUse ? [] : [{ label: text.wayUsb, value: usbShort.toLocaleLowerCase() }]),
    ...(usb.deskhop ? [] : [{ label: text.wayDeskhop, value: text.wayDeskhopNone.toLocaleLowerCase() }]),
  ];
  // Back to the default: following the screens and the sides. The lock screen service stays: taking it out asks Windows.
  const pairedIds = sync.peers.map((peer) => peer.id);
  const optionNames: Record<InputOption, string> = { follow: text.inputFollow, neighbors: text.inputWhere };
  const reset: ResetOffer = {
    changed: inputOptionsChanged(settings, pairedIds).map((option) => optionNames[option]),
    run: async () => {
      const { apply, undo } = inputOptionsReset(settings, pairedIds);
      return (await update(apply)) ? () => update(undo) : null;
    },
  };
  return (
    <section className="block input-settings">
      <BlockHead title={<h2 className="label">{text.inputTitle}</h2>} help={`${text.inputIntro} ${text.inputNote}`} text={text} find="input" />
      <div className="prefs">
        <div className="pref" data-find="input-mode">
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
      </div>
      {settings.mode === "off" ? (
        <p className="muted">{text.inputOffNote}</p>
      ) : (
        <>
          <p className="input-state">
            <State kind={line.kind}>{line.label}</State>
          </p>
          {view.rivals.length > 0 && (
            <p className="notice warn" role="alert">
              <span>
                <strong>{view.rivals.join(", ")}</strong> {text.inputRivals}
              </span>
            </p>
          )}
          {view.problem === "capture" && both && (
            <p className="notice warn" role="alert">
              <span>{text.inputCaptureProblem}</span>
            </p>
          )}
          {both &&
            (sync.peers.length ? (
              <ul className="cursor-list">
                {sync.peers.map((peer) => {
                  const accepts = !!peer.state?.input?.accepts;
                  const way = peerWay(peer, view.portals, settings.neighbors, named);
                  const screens = view.portals
                    .filter((portal) => portal.peer === peer.id)
                    .map((portal) => names.forAssignment({ path: portal.screen, name: portal.model }) || portal.model || text.name);
                  const side = way.side ? bySide[way.side] : "";
                  const through = screens.length
                    ? `${(screens.length > 1 ? text.inputWayMany : text.inputWayOne).replace("{screens}", list.format(screens))}${side ? ` ${text.inputWayAlso.replace("{side}", side)}` : ""}`
                    : side && text.inputWaySide.replace("{side}", side);
                  return (
                    <li key={peer.id}>
                      <strong>{peer.name}</strong>
                      {!peer.online ? (
                        <State kind="unavailable">{text.inputPeerOffline}</State>
                      ) : !accepts ? (
                        <State kind="unknown">{text.inputPeerOff}</State>
                      ) : through ? (
                        <State kind="confirmed">{through}</State>
                      ) : (
                        <State kind="unknown">{text.inputNoWay}</State>
                      )}
                      {peer.online && accepts && way.issue && (
                        <p className="input-way">
                          <span className="fine">{wayIssues[way.issue].replaceAll("{name}", peer.name)}</span>
                          {way.issue === "unnamed" && (
                            <button className="btn small" type="button" onClick={openMonitors}>
                              {text.inputWayTell}
                            </button>
                          )}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="fine">{text.inputNoPeers}</p>
            ))}
          {(home || only) && (
            <p className="keys-line">
              {home && (
                <span>
                  <Shortcut accelerator={home} text={text} />
                  {text.inputKeyHome}
                </span>
              )}
              {only && (
                <span>
                  <Shortcut accelerator={only} text={text} />
                  {text.inputKeyOnly}
                </span>
              )}
            </p>
          )}
        </>
      )}
      {(usbInUse || usb.deskhop) && (
        <ul className="cursor-list">
          {usbInUse && usbRow}
          {usb.deskhop && deskhopRow}
        </ul>
      )}
      <MoreOptions id="input" parts={parts} reset={reset} text={text}>
        {both && (
          <div className="prefs">
            <div className="pref" data-find="input-follow">
              <span className="pref-name">
                {text.inputFollow}
                <small>{text.inputFollowNote}</small>
              </span>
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
          </div>
        )}
        {settings.mode !== "off" && <LockScreenRow service={lock} text={text} />}
        {both && sync.peers.length > 0 && (
          <>
            <h3 className="label">{text.inputWhere}</h3>
            <p className="fine">{text.inputWhereNote}</p>
            <ul className="input-peers" data-find="input-where">
              {sync.peers.map((peer) => (
                <li key={peer.id}>
                  <strong>{peer.name}</strong>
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
                    <option value="none">{text.inputSideNone}</option>
                    {(Object.keys(sideNames) as Side[]).map((side) => (
                      <option key={side} value={side}>
                        {sideNames[side]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </>
        )}
        {(!usbInUse || !usb.deskhop) && (
          <>
            <h3 className="label">{text.inputOtherWays}</h3>
            <ul className="cursor-list">
              {!usbInUse && usbRow}
              {!usb.deskhop && deskhopRow}
            </ul>
          </>
        )}
      </MoreOptions>
      <div className="input-history-row" data-find="input-history">
        {view.last ? (
          <p className="fine">
            {view.last.role === "sent" ? text.inputLastSent : text.inputLastReceived} {view.last.name}:{" "}
            <span className="num">
              {view.last.events} {text.inputEvents}
            </span>
            {view.last.secure && `. ${(view.last.role === "sent" ? text.inputLastShutSent : text.inputLastShutReceived).replaceAll("{name}", view.last.name)}`}
          </p>
        ) : (
          <span />
        )}
        <InputHistoryKey diary={view.diary} computer={sync.me.name} peers={sync.peers} text={text} />
      </div>
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.inputError}</span>
        </p>
      )}
    </section>
  );
}
