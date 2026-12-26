import type { CSSProperties } from "react";
import { isBuiltIn, type InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import type { Assignment } from "../shared/profiles";
import { desktopScreens, hertz, isPrimary, ordinal, portName, unnamed } from "./format";
import { cursorCrossings } from "../shared/cursorPreview";
import { asksOwner, computerForInput, visibleComputer } from "../shared/inputComputer";
import { useComputerDisplay } from "./ComputerDisplay";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { Glyph, communication, inputState, type StateKind } from "./status";
import { useMonitorNames } from "./MonitorNames";
import { InputKeys } from "./InputKeys";
import { icons } from "./icons";

const percent = (value: number) => `${value * 100}%`;

// The wall keeps the aspect ratio of the Windows desktop and each screen is placed in percentages of it,
// so any number, position or orientation of displays fits without measuring the window.
export function MonitorMap({
  entries,
  selected,
  select,
  text,
  busy,
  locked,
  apply,
  unconfirmed,
  scanning,
  paired,
}: {
  entries: InventoryEntry[];
  selected?: string;
  select: (id: string) => void;
  text: Messages;
  busy: string | null;
  locked: boolean;
  apply: (targets: Assignment[]) => void;
  unconfirmed: boolean;
  scanning: boolean;
  /** Some computer is paired: a screen with no owner offers the question on its face. */
  paired: boolean;
}) {
  const names = useMonitorNames();
  const { assignments } = useInputComputerAssignments();
  const { display } = useComputerDisplay();
  const placed = entries.flatMap((entry, index) =>
    entry.online && entry.target.bounds && entry.target.bounds.width > 0 && entry.target.bounds.height > 0 ? [{ entry, index, bounds: entry.target.bounds }] : [],
  );
  if (!placed.length)
    return (
      <div className="stage empty">
        <p>{scanning ? text.loading : text.noMap}</p>
      </div>
    );
  const left = Math.min(...placed.map(({ bounds }) => bounds.x)),
    top = Math.min(...placed.map(({ bounds }) => bounds.y)),
    width = Math.max(1, Math.max(...placed.map(({ bounds }) => bounds.x + bounds.width)) - left),
    height = Math.max(1, Math.max(...placed.map(({ bounds }) => bounds.y + bounds.height)) - top);
  const unit = [2000, 1000, 500, 250].find((value) => value <= width / 4) ?? 100;
  const screens = desktopScreens(entries);
  const origin = screens.find((screen) => screen.id === selected);
  // Shared edges of the selected screen: where the cursor would cross to another one.
  const crossings = origin ? cursorCrossings(origin, screens) : [];
  return (
    <div className="stage" data-unconfirmed={unconfirmed || undefined}>
      <div className="stage-fit">
        <div className="wall" style={{ "--ratio": width / height } as CSSProperties}>
          {placed.map(({ entry, index, bounds }) => {
            const { target, lastInput, pendingInput } = entry,
              probing = busy === target.id,
              state = communication(entry, probing, text),
              name = names.forTarget(target) || unnamed(target, text),
              computer = visibleComputer(entry, assignments);
            const failed = entry.reading?.issue && entry.reading.issue !== "unknownInput" && !entry.stale;
            const kind: StateKind = probing ? "running" : failed && pendingInput === null ? "error" : inputState(entry);
            const readout = lastInput !== null ? portName(entry, lastInput, true) : entry.reading && !probing ? text.unknown : state.label;
            // With the computer shown first, its name takes the big line and the port drops to the small label.
            const lead = display.lead === "computer" && !!computer;
            const next = pendingInput !== null ? (display.lead === "computer" && computerForInput(target, pendingInput, assignments)) || portName(entry, pendingInput, true) : "";
            return (
              <div
                key={target.id}
                className="tile"
                data-selected={target.id === selected || undefined}
                style={{ left: percent((bounds.x - left) / width), top: percent((bounds.y - top) / height), width: percent(bounds.width / width), height: percent(bounds.height / height) }}
              >
                <button
                  type="button"
                  className="tile-hit"
                  aria-pressed={target.id === selected}
                  aria-label={`${ordinal(index)} ${name}, ${lastInput !== null ? portName(entry, lastInput) : text.unknown}, ${state.label}${computer ? `, ${text.associatedComputer}: ${computer}` : ""}`}
                  title={`${name} · ${bounds.width} × ${bounds.height}`}
                  onClick={() => select(target.id)}
                />
                <div className="tile-face">
                  <div className="tile-body">
                    <div className="tile-top">
                      <span className="tile-ord">{ordinal(index)}</span>
                      {isPrimary(target) && <span className="tile-flag label">{text.main}</span>}
                    </div>
                    <div className="tile-read" data-state={kind}>
                      <Glyph kind={kind} />
                      {(pendingInput === null || lastInput !== null) && <span className="tile-input">{lead ? computer : pendingInput !== null || !failed ? readout : state.label}</span>}
                      {pendingInput !== null && (
                        <span className="tile-next">
                          {icons.arrow}
                          {next}
                        </span>
                      )}
                    </div>
                    {computer && <span className="tile-pc">{lead ? readout : computer}</span>}
                    {asksOwner(entry, assignments, paired) && (
                      <button
                        type="button"
                        className="tile-ask"
                        onClick={() => {
                          select(target.id);
                          // The question waits at the top of the panel: the first answer takes the focus there.
                          requestAnimationFrame(() => document.querySelector<HTMLElement>(".inspector .ask .ask-key")?.focus());
                        }}
                      >
                        {text.whoseTileAsk}
                      </button>
                    )}
                    {!isBuiltIn(target) && (
                      <InputKeys
                        compact
                        entry={entry}
                        index={index}
                        text={text}
                        disabled={locked}
                        apply={(targets) => {
                          select(target.id);
                          apply(targets);
                        }}
                      />
                    )}
                  </div>
                  <div className="tile-umd">
                    <span className="tile-name">{name}</span>
                    <span className="tile-mode">
                      {bounds.width} × {bounds.height}
                      {target.hz !== null && ` · ${hertz(target.hz)}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {crossings.map(({ edge, target, boundary, start, end }) => {
            const vertical = edge === "left" || edge === "right";
            const style = vertical
              ? { left: percent((boundary - left) / width), top: percent((start - top) / height), height: percent((end - start) / height) }
              : { top: percent((boundary - top) / height), left: percent((start - left) / width), width: percent((end - start) / width) };
            return <span key={`${edge}/${target}`} className="crossing-line" data-axis={vertical ? "y" : "x"} style={style} aria-hidden="true" />;
          })}
          <span className="scale" style={{ width: percent(unit / width) }} aria-hidden="true">
            <span>{unit} px</span>
          </span>
        </div>
      </div>
    </div>
  );
}
