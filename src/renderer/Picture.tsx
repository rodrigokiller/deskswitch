import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { imageFeatures, noLevels, type ImageFeature, type ImageLevel, type ImageLevels, type ImageResult, type ImageStatus } from "../shared/imageLevels";
import type { Messages } from "../shared/locale";
import type { InventoryEntry } from "../shared/monitor";
import { State, type StateKind } from "./status";
import { icons } from "./icons";

const sendAfterMs = 150;

export function levelState(status: ImageStatus): StateKind {
  if (status === "levelConfirmed") return "confirmed";
  if (status === "levelUnverified") return "unknown";
  if (status === "levelDifferent" || status === "writeFailed" || status === "deliveryUnknown") return "error";
  return "unavailable";
}
export function featureLabel(feature: ImageFeature, text: Messages) {
  return text[feature];
}
/** SDR brightness is read back from Windows, not from the monitor; the wording says who answered. */
export function levelStatusText(feature: ImageFeature, status: ImageStatus, text: Messages) {
  if (feature === "sdr" && status === "levelConfirmed") return text.sdrConfirmed;
  if (feature === "sdr" && status === "levelDifferent") return text.sdrDifferent;
  return text[status];
}
/** Which levels a block shows: brightness and contrast always, SDR brightness only where Windows HDR is on. */
export function shownFeatures(hdr: boolean | undefined, levels: ImageLevels | null) {
  return imageFeatures.filter((feature) => feature !== "sdr" || hdr || !!levels?.sdr);
}
export type FaderReport = (result: ImageResult | "sending") => void;

// One level. Dragging sends the newest value every short while, never more than one at a time; when a write comes
// back and the slider has moved on, the newest value goes next. The answer read back is what stays.
export function Fader({ level, label, title, send, report }: { level: ImageLevel; label: string; title?: string; send: (value: number) => Promise<ImageResult>; report: FaderReport }) {
  const input = useId();
  const [shown, setShown] = useState(level.current);
  const latest = useRef(level.current);
  const sent = useRef(level.current);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    if (!busy.current && latest.current === sent.current && !timer.current) {
      latest.current = sent.current = level.current;
      setShown(level.current);
    }
  }, [level.current]);

  async function flush() {
    timer.current = null;
    if (busy.current || latest.current === sent.current) return;
    busy.current = true;
    const value = latest.current;
    sent.current = value;
    report("sending");
    let result: ImageResult;
    try {
      result = await send(value);
    } catch {
      result = { status: "deliveryUnknown", level: null };
    }
    busy.current = false;
    if (!live.current) return;
    if (latest.current !== sent.current) return void flush();
    report(result);
    if (result.level) {
      latest.current = sent.current = result.level.current;
      setShown(result.level.current);
    }
  }

  return (
    <div className="fader">
      <label htmlFor={input} title={title}>
        {label}
      </label>
      <input
        id={input}
        type="range"
        min={0}
        max={level.max}
        step={1}
        value={shown}
        aria-label={title}
        style={{ "--fill": `${(shown / level.max) * 100}%` } as CSSProperties}
        aria-valuetext={`${shown} / ${level.max}`}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          setShown(value);
          latest.current = value;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), sendAfterMs);
        }}
      />
      <span className="fader-value num" aria-hidden="true">
        {shown}
        <small>/{level.max}</small>
      </span>
    </div>
  );
}
export function MissingLevel({ label, kind, children }: { label: string; kind: StateKind; children: string }) {
  return (
    <div className="fader">
      <span>{label}</span>
      <span className="fader-missing">
        <State kind={kind}>{children}</State>
      </span>
    </div>
  );
}

// Picture levels of the selected monitor, opened from the panel header. Opening reads; nothing is written until a
// slider moves. With Windows HDR on, DDC/CI brightness often leaves the backlight alone: the block says so and adds
// the SDR brightness of Windows.
export function Picture({ entry, text }: { entry: InventoryEntry; text: Messages }) {
  const { id, name, hdr } = entry.target;
  const available = entry.online && entry.target.pathKnown && !!name;
  const [levels, setLevels] = useState<ImageLevels | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<{ feature: ImageFeature; result: ImageResult | "sending" } | null>(null);
  const title = useId();
  useEffect(() => {
    let current = true;
    setLevels(null);
    setNotice(null);
    if (available)
      window.api.readPicture(id, name).then(
        (result) => current && setLevels(result),
        () => current && setLevels({ ...noLevels }),
      );
    return () => {
      current = false;
    };
  }, [id, name, available, revision]);

  return (
    <section className="block picture" aria-labelledby={title}>
      <div className="block-head">
        <h3 className="label" id={title}>
          {text.picture}
        </h3>
        <div className="block-tools">
          <button className="btn quiet small" type="button" title={text.rereadLevels} aria-label={text.rereadLevels} disabled={!available || !levels} onClick={() => setRevision((value) => value + 1)}>
            {icons.refresh}
            {text.reread}
          </button>
        </div>
      </div>
      {hdr && (
        <p className="notice">
          <span>{text.pictureHdr}</span>
        </p>
      )}
      <div className="faders">
        {shownFeatures(hdr, levels).map((feature) => {
          const level = levels?.[feature];
          return level ? (
            <Fader
              key={`${feature}/${revision}`}
              level={level}
              label={featureLabel(feature, text)}
              send={(value) => window.api.setPicture(id, name, feature, value)}
              report={(result) => setNotice({ feature, result })}
            />
          ) : (
            <MissingLevel key={feature} label={featureLabel(feature, text)} kind={!available ? "unavailable" : !levels ? "running" : "unknown"}>
              {!available ? text.absent : !levels ? text.levelReading : text.noLevelReading}
            </MissingLevel>
          );
        })}
      </div>
      <p className="fader-status" role="status">
        {notice &&
          (notice.result === "sending" ? (
            <State kind="running">{`${featureLabel(notice.feature, text)}: ${text.levelApplying}`}</State>
          ) : (
            <State kind={levelState(notice.result.status)}>{`${featureLabel(notice.feature, text)}: ${levelStatusText(notice.feature, notice.result.status, text)}`}</State>
          ))}
      </p>
    </section>
  );
}
