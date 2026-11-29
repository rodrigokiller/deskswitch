import { useEffect, useState, type ReactNode } from "react";
import { noLevels, percentOf, shareOf, type ImageFeature, type ImageLevel, type ImageLevels, type ImageResult } from "../shared/imageLevels";
import type { Messages } from "../shared/locale";
import { State, type StateKind } from "./status";
import { Fader, MissingLevel, featureLabel, levelState, levelStatusText } from "./Picture";
import { icons } from "./icons";

export interface BoardMonitor {
  id: string;
  /** The model name Windows reports: part of the identity a write must match. */
  name: string;
  title: string;
  ordinal: string;
  hdr: boolean;
  detail?: ReactNode;
  /** Input keys under the name (the quick panel); the main window has them on the map. */
  keys?: ReactNode;
}
type Notice = { label: string; kind: StateKind; message: string };

// Brightness of every monitor at once, the view PowerDisplay calls flyout: one row per monitor, and Together to move
// them all to the same share of their range. Opening reads each monitor in turn; nothing is written until a slider
// moves. Contrast stays in each monitor's own panel.
export function PictureBoard({ monitors, text }: { monitors: BoardMonitor[]; text: Messages }) {
  const [levels, setLevels] = useState<Map<string, ImageLevels>>(new Map());
  const [revision, setRevision] = useState(0);
  const [reading, setReading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const key = monitors.map((monitor) => `${monitor.id}\n${monitor.name}`).join("\n\n");
  useEffect(() => {
    let current = true;
    setReading(true);
    setLevels(new Map());
    void (async () => {
      for (const monitor of monitors) {
        let result: ImageLevels;
        try {
          result = await window.api.readPicture(monitor.id, monitor.name);
        } catch {
          result = { ...noLevels };
        }
        if (!current) return;
        setLevels((previous) => new Map(previous).set(monitor.id, result));
      }
      if (current) setReading(false);
    })();
    return () => {
      current = false;
    };
  }, [key, revision]);

  const update = (id: string, feature: ImageFeature, level: ImageLevel | null) => {
    if (level) setLevels((previous) => new Map(previous).set(id, { ...(previous.get(id) ?? noLevels), [feature]: level }));
  };
  const report = (monitor: BoardMonitor, feature: ImageFeature) => (result: ImageResult | "sending") => {
    const label = `${monitor.title} · ${featureLabel(feature, text)}`;
    if (result === "sending") setNotice({ label, kind: "running", message: text.levelApplying });
    else {
      update(monitor.id, feature, result.level);
      setNotice({ label, kind: levelState(result.status), message: levelStatusText(feature, result.status, text) });
    }
  };
  const together = monitors.flatMap((monitor) => {
    const level = levels.get(monitor.id)?.brightness;
    return level ? [{ monitor, level }] : [];
  });
  const percent = percentOf(together.map((item) => item.level));
  // Each monitor gets the same share of its own range; the line reports how many confirmed.
  async function sendTogether(value: number): Promise<ImageResult> {
    let confirmed = 0;
    let worst: ImageResult["status"] = "levelConfirmed";
    for (const { monitor, level } of together) {
      let result: ImageResult;
      try {
        result = await window.api.setPicture(monitor.id, monitor.name, "brightness", shareOf(value, level));
      } catch {
        result = { status: "deliveryUnknown", level: null };
      }
      update(monitor.id, "brightness", result.level);
      if (result.status === "levelConfirmed") confirmed++;
      else if (worst === "levelConfirmed" || levelState(result.status) === "error") worst = result.status;
    }
    setNotice({
      label: text.boardTogetherStatus,
      kind: levelState(worst),
      message: worst === "levelConfirmed" ? `${confirmed}/${together.length} ${text.boardTogetherDone}` : `${confirmed}/${together.length} ${text.boardTogetherDone} ${text[worst]}`,
    });
    return { status: worst, level: { current: value, max: 100 } };
  }

  const nothing = !reading && monitors.every((monitor) => !levels.get(monitor.id)?.brightness && !levels.get(monitor.id)?.sdr);
  return (
    <section className="board" aria-label={text.allMonitorsTitle}>
      <div className="block-head">
        <h3 className="label">{text.allMonitorsTitle}</h3>
        <div className="block-tools">
          <button className="btn quiet small" type="button" title={text.rereadLevels} aria-label={text.rereadLevels} disabled={reading} onClick={() => setRevision((value) => value + 1)}>
            {icons.refresh}
            {text.reread}
          </button>
        </div>
      </div>
      {together.length > 1 && percent !== null && (
        <div className="faders board-together">
          <Fader
            key={`together/${revision}`}
            level={{ current: percent, max: 100 }}
            label={text.allTogether}
            title={text.allTogetherTitle}
            send={sendTogether}
            report={(result) => result === "sending" && setNotice({ label: text.boardTogetherStatus, kind: "running", message: text.levelApplying })}
          />
        </div>
      )}
      <ul className="board-rows">
        {monitors.map((monitor) => {
          const monitorLevels = levels.get(monitor.id);
          const shown = (["brightness", "sdr"] as const).filter((feature) => feature === "brightness" || monitor.hdr || monitorLevels?.sdr);
          return (
            <li key={monitor.id} className="board-row">
              <div className="board-head">
                <span className="ord">{monitor.ordinal}</span>
                <strong className="board-title">{monitor.title}</strong>
                {monitor.hdr && <span className="tag">{text.hdrOn}</span>}
                {monitor.detail && <span className="board-detail">{monitor.detail}</span>}
              </div>
              {monitor.keys}
              <div className="faders">
                {shown.map((feature) => {
                  const level = monitorLevels?.[feature];
                  const label = feature === "sdr" ? text.sdrShort : featureLabel(feature, text);
                  return level ? (
                    <Fader
                      key={`${feature}/${revision}`}
                      level={level}
                      label={label}
                      title={`${monitor.title} · ${featureLabel(feature, text)}`}
                      send={(value) => window.api.setPicture(monitor.id, monitor.name, feature, value)}
                      report={report(monitor, feature)}
                    />
                  ) : (
                    <MissingLevel key={feature} label={label} kind={!monitorLevels ? "running" : "unknown"}>
                      {!monitorLevels ? text.levelReading : text.noLevelReading}
                    </MissingLevel>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      {nothing ? <p className="muted">{text.boardEmpty}</p> : <p className="fine">{text.boardHint}</p>}
      <p className="fader-status" role="status">
        {notice && <State kind={notice.kind}>{`${notice.label}: ${notice.message}`}</State>}
      </p>
    </section>
  );
}
