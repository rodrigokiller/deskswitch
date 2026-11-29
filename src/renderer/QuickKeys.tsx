import { useState } from "react";
import type { KnownDisplay } from "../shared/api";
import type { Messages } from "../shared/locale";
import type { InventoryEntry } from "../shared/monitor";
import type { SwitchStatus } from "../shared/inputSwitch";
import { InputKeys } from "./InputKeys";
import { State, switchState } from "./status";
import { portName } from "./format";

/** What the main process knows of a monitor, shaped as the main window's entry so the keys look and behave the same. */
export function knownEntry(item: KnownDisplay, pendingInput: number | null): InventoryEntry {
  return {
    target: item.target,
    online: true,
    stale: !!item.stale,
    reading:
      item.input === null && !item.verifiedSamsungInputs ? null : { input: item.input, advertised: null, issue: null, at: 0, ...(item.verifiedSamsungInputs ? { verifiedSamsungInputs: true } : {}) },
    lastPorts: item.ports,
    // The list is a saved or read one, never a guess: the keys are solid.
    portsAt: 0,
    mappingIssue: item.mappingIssue ? "inputUnverified" : null,
    lastInput: item.input,
    pendingInput,
  };
}

const confirmed = (status: SwitchStatus) => status === "switchConfirmed" || status === "alreadyActive";

// The input keys of one monitor in the quick panel. One click, one switch through the main process; the key turns
// dashed red until the monitor answers, and only a result that was not confirmed leaves a line under the keys.
export function QuickKeys({ item, index, text, locked, busy }: { item: KnownDisplay; index: number; text: Messages; locked: boolean; busy: (switching: boolean) => void }) {
  const [pending, setPending] = useState<number | null>(null);
  const [result, setResult] = useState<{ input: number; status: SwitchStatus } | null>(null);
  const entry = knownEntry(item, pending);
  async function send(input: number) {
    setPending(input);
    setResult(null);
    busy(true);
    let status: SwitchStatus;
    try {
      status = await window.api.quickSwitch(item.target.id, item.target.name, input);
    } catch {
      status = "deliveryUnknown";
    }
    setPending(null);
    setResult({ input, status });
    busy(false);
  }
  return (
    <>
      <InputKeys
        entry={entry}
        index={index}
        text={text}
        disabled={locked || pending !== null || !!item.stale}
        apply={(targets) => {
          const input = targets[0]?.input;
          if (input !== undefined) void send(input);
        }}
        compact
      />
      {result && !confirmed(result.status) && (
        <p className="quick-key-result">
          <State kind={switchState(result.status)}>{`${portName(entry, result.input, true)}: ${text[result.status]}`}</State>
        </p>
      )}
    </>
  );
}
