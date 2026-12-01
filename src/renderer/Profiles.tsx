import { useEffect, useState } from "react";
import { inputLabel, type InventoryEntry } from "../shared/monitor";
import { hasInput, listedProfiles, type InputProfile, type ProfileListing } from "../shared/profiles";
import { Shortcut as Keycap } from "./ShortcutField";
import type { Messages } from "../shared/locale";
import { assignmentPort, ordinal } from "./format";
import { BlockHead } from "./ui";
import { icons } from "./icons";
import { useMonitorNames } from "./MonitorNames";
import { SwitchResults, type SwitchResult } from "./SwitchResults";
import { ProfileEditor } from "./ProfileEditor";
import { LevelChips, levelSummary } from "./LevelChips";
import type { ProfileAwakeResult } from "../shared/api";
import { awakeComputerName, awakeModeLabel } from "./ProfileAwakeFields";
import { useAwakeHidden } from "./Awake";
import { scheduleSummary } from "./ProfileScheduleFields";
import { ImportResults, ProfileImport } from "./ProfileImport";
import type { ImportResult } from "../shared/profileImport";

export function useProfiles() {
  const [listing, setListing] = useState<ProfileListing>({ profiles: [], unavailableShortcuts: [] }),
    [available, setAvailable] = useState(false),
    [error, setError] = useState(false),
    [saving, setSaving] = useState(false);
  async function load() {
    setError(false);
    try {
      setListing(await window.api.listProfiles());
      setAvailable(true);
    } catch {
      setAvailable(false);
      setError(true);
    }
  }
  useEffect(() => {
    void load();
    // Saved elsewhere (another window, or the list file changed): every page follows the main process.
    return window.api.onProfiles(setListing);
  }, []);
  async function commit(value: InputProfile | string) {
    setSaving(true);
    setError(false);
    try {
      setListing(typeof value === "string" ? await window.api.removeProfile(value) : await window.api.saveProfile(value));
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { ...listing, available, error, saving, load, commit };
}
export type ProfileState = ReturnType<typeof useProfiles>;
interface PanelProps {
  state: ProfileState;
  entries: InventoryEntry[];
  text: Messages;
  locked: boolean;
  apply: (profile: InputProfile) => void;
  // The profile whose application produced the current results, if the last batch came from one.
  applied: InputProfile | null;
  results: SwitchResult[];
  /** Keep awake of the applied profile, per computer. */
  awake: ProfileAwakeResult[];
  switching: boolean;
}

function StoreError({ state, text }: { state: ProfileState; text: Messages }) {
  return (
    <p className="notice warn" role="alert">
      <span>{text.profileError}</span>
      <button className="btn" type="button" onClick={() => void state.load()}>
        {text.retry}
      </button>
    </p>
  );
}
function Summary({ profile, entries, text }: { profile: InputProfile; entries: InventoryEntry[]; text: Messages }) {
  const names = useMonitorNames();
  const hidden = useAwakeHidden();
  return (
    <>
      {[
        ...profile.targets.map((target) => {
          const parts = [hasInput(target) ? assignmentPort(target, entries) : "", levelSummary(target, text)].filter(Boolean);
          return `${names.forAssignment(target) || text.name}: ${parts.join(", ")}`;
        }),
        ...(hidden ? [] : (profile.awake ?? [])).map((item) => `${awakeComputerName(item, text)}: ${text.awakeTitle} ${awakeModeLabel(item.mode, text)}`),
      ].join(" · ")}
    </>
  );
}

// Preset keys under the map. Pressing one switches every input of the profile at once.
export function QuickProfiles({ state, entries, text, locked, apply, applied, results, awake: awakeResults, switching, manage }: PanelProps & { manage: () => void }) {
  // Hidden by Coffee break, Keep awake leaves the lists: its results, and the profiles that only set it.
  const hidden = useAwakeHidden();
  const awake = hidden ? [] : awakeResults;
  const shown = listedProfiles(state.profiles, hidden);
  return (
    <section className="quick">
      <BlockHead text={text} title={<h2 className="label">{text.quick}</h2>}>
        <button className="btn quiet" type="button" disabled={!state.available || state.saving} onClick={manage}>
          {text.manage}
          {icons.arrow}
        </button>
      </BlockHead>
      {state.error && <StoreError state={state} text={text} />}
      {state.available && !shown.length && <p className="muted">{text.noProfiles}</p>}
      {shown.length > 0 && (
        <div className="presets">
          {shown.map((profile) => (
            <button
              key={profile.id}
              type="button"
              className="preset"
              title={text.apply}
              aria-label={`${text.apply}: ${profile.name}`}
              aria-pressed={profile.id === applied?.id}
              disabled={locked || state.saving}
              onClick={() => apply(profile)}
            >
              {icons.bolt}
              <span className="preset-head">
                <span className="preset-name">{profile.name}</span>
                {profile.shortcut !== undefined && <Shortcut profile={profile} state={state} text={text} />}
              </span>
              <span className="preset-sub">
                <Summary profile={profile} entries={entries} text={text} />
              </span>
            </button>
          ))}
        </div>
      )}
      {applied && (switching || results.length > 0 || awake.length > 0) && <SwitchResults title={applied.name} results={results} awake={awake} switching={switching} entries={entries} text={text} />}
    </section>
  );
}

export function ProfileManager({ state, entries, text, locked, apply, applied, results, awake: awakeResults, switching, openSync }: PanelProps & { openSync: () => void }) {
  const [draft, setDraft] = useState<InputProfile | null>(null),
    [deleting, setDeleting] = useState<string | null>(null),
    [importing, setImporting] = useState(false),
    [imported, setImported] = useState<ImportResult[] | null>(null);
  // The bench is taken: the list rests while a profile is edited or profiles are picked from another computer.
  const occupied = !!draft || importing;
  // A profile applied after an import (here, by its shortcut or from the tray) takes the bench back.
  useEffect(() => {
    if (switching) setImported(null);
  }, [switching]);
  const names = useMonitorNames();
  const hidden = useAwakeHidden();
  const awake = hidden ? [] : awakeResults;
  const shown = listedProfiles(state.profiles, hidden);
  const showImported = !occupied && !!imported;
  const showResults = !occupied && !showImported && applied && (switching || results.length > 0 || awake.length > 0);
  return (
    <div className="view profiles">
      <section className="manager">
        <BlockHead text={text} title={<h2 className="label">{text.savedProfiles}</h2>}>
          <button className="btn quiet" type="button" disabled={!state.available || state.saving || occupied} onClick={() => setImporting(true)}>
            {icons.bringIn}
            {text.importProfiles}
          </button>
          <button className="btn primary" type="button" disabled={!state.available || state.saving || occupied} onClick={() => setDraft({ id: crypto.randomUUID(), name: "", targets: [] })}>
            {icons.plus}
            {text.newProfile}
          </button>
        </BlockHead>
        <p className="muted">{text.profileIntro}</p>
        {state.error && <StoreError state={state} text={text} />}
        {state.available && !shown.length && <p className="notice">{text.noProfiles}</p>}
        <ul className="profile-list">
          {shown.map((profile) => (
            <li key={profile.id} className="profile" data-selected={profile.id === draft?.id || (!draft && profile.id === applied?.id)}>
              <strong className="profile-name">
                {profile.name}
                {profile.shortcut !== undefined && <Shortcut profile={profile} state={state} text={text} />}
              </strong>
              <ul className="chips">
                {profile.targets.map((target) => (
                  <li key={target.path} className="chip">
                    <span>{names.forAssignment(target) || text.name}</span>
                    {hasInput(target) && <b title={assignmentPort(target, entries, false)}>{assignmentPort(target, entries)}</b>}
                    <LevelChips assignment={target} text={text} />
                  </li>
                ))}
                {profile.schedule && (
                  <li className="chip awake-chip schedule-chip">
                    {icons.clock}
                    <span className="sr-only">{text.profileSchedule}: </span>
                    <b>{scheduleSummary(profile.schedule, text)}</b>
                  </li>
                )}
                {(hidden ? [] : (profile.awake ?? [])).map((item) => (
                  <li key={`awake:${item.computer}`} className="chip awake-chip">
                    {icons.eye}
                    <span>{awakeComputerName(item, text)}</span>
                    <b>{awakeModeLabel(item.mode, text)}</b>
                    <span className="sr-only"> · {text.awakeTitle}</span>
                  </li>
                ))}
              </ul>
              <div className="profile-actions">
                {deleting === profile.id ? (
                  <>
                    <span className="ask">{text.deleteAsk}</span>
                    <button
                      className="btn danger"
                      type="button"
                      disabled={state.saving}
                      onClick={async () => {
                        if (await state.commit(profile.id)) setDeleting(null);
                      }}
                    >
                      {text.remove}
                    </button>
                    <button className="btn" type="button" onClick={() => setDeleting(null)}>
                      {text.cancel}
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn" type="button" aria-label={`${text.apply}: ${profile.name}`} disabled={locked || state.saving || occupied} onClick={() => apply(profile)}>
                      {icons.bolt}
                      {text.apply}
                    </button>
                    <button className="btn quiet" type="button" disabled={occupied || switching} onClick={() => setDraft(profile)}>
                      {text.edit}
                    </button>
                    <button className="btn quiet" type="button" disabled={occupied || switching} onClick={() => setDeleting(profile.id)}>
                      {text.remove}
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="bench">
        {draft && (
          <ProfileEditor
            key={draft.id}
            initial={draft}
            profiles={state.profiles}
            entries={entries}
            text={text}
            busy={state.saving}
            cancel={() => setDraft(null)}
            save={async (value) => {
              if (await state.commit(value)) setDraft(null);
            }}
          />
        )}
        {importing && (
          <ProfileImport
            entries={entries}
            text={text}
            taken={state.profiles.map((profile) => profile.name)}
            openSync={openSync}
            close={() => setImporting(false)}
            done={(next) => {
              setImported(next);
              setImporting(false);
            }}
          />
        )}
        {showImported && <ImportResults results={imported} text={text} />}
        {showResults && <SwitchResults title={applied.name} results={results} awake={awake} switching={switching} entries={entries} text={text} />}
        {!occupied && !showImported && !showResults && (
          <div className="bench-empty">
            {icons.bolt}
            <p>{text.benchEmpty}</p>
          </div>
        )}
      </section>
    </div>
  );
}

// Global shortcut of a profile, marked when Windows refused it (taken by another app).
function Shortcut({ profile, state, text }: { profile: InputProfile; state: ProfileState; text: Messages }) {
  return <Keycap accelerator={profile.shortcut!} refused={state.unavailableShortcuts.includes(profile.id)} text={text} />;
}
