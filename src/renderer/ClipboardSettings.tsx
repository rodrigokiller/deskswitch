import { useState } from "react";
import type { Messages } from "../shared/locale";
import type { ClipboardMode, ClipboardView, ClipKind } from "../shared/clipboard";
import type { SyncView } from "../shared/sync";
import { BlockHead, Segmented } from "./ui";
import { State, type StateKind } from "./status";
import { useClipboard } from "./useClipboard";

const clock = (at: number) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
function size(bytes: number) {
  const units = ["B", "KB", "MB"];
  let value = bytes,
    unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 && unit ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

// The last copy that went out or came in: sending until the other computer answers, then placed or not.
function lastLine(last: NonNullable<ClipboardView["last"]>, text: Messages): { kind: StateKind; label: string } {
  const kinds = last.kinds.map((kind: ClipKind) => (kind === "image" ? text.clipKindImage : text.clipKindText)).join(", ");
  const detail = ` ${text.clipAt} ${clock(last.at)} · ${kinds} · ${size(last.bytes)}`;
  if (last.role === "received")
    return last.failed ? { kind: "error", label: text.clipReceivedFailed.replace("{name}", last.name) } : { kind: "confirmed", label: `${text.clipReceived} ${last.name}${detail}` };
  if (last.failed) return { kind: "error", label: `${text.clipSentFailed} ${last.name}${detail}` };
  return last.confirmed ? { kind: "confirmed", label: `${text.clipSent} ${last.name}${detail}` } : { kind: "running", label: `${text.clipSending} ${last.name}` };
}

// DeskSwitch Clipboard in Settings: what this computer does with copies, who takes them now, and the last copy.
// Off until the owner turns it on.
export function ClipboardSettings({ sync, text }: { sync: SyncView; text: Messages }) {
  const { view, setView } = useClipboard();
  const [failed, setFailed] = useState(false);
  const { settings, last, skipped } = view;
  async function update(mode: ClipboardMode) {
    setFailed(false);
    try {
      setView(await window.api.setClipboard({ mode }));
    } catch {
      setFailed(true);
    }
  }
  const takers = sync.peers.filter((peer) => peer.online && peer.state?.clipboard?.accepts);
  const line: { kind: StateKind; label: string } =
    settings.mode === "off"
      ? { kind: "idle", label: text.clipStateOff }
      : settings.mode === "receive"
        ? { kind: "confirmed", label: text.clipStateReceive }
        : takers.length
          ? { kind: "confirmed", label: `${text.clipStateShared} ${takers.map((peer) => peer.name).join(", ")}` }
          : { kind: "unknown", label: sync.peers.length ? text.clipStateNobody : text.clipStateNoPeers };
  const skippedText = skipped && { private: text.clipSkippedPrivate, large: text.clipSkippedLarge, files: text.clipSkippedFiles }[skipped.reason].replace("{time}", clock(skipped.at));
  // A skip newer than the last copy is the news; an older one is history.
  const showSkipped = settings.mode === "both" && skipped && (!last || skipped.at > last.at);
  return (
    <section className="block clip-settings">
      <BlockHead title={<h2 className="label">{text.clipTitle}</h2>} help={`${text.clipIntro} ${text.clipNote}`} text={text} find="clipboard" />
      <div className="prefs">
        <div className="pref">
          <span>{text.clipMode}</span>
          <Segmented<ClipboardMode>
            label={text.clipMode}
            value={settings.mode}
            onChange={(mode) => void update(mode)}
            options={[
              { value: "off", label: text.clipOff },
              { value: "receive", label: text.clipReceive },
              { value: "both", label: text.clipBoth },
            ]}
          />
        </div>
      </div>
      <p className="clip-state">
        <State kind={line.kind}>{line.label}</State>
      </p>
      {settings.mode !== "off" && last && (
        <p className="clip-state" role="status">
          <State kind={lastLine(last, text).kind}>{lastLine(last, text).label}</State>
        </p>
      )}
      {showSkipped && (
        <p className="notice" role="status">
          <span>{skippedText}</span>
        </p>
      )}
      {view.problem && settings.mode !== "off" && (
        <p className="notice warn" role="alert">
          <span>{text.clipProblem}</span>
        </p>
      )}
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.clipError}</span>
        </p>
      )}
    </section>
  );
}
