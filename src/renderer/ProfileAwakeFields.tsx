import type { Messages } from "../shared/locale";
import { profileAwakeModes, thisComputer, type ProfileAwake, type ProfileAwakeMode } from "../shared/profiles";
import { useSync } from "./useSync";
import { icons } from "./icons";

/** "Off", "2 h", "Always": a profile's Keep awake mode in the words of the Keep awake control. */
export function awakeModeLabel(mode: ProfileAwakeMode, text: Messages) {
  return mode === "off" ? text.awakeOff : mode === "on" ? text.awakeAlways : { 30: text.awake30, 60: text.awake60, 120: text.awake120, 240: text.awake240 }[mode];
}
/** The computer an entry names, as the owner knows it. */
export function awakeComputerName(entry: { computer: string; name?: string }, text: Messages) {
  return entry.computer === thisComputer ? text.profileAwakeHere : entry.name || text.unknown;
}

// Keep awake in the profile editor: one row per computer (this one, then each paired one, then any the profile still
// names but is no longer paired), each with the same radio keys as the inputs above. Not included means untouched.
export function ProfileAwakeFields({ value, onChange, text }: { value: ProfileAwake[]; onChange: (next: ProfileAwake[]) => void; text: Messages }) {
  const { view } = useSync();
  const rows = [
    { computer: thisComputer, name: text.profileAwakeHere, note: "" },
    ...view.peers.map((peer) => ({ computer: peer.id, name: peer.name, note: peer.online ? text.profileAwakeOnline : text.awakePeerOffline })),
    ...value
      .filter((item) => item.computer !== thisComputer && !view.peers.some((peer) => peer.id === item.computer))
      .map((item) => ({ computer: item.computer, name: awakeComputerName(item, text), note: text.profileAwakeUnpaired })),
  ];
  const set = (row: (typeof rows)[number], mode: ProfileAwakeMode | null) => {
    const entry: ProfileAwake | null = mode === null ? null : { computer: row.computer, ...(row.computer === thisComputer ? {} : { name: row.name }), mode };
    // Kept in the order of the rows, so the list reads the same in the editor and on the profile.
    const next = rows.flatMap((item) => (item.computer === row.computer ? (entry ? [entry] : []) : value.filter((saved) => saved.computer === item.computer)));
    onChange(next);
  };
  return (
    <div className="editor-awake">
      <h3 className="label">{text.profileAwake}</h3>
      <p className="fine">{text.profileAwakeNote}</p>
      <div className="assigns">
        {rows.map((row) => {
          const current = value.find((item) => item.computer === row.computer)?.mode;
          return (
            <fieldset className="assign" key={row.computer}>
              <legend className="sr-only">
                {text.profileAwake}: {row.name}
              </legend>
              <div className="assign-target" aria-hidden="true">
                <span className="ord awake-ord">{icons.eye}</span>
                <span className="target-name">
                  <strong>{row.name}</strong>
                  {row.note && <small>{row.note}</small>}
                </span>
              </div>
              <div className="assign-line">
                <span className="assign-label label">{text.profileAwakeMode}</span>
                <div className="keys">
                  <label className="key skip">
                    <input className="sr-only" type="radio" name={`awake:${row.computer}`} checked={current === undefined} onChange={() => set(row, null)} />
                    <span>{text.unchanged}</span>
                  </label>
                  {profileAwakeModes.map((mode) => (
                    <label key={mode} className="key">
                      <input className="sr-only" type="radio" name={`awake:${row.computer}`} checked={current === mode} onChange={() => set(row, mode)} />
                      <span>{awakeModeLabel(mode, text)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>
      {!view.peers.length && <p className="fine">{text.profileAwakePairHint}</p>}
    </div>
  );
}
