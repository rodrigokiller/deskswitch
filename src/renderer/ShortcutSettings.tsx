import type { Messages } from "../shared/locale";
import type { InputProfile } from "../shared/profiles";
import type { AppShortcutAction } from "../shared/shortcuts";
import { ShortcutField } from "./ShortcutField";
import type { PreferenceState } from "./usePreferences";
import type { ProfileState } from "./Profiles";

/** A profile with its shortcut changed, or without one. */
export function withShortcut(profile: InputProfile, accelerator: string | null): InputProfile {
  const { shortcut: _old, ...rest } = profile;
  return accelerator ? { ...rest, shortcut: accelerator } : rest;
}

/** Who already uses a combination, among the app's actions and the profiles, leaving out the one being edited. */
export function shortcutOwner(text: Messages, own: Record<AppShortcutAction, string | null> | undefined, profiles: InputProfile[], except: string) {
  const labels: Record<AppShortcutAction, string> = { quick: text.shortcutQuick, open: text.shortcutOpen, awake: text.shortcutAwake, home: text.shortcutHome };
  return (accelerator: string) => {
    for (const action of Object.keys(labels) as AppShortcutAction[]) if (`app:${action}` !== except && own?.[action] === accelerator) return labels[action];
    return profiles.find((profile) => `profile:${profile.id}` !== except && profile.shortcut === accelerator)?.name ?? null;
  };
}

// Every global shortcut in one list: the app's own actions, then one row per profile.
export function ShortcutSettings({ prefs, profiles, text }: { prefs: PreferenceState; profiles: ProfileState; text: Messages }) {
  const view = prefs.view;
  if (!view) return null;
  const actions: [AppShortcutAction, string][] = [
    ["quick", text.shortcutQuick],
    ["open", text.shortcutOpen],
    ["awake", text.shortcutAwake],
    ["home", text.shortcutHome],
  ];
  return (
    <section className="block shortcuts-settings">
      <h2 className="label">{text.shortcutsSection}</h2>
      <div className="prefs">
        {actions.map(([action, label]) => (
          <div className="pref" key={action}>
            <span>{label}</span>
            <ShortcutField
              value={view.shortcuts[action]}
              label={label}
              refused={view.refusedShortcuts.includes(action)}
              taken={shortcutOwner(text, view.shortcuts, profiles.profiles, `app:${action}`)}
              onChange={(accelerator) => prefs.run(window.api.setShortcut(action, accelerator))}
              text={text}
            />
          </div>
        ))}
      </div>
      <h3 className="label">{text.shortcutProfiles}</h3>
      {profiles.profiles.length ? (
        <div className="prefs">
          {profiles.profiles.map((profile) => (
            <div className="pref" key={profile.id}>
              <span>{profile.name}</span>
              <ShortcutField
                value={profile.shortcut ?? null}
                label={profile.name}
                refused={profiles.unavailableShortcuts.includes(profile.id)}
                taken={shortcutOwner(text, view.shortcuts, profiles.profiles, `profile:${profile.id}`)}
                onChange={(accelerator) => profiles.commit(withShortcut(profile, accelerator))}
                text={text}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="fine">{text.shortcutNoProfiles}</p>
      )}
      <p className="hint">{text.shortcutNote}</p>
    </section>
  );
}
