import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import { emptyLockService, type LockServiceView } from "../shared/lockService";
import { Segmented } from "./ui";
import { State, type StateKind } from "./status";

/** The lock screen service as Windows reports it, read again whenever the page opens, and the way to change it. */
export function useLockService() {
  const [view, setView] = useState<LockServiceView>(emptyLockService);
  useEffect(() => {
    let live = true;
    window.api.getLockService().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onLockService(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  const act = (request: () => Promise<LockServiceView>) => void request().then(setView, () => {});
  return { view, act };
}
export type LockService = ReturnType<typeof useLockService>;

// The lock screen service in Settings. On means the service is installed, off means it is not: the state shown is
// what Windows says, and it comes before the key that changes it.
export function LockScreenRow({ service: { view, act }, text }: { service: LockService; text: Messages }) {
  const installed = view.state !== "absent";
  const state: { kind: StateKind; label: string } = view.busy
    ? { kind: "running", label: view.busy === "installing" ? text.inputLockInstalling : text.inputLockRemoving }
    : !installed
      ? { kind: "idle", label: text.inputLockAbsent }
      : view.state === "stopped"
        ? { kind: "unavailable", label: text.inputLockStopped }
        : view.outdated
          ? { kind: "unknown", label: text.inputLockOutdated }
          : { kind: "confirmed", label: text.inputLockRunning };
  // A stopped or older service is put right by installing the one this app carries over it.
  const repair = !view.busy && view.available && installed && (view.state === "stopped" || view.outdated);
  return (
    <div className="lock-row" data-find="input-lock">
      <div className="pref">
        <span className="pref-name">
          {text.inputLock}
          <small>
            <State kind={state.kind}>{state.label}</State>
          </small>
        </span>
        <span className="lock-keys" aria-busy={!!view.busy}>
          {repair && (
            <button className="btn small" type="button" onClick={() => act(window.api.installLockService)}>
              {view.outdated && view.state !== "stopped" ? text.inputLockUpdate : text.inputLockRepair}
            </button>
          )}
          <Segmented
            label={text.inputLock}
            value={installed ? "yes" : "no"}
            onChange={(value) => {
              if (view.busy || (value === "yes") === installed) return;
              act(value === "yes" ? window.api.installLockService : window.api.removeLockService);
            }}
            options={[
              { value: "yes", label: text.awakeYes },
              { value: "no", label: text.awakeNo },
            ]}
          />
        </span>
      </div>
      {view.problem && (
        <p className="notice warn" role="alert">
          <span>
            {view.problem === "declined" ? text.inputLockDeclined : view.problem === "removed" ? text.inputLockRemoved : text.inputLockFailed}
            {view.problem === "failed" && view.code !== null && ` ${text.inputLockErrorCode.replace("{code}", String(view.code))}`}
          </span>
        </p>
      )}
      <p className="fine">
        {text.inputLockNote}
        {!view.available && ` ${text.inputLockUnavailable}`}
      </p>
    </div>
  );
}
