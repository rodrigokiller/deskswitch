import type { ReactNode } from "react";
import { assignmentLevels, type Assignment } from "../shared/profiles";
import type { ImageFeature } from "../shared/imageLevels";
import type { Messages } from "../shared/locale";
import { featureLabel } from "./Picture";
import { icons } from "./icons";

const marks: Record<ImageFeature, (text: Messages) => ReactNode> = {
  brightness: () => icons.sun,
  contrast: () => icons.contrast,
  sdr: (text) => <span className="level-sdr">{text.sdrShort}</span>,
};

// Picture levels of a profile target as small readouts beside its input: a drawn mark, then the value.
export function LevelChips({ assignment, text }: { assignment: Assignment; text: Messages }) {
  return (
    <>
      {assignmentLevels(assignment).map(([feature, value]) => (
        <b key={feature} className="level-chip num" title={`${featureLabel(feature, text)} ${value}`}>
          {marks[feature](text)}
          {value}
          <span className="sr-only"> {featureLabel(feature, text)}</span>
        </b>
      ))}
    </>
  );
}

/** "Brightness 40, Contrast 50" for one-line summaries. */
export function levelSummary(assignment: Assignment, text: Messages) {
  return assignmentLevels(assignment)
    .map(([feature, value]) => `${featureLabel(feature, text)} ${value}`)
    .join(", ");
}
