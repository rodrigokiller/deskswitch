import type { Messages } from "../shared/locale";
import { Mark } from "./icons";
import { ordinal } from "./format";

// Only the brand while the first query of monitors, connections and inputs runs. No artificial delay.
export function Startup({ progress, version, text }: { progress: { done: number; total: number; name: string }; version: string; text: Messages }) {
  return (
    <main className="boot" aria-labelledby="boot-title">
      <div className="boot-lockup">
        <Mark />
        <div className="boot-title">
          <h1 id="boot-title" className="boot-name">
            DeskSwitch
          </h1>
          {/* The space is kept while the version loads, so the lockup does not jump. */}
          <p className="boot-version num">{version && `${text.version} ${version}`}</p>
        </div>
        <div className="boot-track" aria-hidden="true">
          <span />
        </div>
        <div className="boot-status" role="status" aria-atomic="true">
          <p>{progress.total ? text.startupRead : text.startupDiscover}</p>
          {progress.total > 0 && (
            <small className="num">
              {ordinal(progress.done)} / {String(progress.total).padStart(2, "0")} · {progress.name || text.name}
            </small>
          )}
        </div>
      </div>
    </main>
  );
}
