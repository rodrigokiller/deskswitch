import { BlockHead } from "./ui";
import type { Messages } from "../shared/locale";
import { listedProfiles, type InputProfile } from "../shared/profiles";
import { appShortcutActions, shortcutMatches, type AppShortcutAction } from "../shared/shortcuts";
import { Shortcut, ShortcutField, type ShortcutOwner } from "./ShortcutField";
import type { PreferenceState } from "./usePreferences";
import type { ProfileState } from "./Profiles";
import type { ShortcutPair, ShortcutsView } from "./useNav";
import { useAwakeHidden } from "./Awake";
import { icons } from "./icons";

/** A profile with its shortcut changed, or without one. */
export function withShortcut(profile: InputProfile, accelerator: string | null): InputProfile {
  const { shortcut: _old, ...rest } = profile;
  return accelerator ? { ...rest, shortcut: accelerator } : rest;
}

const actionLabels = (text: Messages): Record<AppShortcutAction, string> => ({
  quick: text.shortcutQuick,
  open: text.shortcutOpen,
  awake: text.shortcutAwake,
  home: text.shortcutHome,
  input: text.shortcutInput,
  coffee: text.shortcutCoffee,
});

/** Who already uses a combination, among the app's actions and the profiles, leaving out the one being edited. With
 * Keep awake hidden, its own shortcut and the profiles that only set it still hold their combinations, unnamed. */
export function shortcutOwner(text: Messages, own: Record<AppShortcutAction, string | null> | undefined, profiles: InputProfile[], except: string, awakeHidden: boolean) {
  const labels = actionLabels(text);
  return (accelerator: string): ShortcutOwner | null => {
    for (const action of appShortcutActions)
      if (`app:${action}` !== except && own?.[action] === accelerator) return { id: `app:${action}`, label: awakeHidden && action === "awake" ? null : labels[action] };
    const profile = profiles.find((item) => `profile:${item.id}` !== except && item.shortcut === accelerator);
    return profile ? { id: `profile:${profile.id}`, label: awakeHidden && !profile.targets.length ? null : profile.name } : null;
  };
}

interface Row {
  id: string;
  group: "app" | "profiles";
  label: string;
  hint?: string;
  value: string | null;
  refused: boolean;
  set: (accelerator: string | null) => Promise<boolean> | boolean;
}

// Every global shortcut in one list: the app's own actions, then one row per profile, with a search by name or by
// key. A combination that another row holds says whose it is and offers to see both: the list narrows to the two, a
// step of the window's history, so that going back finds the search and the field as they were.
export function ShortcutSettings({
  prefs,
  profiles,
  text,
  shown,
  change,
  seePair,
  showAll,
}: {
  prefs: PreferenceState;
  profiles: ProfileState;
  text: Messages;
  shown: ShortcutsView;
  change: (patch: Partial<ShortcutsView>) => void;
  seePair: (pair: ShortcutPair) => void;
  showAll: () => void;
}) {
  const hidden = useAwakeHidden();
  const view = prefs.view;
  if (!view) return null;
  const labels = actionLabels(text);
  const rows: Row[] = [
    ...appShortcutActions
      .filter((action) => !(hidden && action === "awake"))
      .map((action): Row => ({
        id: `app:${action}`,
        group: "app",
        label: labels[action],
        // Hidden, Coffee break keeps its name and says nothing of what it hides.
        ...(action === "coffee" && !hidden ? { hint: text.shortcutCoffeeHint } : {}),
        value: view.shortcuts[action],
        refused: view.refusedShortcuts.includes(action),
        set: (accelerator) => prefs.run(window.api.setShortcut(action, accelerator)),
      })),
    ...listedProfiles(profiles.profiles, hidden).map((profile): Row => ({
      id: `profile:${profile.id}`,
      group: "profiles",
      label: profile.name,
      value: profile.shortcut ?? null,
      refused: profiles.unavailableShortcuts.includes(profile.id),
      set: (accelerator) => profiles.commit(withShortcut(profile, accelerator)),
    })),
  ];
  const { pair, query } = shown;
  const visible = pair ? rows.filter((row) => pair.ids.includes(row.id)) : rows.filter((row) => shortcutMatches(row.label, row.value, query));
  const groups: [Row["group"], string][] = [
    ["app", text.shortcutApp],
    ["profiles", text.shortcutProfiles],
  ];
  return (
    <section className="block shortcuts-settings">
      <BlockHead title={<h2 className="label">{text.shortcutsSection}</h2>} help={text.shortcutNote} text={text} />
      {pair ? (
        <p className="shortcut-pair" role="status">
          <span>{text.shortcutPair}</span>
          <Shortcut accelerator={pair.accelerator} text={text} />
          <button className="btn small" type="button" onClick={showAll}>
            {text.shortcutShowAll}
          </button>
        </p>
      ) : (
        <div className="shortcut-search">
          {icons.search}
          <input
            className="field"
            type="text"
            role="searchbox"
            spellCheck={false}
            aria-label={text.shortcutSearch}
            placeholder={text.shortcutSearchHint}
            value={query}
            onChange={(event) => change({ query: event.currentTarget.value })}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) change({ query: "" });
            }}
          />
          {query && (
            <button className="icon-btn" type="button" aria-label={text.shortcutSearchClear} title={text.shortcutSearchClear} onClick={() => change({ query: "" })}>
              {icons.close}
            </button>
          )}
        </div>
      )}
      {groups.map(([group, title]) => {
        const list = visible.filter((row) => row.group === group);
        const empty = group === "profiles" && !pair && !query && !list.length;
        if (!list.length && !empty) return null;
        return (
          <div className="shortcut-group" key={group}>
            <h3 className="label">{title}</h3>
            {empty ? (
              <p className="fine">{text.shortcutNoProfiles}</p>
            ) : (
              <div className="prefs">
                {list.map((row) => (
                  <div className="pref" key={row.id}>
                    <span className="pref-name">
                      {row.label}
                      {row.hint && <small>{row.hint}</small>}
                    </span>
                    <ShortcutField
                      value={row.value}
                      label={row.label}
                      refused={row.refused}
                      taken={shortcutOwner(text, view.shortcuts, profiles.profiles, row.id, hidden)}
                      onChange={row.set}
                      edit={shown.edit?.id === row.id ? { ...(shown.edit.attempt ? { attempt: shown.edit.attempt } : {}) } : null}
                      onEdit={(edit) => change({ edit: edit ? { id: row.id, ...edit } : undefined })}
                      seeBoth={pair ? undefined : (accelerator, owner) => seePair({ accelerator, ids: [row.id, owner] })}
                      text={text}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {!visible.length && !pair && !!query && (
        <p className="shortcut-none-found">
          <span>
            {text.shortcutNoMatch} “{query}”.
          </span>
          <button className="btn quiet small" type="button" onClick={() => change({ query: "" })}>
            {text.shortcutSearchClear}
          </button>
        </p>
      )}
    </section>
  );
}
