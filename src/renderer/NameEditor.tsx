import { useState } from "react";
import type { DisplayTarget } from "../shared/monitor";
import { maxAliasLength, validAliasText } from "../shared/monitorAlias";
import type { Messages } from "../shared/locale";
import { useMonitorNames } from "./MonitorNames";

// Local name of a monitor, tied to its device path and reported name. An empty name restores the original.
export function NameEditor({ target, text, close }: { target: DisplayTarget; text: Messages; close: () => void }) {
  const names = useMonitorNames();
  const [draft, setDraft] = useState(() => names.saved(target.id, target.name) ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <form
      className="rename"
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving || !validAliasText(draft)) return;
        setSaving(true);
        setFailed(false);
        try {
          await names.save(target, draft);
          close();
        } catch {
          setFailed(true);
        } finally {
          setSaving(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !saving) close();
      }}
    >
      <label className="rename-field">
        <span className="label">{text.localName}</span>
        <input
          className="field"
          autoFocus
          value={draft}
          maxLength={maxAliasLength}
          placeholder={target.name}
          aria-describedby="rename-hint"
          disabled={saving}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <p className="fine" id="rename-hint">
        {text.resetNameHint}
      </p>
      {failed && (
        <p className="notice warn" role="alert">
          <span>{text.aliasSaveError}</span>
        </p>
      )}
      <div className="rename-actions">
        <button className="btn primary" disabled={saving || !validAliasText(draft)}>
          {text.saveName}
        </button>
        <button className="btn" type="button" disabled={saving} onClick={close}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}
