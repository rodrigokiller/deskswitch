import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import type { InventoryEntry } from "../shared/monitor";
import type { SyncView } from "../shared/sync";
import { InputSettings } from "./InputSettings";
import { State, type StateKind } from "./status";
import { useInput } from "./useInput";
import { DeskhopNote, UsbSettings, usbLine, useUsb } from "./UsbSettings";

type Way = "network" | "usb" | "deskhop";

// Keyboard and mouse in Settings: the ways they reach the other computers, side by side, each with its state. The
// network is DeskSwitch Input; a button USB switch is only followed; a DeskHop board is told apart when plugged in.
export function InputWays({ sync, entries, text }: { sync: SyncView; entries: InventoryEntry[]; text: Messages }) {
  const [way, setWay] = useState<Way>("network");
  const input = useInput().view;
  const usb = useUsb().view;
  // One look at the USB when the page opens: it also says whether a DeskHop board is there.
  useEffect(() => {
    void window.api.listUsbDevices().catch(() => {});
  }, []);
  const follow = usbLine(usb, text);
  const mode = input.settings.mode;
  const ways: { id: Way; name: string; kind: StateKind; label: string; absent?: boolean }[] = [
    { id: "network", name: text.wayNetwork, kind: mode === "off" ? "idle" : "confirmed", label: { off: text.inputOff, receive: text.inputReceive, both: text.inputBoth }[mode] },
    {
      id: "usb",
      name: text.wayUsb,
      kind: follow.kind,
      label: usb.settings.enabled && usb.settings.device && usb.available ? text.wayUsbOn : !usb.settings.device ? text.wayUsbNoDevice : usb.settings.enabled ? follow.label : text.wayUsbOff,
    },
    { id: "deskhop", name: text.wayDeskhop, kind: usb.deskhop ? "confirmed" : "unavailable", label: usb.deskhop ? text.wayDeskhopFound : text.wayDeskhopNone, absent: !usb.deskhop },
  ];
  return (
    <div className="ways-page">
      <section className="block">
        <h2 className="label">{text.inputTitle}</h2>
        <p className="muted">{text.waysIntro}</p>
        <div className="ways" role="group" aria-label={text.waysLabel}>
          {ways.map((item) => (
            <button key={item.id} type="button" className="way" aria-pressed={way === item.id} data-absent={item.absent || undefined} onClick={() => setWay(item.id)}>
              <strong>{item.name}</strong>
              <State kind={item.kind}>{item.label}</State>
            </button>
          ))}
        </div>
      </section>
      {way === "network" && <InputSettings sync={sync} entries={entries} text={text} heading={text.wayNetwork} />}
      {way === "usb" && <UsbSettings text={text} />}
      {way === "deskhop" && <DeskhopNote view={usb} text={text} />}
    </div>
  );
}
