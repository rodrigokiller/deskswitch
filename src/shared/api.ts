import type { DisplayTarget, InputReadMode, Reading } from "./monitor";
import type { InputProfile, ProfileAwakeMode, ProfileListing } from "./profiles";
import type { ImportPick, ImportResult, ProfileOffer } from "./profileImport";
import type { MonitorAlias } from "./monitorAlias";
import type { InputComputer } from "./inputComputer";
import type { SwitchStatus } from "./inputSwitch";
import type { OwnInputs } from "./monitorInputs";
import type { UsbDevice, UsbSettings, UsbView } from "./usbFollow";
import type { UpdateStatus } from "./update";
import type { SyncView } from "./sync";
import type { ImageFeature, ImageLevels, ImageResult } from "./imageLevels";
import type { AwakeManual, AwakeSettings, AwakeView } from "./awake";
import type { AppShortcutAction, AppShortcuts } from "./shortcuts";
import type { ComebackMode, ComebackView } from "./comeback";
import type { InputSettings, InputView } from "./input";
import type { PeerDiary } from "./inputDiary";
import type { LockServiceView } from "./lockService";
import type { ClipboardSettings, ClipboardView } from "./clipboard";
import type { AboutInfo, AboutLink } from "./about";
export const profileChannels = {
  list: "profiles:list",
  save: "profiles:save",
  remove: "profiles:remove",
  activate: "profiles:activate",
  run: "profiles:run",
  report: "profiles:report",
  outcome: "profiles:outcome",
  changed: "profiles:changed",
  awake: "profiles:awake",
  offers: "profiles:offers",
  import: "profiles:import",
} as const;
export const aliasChannels = { list: "aliases:list", save: "aliases:save" } as const;
export const inputComputerChannels = { list: "inputComputers:list", save: "inputComputers:save" } as const;
export const chromeChannel = "window:appearance";
export const versionChannel = "app:version";
export const aboutChannels = { info: "about:info", open: "about:open", diagnostic: "about:diagnostic" } as const;
export const updateChannels = { status: "updates:status", check: "updates:check", install: "updates:install", changed: "updates:changed" } as const;
export const displayChannels = {
  list: "display:list",
  probe: "display:probe",
  switch: "display:switchInput",
  changed: "display:changed",
  remote: "display:remote",
  known: "display:known",
  knownChanged: "display:knownChanged",
  reading: "display:reading",
  targets: "display:targets",
} as const;
export const inputsChannels = { save: "monitorInputs:save" } as const;
export const usbChannels = { view: "usb:view", set: "usb:set", devices: "usb:devices", changed: "usb:changed" } as const;
export const quickChannels = { size: "quick:size", hide: "quick:hide", openMain: "quick:openMain", shown: "quick:shown", switch: "quick:switch" } as const;
export const awakeChannels = { view: "awake:view", set: "awake:set", update: "awake:update", changed: "awake:changed", programs: "awake:programs" } as const;
export const preferenceChannels = {
  get: "preferences:get",
  set: "preferences:set",
  changed: "preferences:changed",
  shortcut: "preferences:shortcut",
  pause: "shortcuts:pause",
  firstUse: "preferences:firstUseSeen",
} as const;
export const pictureChannels = { read: "picture:read", set: "picture:set" } as const;
export const inputChannels = { view: "input:view", set: "input:set", changed: "input:changed", diaries: "input:diaries" } as const;
export const lockChannels = { view: "lock:view", install: "lock:install", remove: "lock:remove", changed: "lock:changed" } as const;
export const clipboardChannels = { view: "clipboard:view", set: "clipboard:set", changed: "clipboard:changed" } as const;
export const comebackChannels = { view: "comeback:view", changed: "comeback:changed", restore: "comeback:restore", home: "comeback:home", dismiss: "comeback:dismiss" } as const;
export const syncChannels = {
  view: "sync:view",
  changed: "sync:changed",
  enable: "sync:enable",
  pair: "sync:pair",
  answer: "sync:answer",
  unpair: "sync:unpair",
  remote: "sync:switch",
  rename: "sync:rename",
} as const;
/** A listed monitor with the input this computer last confirmed on it. */
export interface KnownDisplay {
  target: DisplayTarget;
  input: number | null;
  mappingIssue: boolean;
  /** Inputs this computer may switch to on it: the ones its owner declared, or the advertised list. */
  ports: number[];
  /** Windows changed the displays and the monitor was not listed again yet: nothing here may be switched. */
  stale?: true;
}
/** A profile the main window is asked to apply from outside it. */
export interface ProfileRequest {
  id: string;
  /** Nobody asked just now (a set hour, the USB switch): the window stays on the page it is on. */
  own?: true;
}
/** How a profile ended when something other than the main window asked for it (the quick panel or the tray). */
export interface ProfileOutcome {
  id: string;
  name: string;
  confirmed: number;
  total: number;
  /** The main window was in the middle of something else and did not start the profile. */
  busy?: boolean;
}
/** How a profile's Keep awake went on one computer it names. */
export interface ProfileAwakeResult {
  computer: string;
  /** The paired computer's name; empty for this computer. */
  name: string;
  mode: ProfileAwakeMode;
  status: "sending" | "done" | "offline" | "unpaired" | "noAnswer";
}
/** App behavior kept by the main process: closing and minimizing the window, starting with Windows. */
export interface Preferences {
  closeToTray: boolean;
  minimizeToTray: boolean;
  openAtLogin: boolean;
  /** What coming back to this computer does when a monitor moved by itself meanwhile. */
  comeback: ComebackMode;
}
export interface PreferenceView extends Preferences {
  /** The tray icon exists (not in test instances). */
  tray: boolean;
  /** Starting with Windows applies to the installed app only. */
  loginAvailable: boolean;
  /** Global shortcuts of the app's own actions. */
  shortcuts: AppShortcuts;
  /** Actions whose combination Windows refused (another app holds it). */
  refusedShortcuts: AppShortcutAction[];
  /** The first-use guide was never closed on this computer: the window opens with it. */
  firstUse: boolean;
}
/** Keep awake set here and, with "All", on each connected paired computer that answered. */
export interface AwakeChange {
  view: AwakeView;
  peers: { id: string; name: string; done: boolean }[];
}
export type AwakePatch = Partial<Omit<AwakeSettings, "manual">>;
/** A switch made outside the main window (a paired computer, the quick panel), as it ended. */
export interface RemoteSwitch {
  id: string;
  input: number;
  status: SwitchStatus;
}

export interface DeskSwitchApi {
  listMonitorAliases(): Promise<MonitorAlias[]>;
  saveMonitorAlias(path: string, name: string, alias: string): Promise<MonitorAlias[]>;
  listInputComputers(): Promise<InputComputer[]>;
  saveInputComputer(path: string, name: string, connector: number, input: number, computer: string): Promise<InputComputer[]>;
  listProfiles(): Promise<ProfileListing>;
  saveProfile(profile: InputProfile): Promise<ProfileListing>;
  removeProfile(id: string): Promise<ProfileListing>;
  onProfileActivate(callback: (request: ProfileRequest) => void): () => void;
  runProfile(id: string): Promise<boolean>;
  reportProfile(outcome: ProfileOutcome): Promise<void>;
  onProfileOutcome(callback: (outcome: ProfileOutcome) => void): () => void;
  onProfiles(callback: (listing: ProfileListing) => void): () => void;
  /** Sets the Keep awake of a saved profile, here and on each paired computer it names. */
  profileAwake(id: string): Promise<ProfileAwakeResult[]>;
  /** Each paired computer with the profiles it offers, as they would be saved here. Asked now, over the open sessions. */
  profileOffers(): Promise<ProfileOffer[]>;
  /** Copies the picked profiles of the last offers; one result per pick. The new list arrives through onProfiles. */
  importProfiles(picks: ImportPick[]): Promise<ImportResult[]>;
  setAppearance(dark: boolean, locale: string): Promise<void>;
  getVersion(): Promise<string>;
  getAbout(): Promise<AboutInfo>;
  /** What each part of the app knows now, as lines to paste in a message (Sobre's diagnostic). */
  getDiagnostic(): Promise<string[]>;
  /** Opens one of Sobre's pages in the browser. */
  openAboutLink(link: AboutLink): Promise<void>;
  listDisplays(): Promise<DisplayTarget[]>;
  readInput(id: string, mode?: InputReadMode): Promise<Reading>;
  switchInput(id: string, name: string, input: number): Promise<SwitchStatus>;
  onTopologyChanged(callback: () => void): () => void;
  /** Declares the inputs of a monitor whose own list is wrong or missing (null removes them); the listed monitors come back with them. */
  saveMonitorInputs(path: string, name: string, inputs: OwnInputs | null): Promise<DisplayTarget[]>;
  /** The listed monitors again, after something attached to them changed (a declared input was read for the first time). */
  onDisplayTargets(callback: (targets: DisplayTarget[]) => void): () => void;
  getUpdateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<UpdateStatus>;
  installUpdate(): Promise<boolean>;
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void;
  getSyncView(): Promise<SyncView>;
  onSyncView(callback: (view: SyncView) => void): () => void;
  setSyncEnabled(enabled: boolean): Promise<SyncView>;
  startPairing(deviceId: string): Promise<SyncView>;
  answerPairing(accept: boolean): Promise<SyncView>;
  unpairComputer(peerId: string): Promise<SyncView>;
  /** This computer's name: what paired computers see, and how it is called on the monitors' inputs. */
  renameComputer(name: string): Promise<SyncView>;
  remoteSwitch(peerId: string, physical: string, input: number): Promise<SwitchStatus>;
  onRemoteSwitch(callback: (event: RemoteSwitch) => void): () => void;
  readPicture(id: string, name: string): Promise<ImageLevels>;
  setPicture(id: string, name: string, feature: ImageFeature, value: number): Promise<ImageResult>;
  getKnownDisplays(): Promise<KnownDisplay[]>;
  onKnownDisplays(callback: (displays: KnownDisplay[]) => void): () => void;
  resizeQuick(height: number): Promise<void>;
  hideQuick(): Promise<void>;
  openMainWindow(): Promise<void>;
  onQuickShown(callback: () => void): () => void;
  /** An input key in the quick panel: the main process switches as it does for a paired computer. */
  quickSwitch(id: string, name: string, input: number): Promise<SwitchStatus>;
  getPreferences(): Promise<PreferenceView>;
  setPreference<Key extends keyof Preferences>(key: Key, value: Preferences[Key]): Promise<PreferenceView>;
  setShortcut(action: AppShortcutAction, accelerator: string | null): Promise<PreferenceView>;
  /** While the owner records a combination, every global shortcut steps aside so the keys reach the page. */
  pauseShortcuts(paused: boolean): Promise<void>;
  onPreferences(callback: (view: PreferenceView) => void): () => void;
  /** The first-use guide was closed: it does not open by itself again on this computer. */
  firstUseSeen(): Promise<void>;
  getAwake(): Promise<AwakeView>;
  setAwake(manual: AwakeManual, everyone: boolean): Promise<AwakeChange>;
  updateAwake(patch: AwakePatch): Promise<AwakeView>;
  onAwake(callback: (view: AwakeView) => void): () => void;
  runningPrograms(): Promise<string[]>;
  onInputReading(callback: (event: { id: string; reading: Reading }) => void): () => void;
  getComeback(): Promise<ComebackView>;
  onComeback(callback: (view: ComebackView) => void): () => void;
  /** Switches back what coming back found. */
  restoreComeback(): Promise<void>;
  /** Every screen to this computer: the input named after it, or the one it showed when the owner left. */
  bringScreensHome(): Promise<void>;
  dismissComeback(): Promise<void>;
  getInput(): Promise<InputView>;
  setInput(patch: Partial<InputSettings>): Promise<InputView>;
  onInput(callback: (view: InputView) => void): () => void;
  /** Each paired computer's account of the Keyboard and mouse sessions it had with this one, asked now. */
  inputDiaries(): Promise<PeerDiary[]>;
  /** The lock screen service: whether it is installed, installing it (an administrator prompt) and removing it. */
  getLockService(): Promise<LockServiceView>;
  installLockService(): Promise<LockServiceView>;
  removeLockService(): Promise<LockServiceView>;
  onLockService(callback: (view: LockServiceView) => void): () => void;
  /** Following a button USB switch: the settings and how things stand, the devices plugged in now to pick from. */
  getUsb(): Promise<UsbView>;
  setUsb(patch: Partial<UsbSettings>): Promise<UsbView>;
  listUsbDevices(): Promise<UsbDevice[]>;
  onUsb(callback: (view: UsbView) => void): () => void;
  /** DeskSwitch Clipboard on this computer. */
  getClipboard(): Promise<ClipboardView>;
  setClipboard(patch: Partial<ClipboardSettings>): Promise<ClipboardView>;
  onClipboard(callback: (view: ClipboardView) => void): () => void;
}
