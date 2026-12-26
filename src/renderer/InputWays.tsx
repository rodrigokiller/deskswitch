import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import type { InventoryEntry } from "../shared/monitor";
import type { SyncView } from "../shared/sync";
import { InputSettings } from "./InputSettings";
import { icons } from "./icons";
import { DeskhopNote, UsbSettings, useUsb } from "./UsbSettings";
import type { PreferenceState } from "./usePreferences";

export type OtherWay = "usb" | "deskhop";

// Keyboard and mouse in Settings. The network way (DeskSwitch Input) is the page; a button USB switch that is only
// followed and a DeskHop board have their own pages behind it, reached from More options or from their row while in use.
// The search of Settings can lead to one of those pages, or back from one left open (`jump`, counted so that the same
// place can be asked for twice).
export function InputWays({
  sync,
  entries,
  prefs,
  openMonitors,
  jump,
  text,
}: {
  sync: SyncView;
  entries: InventoryEntry[];
  prefs: PreferenceState;
  openMonitors: () => void;
  jump?: { way?: OtherWay | undefined; count: number } | undefined;
  text: Messages;
}) {
  const [way, setWay] = useState<OtherWay | null>(jump?.way ?? null);
  useEffect(() => {
    if (jump) setWay(jump.way ?? null);
  }, [jump?.count]);
  const usb = useUsb().view;
  // One look at the USB when the page opens: it also says whether a DeskHop board is there.
  useEffect(() => {
    void window.api.listUsbDevices().catch(() => {});
  }, []);
  if (way)
    return (
      <div className="ways-page">
        <button className="btn quiet small way-back" type="button" onClick={() => setWay(null)}>
          {icons.back}
          {text.inputTitle}
        </button>
        {way === "usb" ? <UsbSettings text={text} /> : <DeskhopNote view={usb} text={text} />}
      </div>
    );
  return <InputSettings sync={sync} entries={entries} usb={usb} prefs={prefs} openWay={setWay} openMonitors={openMonitors} text={text} />;
}
