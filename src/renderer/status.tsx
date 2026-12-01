import type { ReactNode } from "react";
import { isBuiltIn, type InventoryEntry } from "../shared/monitor";
import type { SwitchStatus } from "../shared/inputSwitch";
import type { Messages } from "../shared/locale";
import { entryInputs } from "../shared/monitorInputs";

export type StateKind = "confirmed" | "stale" | "pending" | "running" | "unknown" | "unavailable" | "error" | "idle";

export function communication(entry: InventoryEntry, probing: boolean, text: Messages): { kind: StateKind; label: string } {
  if (!entry.online) return { kind: "unavailable", label: text.absent };
  // Not a failure: a notebook's own screen does not answer DDC/CI.
  if (isBuiltIn(entry.target)) return { kind: "unavailable", label: text.builtInNoDdc };
  if (probing) return { kind: "running", label: text.reading };
  if (entry.pendingInput !== null) return { kind: "running", label: text.pendingInput };
  if (entry.stale && entry.reading) return { kind: "stale", label: text.lastKnown };
  if (!entry.reading) return { kind: "unknown", label: text.notRead };
  // The monitor answered, but with a value that does not name a port it advertised.
  if (entry.reading.issue === "unknownInput" || (!entry.reading.issue && !!entryInputs(entry).issue && !entry.reading.verifiedSamsungInputs)) return { kind: "unknown", label: text.readReceived };
  if (entry.reading.issue) return { kind: "error", label: text.readFailed };
  return { kind: "confirmed", label: text.confirmed };
}
// The reported input is confirmed only by a fresh reading; otherwise it is requested, retained or unknown.
export function inputState(entry: InventoryEntry): StateKind {
  if (isBuiltIn(entry.target)) return "unavailable";
  if (entry.pendingInput !== null) return "running";
  if ((entryInputs(entry).issue && !entry.reading?.verifiedSamsungInputs) || entry.lastInput === null) return "unknown";
  return entry.stale || !entry.online || entry.reading?.input == null || entry.reading.issue ? "stale" : "confirmed";
}
// Confirmed by readback, sent without confirmation, failed, or never sent.
export function switchState(status: SwitchStatus): StateKind {
  if (status === "switchConfirmed" || status === "alreadyActive") return "confirmed";
  if (status === "sentUnconfirmed") return "unknown";
  if (status === "reportedOtherInput" || status === "deliveryUnknown" || status === "writeFailed") return "error";
  return "unavailable";
}

export function Glyph({ kind }: { kind: StateKind }) {
  const ring = { cx: 6, cy: 6, r: 4.25, fill: "none", stroke: "currentColor", strokeWidth: 1.5 };
  return (
    <svg className="glyph" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {kind === "confirmed" && <circle cx="6" cy="6" r="4.5" fill="currentColor" />}
      {kind === "stale" && (
        <>
          <circle {...ring} />
          <path d="M6 1.75a4.25 4.25 0 0 0 0 8.5z" fill="currentColor" />
        </>
      )}
      {kind === "pending" && <path d="M1.25 6h8.5M6.25 2.25 10 6 6.25 9.75" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {kind === "running" && <path d="M6 1.75A4.25 4.25 0 1 1 1.75 6" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {kind === "unknown" && <circle {...ring} strokeDasharray="2.2 2.25" />}
      {/* An unlit lamp: known to be off, not unknown. */}
      {kind === "idle" && <circle {...ring} />}
      {kind === "unavailable" && (
        <>
          <circle {...ring} />
          <path d="M3 9l6-6" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {kind === "error" && (
        <>
          <path d="M6 1.5 11 10.5H1z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M6 4.9v2.7M6 8.7v.6" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}
export function State({ kind, children }: { kind: StateKind; children: ReactNode }) {
  return (
    <span className="state" data-state={kind}>
      <Glyph kind={kind} />
      <span>{children}</span>
    </span>
  );
}
