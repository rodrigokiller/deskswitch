import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import { maxAliasLength } from "../shared/monitorAlias";
import type { Sync } from "./useSync";
import { useInputComputerAssignments } from "./InputComputerAssignments";
import { State } from "./status";
import { Segmented } from "./ui";
import { Shortcut } from "./ShortcutField";
import type { PreferenceState } from "./usePreferences";
import type { ComebackMode } from "../shared/comeback";

// This computer's name. Paired computers see it, and the inputs named the same are the ones that show this computer:
// Keep awake's "on screen" and Bring screens back use them. The list under the field says which inputs those are now.
export function ComputerSettings({ sync, prefs, text }: { sync: Sync; prefs: PreferenceState; text: Messages }) {
  const name = sync.view.me.name;
  const [draft, setDraft] = useState(name);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const { assignments } = useInputComputerAssignments();
  useEffect(() => setDraft(name), [name]);
  const uses = assignments.filter((item) => item.computer.toLocaleLowerCase() === name.toLocaleLowerCase());
  const next = draft.trim();
  return (
    <section className="block this-computer">
      <h2 className="label">{text.thisComputer}</h2>
      <form
        className="this-computer-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!next || next === name) return;
          setState("saving");
          setState((await sync.rename(next)) ? "saved" : "failed");
        }}
      >
        <label className="this-computer-field">
          <span>{text.thisComputerName}</span>
          <input
            className="field"
            maxLength={maxAliasLength}
            required
            value={draft}
            disabled={!name}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
              setState("idle");
            }}
          />
        </label>
        <button className="btn" type="submit" disabled={!next || next === name || state === "saving"}>
          {text.thisComputerSave}
        </button>
        {state === "saved" && <State kind="confirmed">{text.thisComputerSaved}</State>}
      </form>
      {state === "failed" && (
        <p className="notice warn" role="alert">
          <span>{text.thisComputerError}</span>
        </p>
      )}
      <p className="fine">
        {text.thisComputerUses}: {uses.length ? `${uses.length}` : text.thisComputerNoInputs}
      </p>
      <p className="hint">{text.thisComputerHint}</p>
      {prefs.view && (
        <div className="prefs">
          <div className="pref">
            <span>{text.comeback}</span>
            <Segmented<ComebackMode>
              label={text.comeback}
              value={prefs.view.comeback}
              onChange={(value) => void prefs.run(window.api.setPreference("comeback", value))}
              options={[
                { value: "off", label: text.comebackOff },
                { value: "notify", label: text.comebackNotify },
                { value: "restore", label: text.comebackRestore },
              ]}
            />
          </div>
        </div>
      )}
      <div className="this-computer-home">
        <button className="btn" type="button" onClick={() => void window.api.bringScreensHome().catch(() => {})}>
          {text.comebackHomeNow}
        </button>
        {prefs.view?.shortcuts.home && <Shortcut accelerator={prefs.view.shortcuts.home} text={text} />}
      </div>
      <p className="hint">{text.comebackNote}</p>
    </section>
  );
}
