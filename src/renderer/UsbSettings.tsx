import { useEffect, useRef, useState } from "react";
import type { Messages } from "../shared/locale";
import { emptyUsbView, type UsbDevice, type UsbSettings as Settings, type UsbView } from "../shared/usbFollow";
import { State, type StateKind } from "./status";
import { Segmented } from "./ui";

export function useUsb() {
  const [view, setView] = useState<UsbView>(emptyUsbView);
  useEffect(() => {
    let live = true;
    window.api.getUsb().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onUsb(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  return { view, setView };
}
/** Saved profiles by name, kept up to date, for the two choices of the follower. */
function useProfileNames() {
  const [profiles, setProfiles] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let live = true;
    window.api.listProfiles().then(
      (listing) => live && setProfiles(listing.profiles),
      () => {},
    );
    const off = window.api.onProfiles((listing) => setProfiles(listing.profiles));
    return () => {
      live = false;
      off();
    };
  }, []);
  return profiles;
}
const time = (at: number) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
const keyText = (key: string) => key.replace("VID_", "VID ").replace("&PID_", " · PID ");

/** How following the switch stands, in one line: for the page and for the tile that leads to it. */
export function usbLine(view: UsbView, text: Messages): { kind: StateKind; label: string } {
  const { settings } = view;
  if (!settings.device) return { kind: "idle", label: text.wayUsbNoDevice };
  if (!settings.enabled) return { kind: "idle", label: text.usbOff };
  if (!view.available) return { kind: "error", label: text.usbUnavailable };
  if (view.present === null) return { kind: "running", label: text.usbLooking };
  const since = view.since ? `, ${text.usbSince} ${time(view.since)}` : "";
  return view.present ? { kind: "confirmed", label: `${text.usbHere}${since}` } : { kind: "idle", label: `${text.usbAway}${since}` };
}

// The devices plugged in now, looked at every second while the list is open. One that vanished or appeared since it
// opened is marked: pressing the switch's button is how the owner tells which device goes through it.
function Chooser({ chosen, pick, text }: { chosen: string | undefined; pick: (device: UsbDevice) => void; text: Messages }) {
  const [devices, setDevices] = useState<UsbDevice[] | null>(null);
  const first = useRef<UsbDevice[] | null>(null);
  const seen = useRef(new Map<string, UsbDevice>());
  useEffect(() => {
    let live = true;
    const look = () =>
      window.api.listUsbDevices().then(
        (list) => {
          if (!live) return;
          first.current ??= list;
          for (const device of list) seen.current.set(device.key, device);
          setDevices(list);
        },
        () => live && setDevices([]),
      );
    void look();
    const timer = setInterval(() => void look(), 1_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  if (!devices) return <State kind="running">{text.usbLooking}</State>;
  const now = new Set(devices.map((device) => device.key));
  const before = new Set((first.current ?? []).map((device) => device.key));
  // Everything seen since the list opened stays listed: the device that left with the switch is the one to pick.
  const rows = [...seen.current.values()].sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key));
  return (
    <div className="usb-chooser">
      <p className="fine">{text.usbChooseHint}</p>
      {rows.length ? (
        <ul className="usb-devices">
          {rows.map((device) => {
            const changed = now.has(device.key) !== before.has(device.key);
            return (
              <li key={device.key}>
                <button
                  type="button"
                  className="usb-device"
                  aria-pressed={device.key === chosen}
                  data-changed={changed || undefined}
                  data-away={!now.has(device.key) || undefined}
                  onClick={() => pick(device)}
                >
                  <strong>{device.name || text.usbUnnamed}</strong>
                  <span className="device-id">{keyText(device.key)}</span>
                  {changed && <span className="tag">{text.usbChanged}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="fine">{text.usbNone}</p>
      )}
    </div>
  );
}

// Following a button USB switch: off until the owner turns it on and picks the device that goes with the switch.
export function UsbSettings({ text }: { text: Messages }) {
  const { view, setView } = useUsb();
  const profiles = useProfileNames();
  const [choosing, setChoosing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { settings } = view;
  async function update(patch: Partial<Settings>) {
    setFailed(false);
    try {
      setView(await window.api.setUsb(patch));
    } catch {
      setFailed(true);
    }
  }
  const line = usbLine(view, text);
  const choice = (label: string, value: string | null, set: (id: string | null) => void) => (
    <div className="pref">
      <span className="pref-name">
        <span>{label}</span>
        <small>{text.usbApply}</small>
      </span>
      <select className="field" aria-label={label} value={value ?? ""} onChange={(event) => set(event.currentTarget.value || null)}>
        <option value="">{text.usbNothing}</option>
        {profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.name}
          </option>
        ))}
        {value && !profiles.some((profile) => profile.id === value) && <option value={value}>{text.usbGone}</option>}
      </select>
    </div>
  );
  return (
    <section className="block usb-settings">
      <h2 className="label" data-find="usb">
        {text.wayUsb}
      </h2>
      <p className="muted">{text.usbIntro}</p>
      <div className="prefs">
        <div className="pref">
          <span className="pref-name">
            <span>{text.usbFollow}</span>
            <State kind={line.kind}>{line.label}</State>
          </span>
          <Segmented
            label={text.usbFollow}
            value={settings.enabled ? "yes" : "no"}
            // Without a device there is nothing to follow: Yes opens the list to pick one first.
            onChange={(value) => (value === "yes" && !settings.device ? setChoosing(true) : void update({ enabled: value === "yes" }))}
            options={[
              { value: "yes", label: text.ownYes },
              { value: "no", label: text.ownNo },
            ]}
          />
        </div>
        <div className="pref">
          <span className="pref-name">
            <span>{text.usbDevice}</span>
            {settings.device ? (
              <small>
                {settings.device.name || text.usbUnnamed} <span className="device-id">{keyText(settings.device.key)}</span>
              </small>
            ) : (
              <small>{text.usbNoDevice}</small>
            )}
          </span>
          <button className="btn" type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            {choosing ? text.cancel : settings.device ? text.usbChooseOther : text.usbChoose}
          </button>
        </div>
      </div>
      {choosing && (
        <Chooser
          chosen={settings.device?.key}
          text={text}
          pick={(device) => {
            setChoosing(false);
            // Picked after asking to follow: following starts with it.
            void update({ device, enabled: true });
          }}
        />
      )}
      <div className="prefs">
        {choice(text.usbArrive, settings.arrive, (arrive) => void update({ arrive }))}
        {choice(text.usbLeave, settings.leave, (leave) => void update({ leave }))}
      </div>
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.usbSaveError}</span>
        </p>
      )}
      {view.last && (
        <p className="fine usb-last">
          {view.last.way === "arrived" ? text.usbLastArrived : text.usbLastLeft} {time(view.last.at)} ·{" "}
          {view.last.profile === null ? text.usbLastNone : `${view.last.ran ? text.usbLastRan : text.usbLastNotRan} ${view.last.profile}`}
        </p>
      )}
      <p className="fine">
        {text.usbNote} {text.usbNoticeNote}
      </p>
    </section>
  );
}

/** The DeskHop board: whether one is plugged in, and what DeskSwitch can and cannot do with it yet. */
export function DeskhopNote({ view, text }: { view: UsbView; text: Messages }) {
  return (
    <section className="block usb-settings">
      <h2 className="label" data-find="deskhop">
        {text.wayDeskhop}
      </h2>
      <p className="muted">{text.deskhopIntro}</p>
      <p>
        <State kind={view.deskhop ? "confirmed" : "unavailable"}>{view.deskhop ? text.wayDeskhopFound : text.wayDeskhopNone}</State>
      </p>
      <p className="fine">{view.deskhop ? text.deskhopFound : text.deskhopNone}</p>
    </section>
  );
}
