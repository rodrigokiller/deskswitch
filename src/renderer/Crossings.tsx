import { cursorCrossings, type CursorEdge } from "../shared/cursorPreview";
import { visibleComputer } from "../shared/inputComputer";
import type { InventoryEntry } from "../shared/monitor";
import type { Messages } from "../shared/locale";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { useMonitorNames } from "./MonitorNames";
import { desktopScreens, ordinal, unnamed } from "./format";
import { icons } from "./icons";

// Where the cursor would go from the selected screen: the screens that share an edge with it in the Windows layout,
// and the computer each one shows now. A preview for the Input module; nothing moves the cursor yet.
export function Crossings({ entry, entries, text }: { entry: InventoryEntry; entries: InventoryEntry[]; text: Messages }) {
  const { assignments } = useInputComputerAssignments();
  const names = useMonitorNames();
  const screens = desktopScreens(entries);
  const origin = screens.find((screen) => screen.id === entry.target.id);
  if (!origin) return null;
  const crossings = cursorCrossings(origin, screens);
  const edges: Record<CursorEdge, string> = { left: text.cursorLeft, right: text.cursorRight, top: text.cursorTop, bottom: text.cursorBottom };
  return (
    <div className="block">
      <h3 className="label">{text.cursorPreview}</h3>
      {crossings.length ? (
        <ul className="crossings">
          {crossings.map(({ edge, target }) => {
            const neighbor = entries.find((item) => item.target.id === target)!;
            const computer = visibleComputer(neighbor, assignments);
            return (
              <li key={`${edge}/${target}`} className="crossing">
                <span className="crossing-edge" data-edge={edge}>
                  {icons.arrow}
                  {edges[edge]}
                </span>
                <span className="ord">{ordinal(entries.indexOf(neighbor))}</span>
                <span className="crossing-name">{names.forTarget(neighbor.target) || unnamed(neighbor.target, text)}</span>
                <span className={computer ? "crossing-pc" : "crossing-pc fine"}>{computer ?? text.noComputer}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">{text.cursorNoNeighbor}</p>
      )}
      <p className="fine">{text.cursorPreviewHint}</p>
    </div>
  );
}
