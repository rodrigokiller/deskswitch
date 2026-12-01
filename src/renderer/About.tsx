import { useEffect, useRef, useState } from "react";
import { aboutText, windowsName, type AboutInfo } from "../shared/about";
import type { Messages } from "../shared/locale";
import type { UpdateStatus } from "../shared/update";
import { Mark, icons } from "./icons";
import { Glyph, State, type StateKind } from "./status";
import type { Updates } from "./useUpdates";

const time = (at: number) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
// Download and unpacking as one bar: the download fills the first half, the unpacking the second.
const updateProgress = (status: Extract<UpdateStatus, { state: "downloading" | "preparing" }>) => Math.round(status.state === "downloading" ? status.percent / 2 : 50 + status.percent / 2);
const errorText = (text: Messages) => ({ offline: text.updateErrorOffline, feed: text.updateErrorFeed, corrupt: text.updateErrorCorrupt, disk: text.updateErrorDisk, other: text.updateErrorOther });

// Sobre: the app's own window over the main one. Esc, the close key or a click that starts and ends on the backdrop
// closes it. What the app is, the update with the one action that fits it, the system it runs on and who made it.
export function About({ text, updates, computer, onClose }: { text: Messages; updates: Updates; computer: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const [info, setInfo] = useState<AboutInfo | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    let live = true;
    window.api.getAbout().then(
      (value) => live && setInfo(value),
      () => {},
    );
    return () => {
      live = false;
      node?.close();
    };
  }, []);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    if (!info) return;
    navigator.clipboard.writeText(aboutText(info, computer)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <dialog
      ref={dialog}
      className="about-window"
      aria-labelledby="about-name"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The sheet fills the dialog, so only the backdrop reports the dialog itself as the target.
      onPointerDown={(event) => (pressedBackdrop.current = event.target === event.currentTarget)}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget) onClose();
        pressedBackdrop.current = false;
      }}
    >
      <div className="about-sheet">
        <header className="about-top">
          <Mark />
          <div className="about-name">
            <h2 id="about-name">DeskSwitch</h2>
            <span className="num">{info ? `${text.version} ${info.version} · ${info.installed ? text.aboutInstalled : text.aboutDevelopment}` : " "}</span>
          </div>
          <button className="icon-btn" type="button" aria-label={text.aboutClose} title={text.aboutClose} onClick={onClose}>
            {icons.close}
          </button>
        </header>
        <p className="about-what">{text.aboutWhat}</p>
        <UpdateRow updates={updates} text={text} />
        <section className="about-system" aria-labelledby="about-system">
          <div className="about-system-head">
            <h3 className="label" id="about-system">
              {text.aboutSystem}
            </h3>
            <button className="btn quiet" type="button" disabled={!info} data-state={copied === null ? undefined : copied ? "confirmed" : "error"} onClick={copy}>
              {copied === null ? icons.copy : <Glyph kind={copied ? "confirmed" : "error"} />}
              <span>{copied === null ? text.aboutCopy : copied ? text.aboutCopied : text.aboutCopyFailed}</span>
            </button>
          </div>
          <dl className="about-rows">
            <div>
              <dt>{text.aboutWindows}</dt>
              <dd>{info ? `${windowsName(info.windows).replace(/^Windows /, "")} · ${info.arch}` : ""}</dd>
            </div>
            <div>
              <dt>{text.aboutEngine}</dt>
              <dd>{info ? `${info.electron} · Chromium ${info.chrome.split(".")[0]} · Node ${info.node}` : ""}</dd>
            </div>
            {computer && (
              <div>
                <dt>{text.aboutComputer}</dt>
                <dd className="about-plain">{computer}</dd>
              </div>
            )}
            <div>
              <dt>{text.aboutData}</dt>
              <dd title={info?.data}>{info?.data ?? ""}</dd>
            </div>
          </dl>
        </section>
        <ul className="about-notes">
          <li>{text.localOnly}</li>
          <li>{text.writesScope}</li>
          <li>{text.notYet}</li>
          <li>
            {text.aboutLicense}{" "}
            <button className="about-inline" type="button" onClick={() => void window.api.openAboutLink("license").catch(() => {})}>
              {text.aboutLicenseLink}
              {icons.external}
            </button>
          </li>
          <li>{text.aboutThanks}</li>
        </ul>
        <footer className="about-foot">
          <span>{text.aboutBy}</span>
          <nav className="about-links" aria-label={text.aboutLinks}>
            <button className="btn quiet" type="button" onClick={() => void window.api.openAboutLink("site").catch(() => {})}>
              <span>sanguanini.dev</span>
              {icons.external}
            </button>
            <button className="btn quiet" type="button" onClick={() => void window.api.openAboutLink("code").catch(() => {})}>
              <span>{text.aboutCode}</span>
              {icons.external}
            </button>
          </nav>
        </footer>
      </div>
    </dialog>
  );
}

// The updater in plain words, with the one action that fits each state.
function UpdateRow({ updates, text }: { updates: Updates; text: Messages }) {
  const { status, check, install } = updates;
  // The press answers at once, before the main process says the app is closing to install.
  const [pressed, setPressed] = useState(false);
  const errors = errorText(text);
  const line: Record<UpdateStatus["state"], [StateKind, string]> = {
    off: ["unavailable", text.updateOff],
    idle: ["unknown", text.updateIdle],
    checking: ["running", text.updateChecking],
    latest: ["confirmed", status.state === "latest" ? `${text.updateLatest} ${text.updateCheckedAt}: ${time(status.at)}.` : ""],
    downloading: ["running", status.state === "downloading" ? `${text.updateDownloading} ${status.version} · ${status.percent}%` : ""],
    preparing: ["running", status.state === "preparing" ? `${text.updatePreparing} ${status.version} · ${status.percent}%` : ""],
    ready: ["pending", status.state === "ready" ? `${status.version} ${text.updateReady}` : ""],
    installing: ["running", status.state === "installing" ? `${text.updateInstalling} ${status.version}. ${text.updateInstallingHint}` : ""],
    error: ["error", status.state === "error" ? errors[status.error] : ""],
  };
  const [kind, label] = pressed && status.state === "ready" ? (["running", `${text.updateInstalling} ${status.version}. ${text.updateInstallingHint}`] as const) : line[status.state];
  return (
    <div className="update-row" role="status">
      <h3 className="label">{text.updates}</h3>
      <State kind={kind}>{label}</State>
      {(status.state === "downloading" || status.state === "preparing") && (
        <div className="update-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={updateProgress(status)}>
          <i style={{ transform: `scaleX(${updateProgress(status) / 100})` }} />
        </div>
      )}
      {status.state === "ready" && !pressed && <p className="fine">{status.fast ? text.updateReadyHintFast : text.updateReadyHint}</p>}
      {status.state === "ready"
        ? !pressed && (
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                setPressed(true);
                install();
              }}
            >
              {text.updateInstall}
            </button>
          )
        : status.state !== "off" &&
          status.state !== "installing" && (
            <button className="btn" type="button" disabled={status.state === "checking" || status.state === "downloading" || status.state === "preparing"} onClick={check}>
              {icons.update}
              <span>{text.updateCheck}</span>
            </button>
          )}
    </div>
  );
}

// The right end of the bottom bar: the version opens Sobre, and the update key beside it checks now. A check asked
// here says how it went for a few seconds; a check that runs on its own only marks the key when it failed. A version
// on its way or ready shows its progress, and opens Sobre.
export function StatusVersion({ updates, version, text, openAbout }: { updates: Updates; version: string; text: Messages; openAbout: () => void }) {
  const { status, check } = updates;
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked || status.state === "checking") return;
    const timer = setTimeout(() => setAsked(false), 6000);
    return () => clearTimeout(timer);
  }, [asked, status.state]);
  const checkNow = () => {
    setAsked(true);
    check();
  };
  const said = (kind: StateKind, label: string, run?: () => void) => (
    <button className="status-key" type="button" disabled={!run} onClick={run}>
      <State kind={kind}>{label}</State>
    </button>
  );
  let key = null;
  if (status.state === "checking") key = said("running", text.updateChecking);
  else if (status.state === "downloading") key = said("running", `${text.updateDownloading} ${status.version} · ${status.percent}%`, openAbout);
  else if (status.state === "preparing") key = said("running", `${text.updatePreparingShort} ${status.version} · ${status.percent}%`, openAbout);
  else if (status.state === "installing") key = said("running", `${text.updateInstallingShort} ${status.version}`);
  else if (status.state === "ready")
    key = (
      <button className="status-update" type="button" onClick={openAbout}>
        {status.version} {text.updateReady}
      </button>
    );
  else if (asked && status.state === "latest") key = said("confirmed", text.updateLatestShort, checkNow);
  else if (asked && status.state === "error") key = said("error", errorText(text)[status.error], checkNow);
  else if (status.state !== "off") {
    const title =
      status.state === "error" ? `${text.updateKey}. ${errorText(text)[status.error]}` : status.state === "latest" ? `${text.updateKey}. ${text.updateCheckedAt}: ${time(status.at)}` : text.updateKey;
    key = (
      <button className="status-key icon" type="button" data-state={status.state === "error" ? "error" : undefined} aria-label={title} title={title} onClick={checkNow}>
        {status.state === "error" ? <Glyph kind="error" /> : icons.update}
      </button>
    );
  }
  return (
    <span className="status-end">
      <button className="status-link" type="button" title={text.aboutTitle} onClick={openAbout}>
        {text.version} {version}
      </button>
      {key}
    </span>
  );
}
