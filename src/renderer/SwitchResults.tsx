import { samsungInputLabel, type InventoryEntry } from "../shared/monitor";
import { ownLabel } from "../shared/monitorInputs";
import type { Messages } from "../shared/locale";
import { assignmentInputLabel, hasInput, type Assignment } from "../shared/profiles";
import type { SwitchStatus } from "../shared/inputSwitch";
import type { ImageFeature, ImageStatus } from "../shared/imageLevels";
import { useMonitorNames } from "./MonitorNames";
import { State, switchState } from "./status";
import { portName, unnamed } from "./format";
import { featureLabel, levelState, levelStatusText } from "./Picture";
import type { ProfileAwakeResult } from "../shared/api";
import type { StateKind } from "./status";
import { awakeComputerName, awakeModeLabel } from "./ProfileAwakeFields";
import { icons } from "./icons";

const awakeState: Record<ProfileAwakeResult["status"], StateKind> = { sending: "running", done: "confirmed", offline: "unavailable", unpaired: "unavailable", noAnswer: "error" };
const awakeStatus = (status: ProfileAwakeResult["status"], text: Messages) =>
  ({ sending: text.profileAwakeSending, done: text.profileAwakeDone, offline: text.awakePeerOffline, unpaired: text.profileAwakeUnpaired, noAnswer: text.profileAwakeNoAnswer })[status];

export interface LevelOutcome {
  feature: ImageFeature;
  value: number;
  status: ImageStatus;
}
// Level states are written to follow "Brightness:"; standing alone in a column they start with a capital.
const sentence = (value: string) => value.charAt(0).toLocaleUpperCase() + value.slice(1);
export type SwitchResult = Assignment & { status?: SwitchStatus; levelResults?: LevelOutcome[]; verifiedSamsung?: boolean; ordinal?: number };

// One row per target of a batch, and one per picture level under it: each change is confirmed, unconfirmed or not
// sent on its own. A profile's Keep awake follows, one row per computer.
export function SwitchResults({
  title,
  results,
  awake = [],
  switching,
  entries,
  text,
}: {
  title?: string;
  results: SwitchResult[];
  awake?: ProfileAwakeResult[];
  switching: boolean;
  entries: InventoryEntry[];
  text: Messages;
}) {
  const names = useMonitorNames();
  const waiting = switching ? entries.find((entry) => entry.pendingInput !== null) : undefined;
  return (
    <section className="results" role="status">
      <h3 className="results-title">
        <span className="label">{switching ? text.switching : text.lastSwitch}</span>
        {title && <strong>{title}</strong>}
      </h3>
      <ul className="result-rows">
        {results.map((result) => (
          <li className="result-row" key={result.path}>
            <span className="ord">{result.ordinal ? String(result.ordinal).padStart(2, "0") : "··"}</span>
            <strong className="result-name">{names.forAssignment(result) || text.name}</strong>
            {hasInput(result) && result.status && (
              <>
                <span className="result-input">
                  {(result.verifiedSamsung && samsungInputLabel(result.input)) ||
                    ownLabel(entries.find((entry) => entry.target.id === result.path && entry.target.name === result.name)?.target.own, result.input) ||
                    assignmentInputLabel(result, entries)}
                </span>
                <State kind={switchState(result.status)}>{text[result.status]}</State>
              </>
            )}
            {result.levelResults?.map((level) => (
              <span className="result-level" key={level.feature}>
                <span className="result-input">
                  {featureLabel(level.feature, text)} <b className="num">{level.value}</b>
                </span>
                <State kind={levelState(level.status)}>{sentence(levelStatusText(level.feature, level.status, text))}</State>
              </span>
            ))}
          </li>
        ))}
        {awake.map((item) => (
          <li className="result-row" key={`awake:${item.computer}`}>
            <span className="ord awake-ord" aria-hidden="true">
              {icons.eye}
            </span>
            <strong className="result-name">{awakeComputerName(item, text)}</strong>
            <span className="result-input">
              {text.awakeTitle}: <span className="result-mode">{awakeModeLabel(item.mode, text)}</span>
            </span>
            <State kind={awakeState[item.status]}>{awakeStatus(item.status, text)}</State>
          </li>
        ))}
        {waiting && (
          <li className="result-row">
            <span className="ord">{String(entries.indexOf(waiting) + 1).padStart(2, "0")}</span>
            <strong className="result-name">{names.forTarget(waiting.target) || unnamed(waiting.target, text)}</strong>
            <span className="result-input">{portName(waiting, waiting.pendingInput!)}</span>
            <State kind="running">{text.pendingInput}</State>
          </li>
        )}
      </ul>
    </section>
  );
}
