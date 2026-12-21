import { app, autoUpdater, BrowserWindow, globalShortcut, nativeTheme, powerMonitor, powerSaveBlocker, screen, type MenuItemConstructorOptions } from "electron";
import { dirname, join } from "node:path";
import {
  aliasChannels,
  awakeChannels,
  comebackChannels,
  inputChannels,
  lockChannels,
  clipboardChannels,
  chromeChannel,
  profileChannels,
  displayChannels,
  inputComputerChannels,
  inputsChannels,
  usbChannels,
  pictureChannels,
  preferenceChannels,
  quickChannels,
  syncChannels,
  updateChannels,
  versionChannel,
  aboutChannels,
  type AwakeChange,
  type PreferenceView,
  type ProfileAwakeResult,
  type ProfileOutcome,
  type ProfileRequest,
} from "../shared/api";
import { dictionaries, quietMessages, resolveLocale } from "../shared/locale";
import { SyncService } from "./sync/service";
import { SyncStore } from "./sync/store";
import { PictureService } from "./pictureService";
import { MonitorLocks } from "./monitorLocks";
import { fixturePicture, fixtureSetPicture } from "./fixturePicture";
import { imageResult, isDdcFeature, isImageFeature, isLevelValue, noLevels } from "../shared/imageLevels";
import { ScriptedUpdates, Updates, type UpdateService } from "./updater";
import { StagedUpdate } from "./stagedUpdate";
import { aboutInfo, openAboutLink } from "./about";
import type { UpdateStatus } from "../shared/update";
import { ProfileStore } from "./profileStore";
import { ProfileImports } from "./profileImport";
import { monitorNames } from "../shared/monitorAlias";
import { GlobalShortcuts, type ShortcutSystem } from "./globalShortcuts";
import { dueProfiles, listedProfiles, profileAwakeManual, thisComputer, type InputProfile, type ProfileListing } from "../shared/profiles";
import { appShortcutActions, defaultAppShortcuts, normalizeShortcut, yieldedDefaults, type AppShortcutAction } from "../shared/shortcuts";
import { MonitorAliasStore } from "./monitorAliasStore";
import { MonitorService } from "./monitorService";
import { MonitorPortCache } from "./monitorPortCache";
import { InputComputerStore } from "./inputComputerStore";
import { MonitorInputStore } from "./monitorInputStore";
import { inputsFor, markSeen, ownInputs, ownLabel, withInputs } from "../shared/monitorInputs";
import { provenSeeds } from "../shared/provenInputs";
import { validInput, type SwitchStatus } from "../shared/inputSwitch";
import type { DisplayTarget } from "../shared/monitor";
import { Displays } from "./displays";
import { Handlers, Pages, both, mainOnly, pageUrl } from "./pages";
import { PreferenceStore } from "./preferences";
import { QuickPanel } from "./quickPanel";
import { AppTray } from "./tray";
import { AwakeService, type AwakeSystem } from "./awake";
import { awakeDurations, isAwakeManual, liveManual, untilIn, type AwakeManual, type AwakeView } from "../shared/awake";
import { computerForInput, type InputComputer } from "../shared/inputComputer";
import { ComebackService, type ComebackSystem } from "./comeback";
import { InputService } from "./input";
import { LockAwareInject, LockService, ScriptedLock } from "./lockService";
import { ProcessCapture, RecordedInject, ScriptedCapture } from "./inputCapture";
import { ClipboardService } from "./clipboard";
import { ProcessClipboard, ScriptedClipboard } from "./clipboardSystem";
import { UsbFollow } from "./usbFollow";
import { usbNotice } from "../shared/usbFollow";
import { ProcessUsb, ScriptedUsb } from "./usbSystem";
import { followTarget, rivalsRunning, type Portal, type ScreenRect } from "../shared/input";
import { diaryAsk, diaryEntries, type PeerDiary } from "../shared/inputDiary";
import { diagnosticLines, type DiagnosticFacts } from "../shared/about";
import { defaultComeback, isComebackMode, type ComebackView } from "../shared/comeback";
import { inputLabel, isBuiltIn } from "../shared/monitor";

// The bar itself is painted by the renderer; the overlay only draws the window buttons over it.
const overlay = (dark: boolean) => ({ height: 40, color: "#00000000", symbolColor: dark ? "#edebe7" : "#2a2826" });
const surface = (dark: boolean) => (dark ? "#181716" : "#f8f7f4");
const icon = join(__dirname, "../../build/icon.png");

const profile = process.env.DESKSWITCH_TEST_USER_DATA;
if (profile) app.setPath("userData", profile);
// One data folder for the development build and the installed app, whatever the launch folder or package name.
else app.setPath("userData", join(app.getPath("appData"), "DeskSwitch"));
// Updates: the installed app follows GitHub; a test instance run from a copy of the packaged app can follow a local
// folder instead (DESKSWITCH_TEST_STAGED_FEED), preparing versions beside that copy and never beside the installed app.
function updateOptions() {
  const testFeed = profile && app.isPackaged ? process.env.DESKSWITCH_TEST_STAGED_FEED : undefined;
  const installed = app.isPackaged && !profile;
  const cache = testFeed ? join(profile!, "staged-cache") : join(process.env.LOCALAPPDATA ?? app.getPath("temp"), "deskswitch-updater", "staged");
  const staged = (installed || testFeed) && StagedUpdate.usable() ? new StagedUpdate(dirname(process.execPath), cache) : null;
  return { installed, staged, ...(testFeed ? { testFeed } : {}) };
}
// Started by Windows at sign-in: stay in the tray until called.
const loginArgs = ["--hidden"];
const startHidden = process.argv.includes("--hidden");

let mainWindow: BrowserWindow | null = null;
function showMain() {
  const window = mainWindow;
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

async function start() {
  const fixture = !!profile && process.env.DESKSWITCH_FIXTURE === "1";
  const folder = app.getPath("userData");
  const pages = new Pages();
  const handlers = new Handlers(pages);
  // Test instances start with the window closing the app and no tray notice on the owner's desktop.
  const preferences = new PreferenceStore(folder, {
    closeToTray: !profile,
    minimizeToTray: false,
    openAtLogin: false,
    comeback: defaultComeback,
    trayHintShown: !!profile,
    // Nor the first-use guide over what a test is looking at, unless the test is about it.
    firstUseShown: !!profile && process.env.DESKSWITCH_TEST_FIRST_USE !== "1",
    shortcuts: { ...defaultAppShortcuts },
  });
  await preferences.load();
  // A test instance never shows a tray icon or holds a global shortcut on the owner's desktop, unless a test asks.
  const trayAllowed = !profile || process.env.DESKSWITCH_TEST_TRAY === "1";
  const loginAvailable = app.isPackaged && !profile;
  let locale = resolveLocale(app.getLocale());
  let quitting = false;
  let input: InputService | null = null;
  let clipboard: ClipboardService | null = null;

  const service = new MonitorService();
  const picture = new PictureService();
  // Inputs and picture levels take turns on each monitor; see MonitorLocks.
  const locks = new MonitorLocks();
  const portCache = new MonitorPortCache(folder);
  const aliases = new MonitorAliasStore(folder);
  const inputComputers = new InputComputerStore(folder);
  const monitorInputs = new MonitorInputStore(folder);
  // A declared input found on its monitor for the first time is marked as read, and the main window learns it.
  let seenJobs = Promise.resolve();
  function inputSeen(display: DisplayTarget, code: number) {
    if (!display.own || !markSeen(display.own, code, Date.now())) return;
    seenJobs = seenJobs
      .then(async () => {
        // Judged again on what is saved: two readings in a row mark it once.
        const saved = inputsFor(await monitorInputs.list(), display);
        const next = saved && markSeen(saved, code, Date.now());
        if (!next) return;
        const targets = displays.setOwn(await monitorInputs.save(display, { replace: next.replace, inputs: next.inputs }));
        pages.send("main", displayChannels.targets, targets);
      })
      .catch(() => {});
  }
  const profiles = new ProfileStore(folder);
  let knownTimer: ReturnType<typeof setTimeout> | null = null;
  const displays = new Displays({
    service,
    portCache,
    locks,
    picture,
    fixture,
    cacheEnabled: !fixture || process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "port-cache",
    stateChanged: () => {
      sync.localChanged();
      if (knownTimer) return;
      knownTimer = setTimeout(() => {
        knownTimer = null;
        pages.send("quick", displayChannels.knownChanged, displays.known());
        void awake.check();
        refreshInput();
      }, 300);
    },
    topologyChanged: () => pages.send("main", displayChannels.changed),
    inputSeen,
  });
  // Only the installed app updates itself; a development build or a test instance has no feed to follow. A test can
  // play a scripted trip instead (DESKSWITCH_TEST_UPDATE=play), which fetches and installs nothing.
  const publishUpdate = (status: UpdateStatus) => pages.send("main", updateChannels.changed, status);
  const updates: UpdateService = profile && process.env.DESKSWITCH_TEST_UPDATE === "play" ? new ScriptedUpdates(app.getVersion(), publishUpdate) : new Updates(updateOptions(), publishUpdate);
  // DeskSwitch Sync stays off until the owner turns it on. A test instance keeps to loopback unless a test sets the host.
  const sync: SyncService = new SyncService(
    new SyncStore(folder),
    {
      host: process.env.DESKSWITCH_SYNC_HOST ?? (profile ? "127.0.0.1" : "0.0.0.0"),
      port: Number(process.env.DESKSWITCH_SYNC_PORT) || 47821,
      discoveryPort: Number(process.env.DESKSWITCH_SYNC_DISCOVERY_PORT) || 47820,
      targets: process.env.DESKSWITCH_SYNC_TARGETS?.split(",").filter(Boolean) ?? null,
    },
    {
      localState: async () => {
        const [savedAliases, computers] = await Promise.all([aliases.list().catch(() => []), inputComputers.list().catch(() => [])]);
        return {
          ...displays.syncState(savedAliases, computers),
          awake: awake.summary(),
          input: { accepts: !!input?.accepts() },
          clipboard: { accepts: !!clipboard?.accepts() },
          profiles: true,
          version: app.getVersion(),
        };
      },
      runAwake: (manual) => awake.setManual(manual).then(() => true),
      runSwitch: async (physical, input) => {
        const display = displays.byPhysical(physical);
        if (!display || (profile && !fixture)) return "missingTarget";
        return switchHere(display, input);
      },
      publish: (view) => {
        pages.send("all", syncChannels.changed, view);
        refreshInput();
        clipboard?.refresh();
      },
      input: (peerId, message) => input?.message(peerId, message),
      clipboard: (peerId, message) => clipboard?.message(peerId, message),
      // Asked before the profiles are read at start, this fails quietly and the other side counts no answer.
      profiles: async () => imports.shared(),
      diary: (peerId) => input?.diaryFor(peerId) ?? [],
      peerGone: (peerId) => {
        input?.peerGone(peerId);
        clipboard?.peerGone(peerId);
        imports.forget(peerId);
      },
    },
    process.env.DESKSWITCH_SYNC_NAME,
  );

  // A switch asked from outside the main window (a paired computer, the quick panel): the same path as a key there.
  // The main window shows the result as if its own key had done it, and an unconfirmed result is read again once.
  async function switchHere(display: DisplayTarget, input: number): Promise<SwitchStatus> {
    const status = await displays.switchTarget(display.id, display.name, input);
    pages.send("main", displayChannels.remote, { id: display.id, input, status });
    if (status === "reportedOtherInput" || status === "sentUnconfirmed" || status === "deliveryUnknown") {
      const reading = await displays.probe(display.id, "current").catch(() => null);
      if (reading) pages.send("main", displayChannels.reading, { id: display.id, reading });
    }
    return status;
  }

  // DeskSwitch Awake. A test instance never holds a real power request; its power and programs are simulated.
  const native = profile ? null : await import("./native/system");
  const awakeSystem: AwakeSystem = native
    ? {
        hold: (display) => {
          const id = powerSaveBlocker.start(display ? "prevent-display-sleep" : "prevent-app-suspension");
          return () => {
            if (powerSaveBlocker.isStarted(id)) powerSaveBlocker.stop(id);
          };
        },
        power: () => native.powerFacts(),
        running: () => picture.programs(),
      }
    : // A test may add program names of its own (DESKSWITCH_TEST_PROGRAMS), to play another program running here.
      {
        hold: () => () => {},
        power: () => ({ battery: true, ac: true, percent: 80 }),
        running: async () => ["explorer.exe", "obs64.exe", ...(process.env.DESKSWITCH_TEST_PROGRAMS?.split(",").filter(Boolean) ?? [])],
      };
  // Input associations here first, then the names paired computers gave, mapped onto the same monitors.
  const allAssignments = async (): Promise<InputComputer[]> => {
    const local = await inputComputers.list().catch(() => []);
    const targets = displays.targets();
    const remote = sync
      .view()
      .peers.flatMap((peer) =>
        (peer.state?.computers ?? []).flatMap((item) =>
          targets
            .filter((target) => target.physical === item.physical && target.name)
            .map((target) => ({ path: target.id, model: target.name, connector: target.connector, input: item.input, computer: item.computer })),
        ),
      );
    return [...local, ...remote];
  };
  const awake: AwakeService = new AwakeService(folder, awakeSystem, {
    onScreen: async (computer) => {
      const shown = displays.known().filter((item) => item.input !== null);
      if (!shown.length) return null;
      const assignments = await allAssignments();
      return shown.some((item) => computerForInput(item.target, item.input!, assignments) === computer);
    },
    computers: async () => [...new Set((await allAssignments()).map((item) => item.computer))].sort((a, b) => a.localeCompare(b)),
    thisName: () => sync.view().me.name || null,
    readInputs: async () => {
      for (const item of displays.known()) {
        if (displays.busy()) return;
        const reading = await displays.probe(item.target.id, "current").catch(() => null);
        if (reading) pages.send("main", displayChannels.reading, { id: item.target.id, reading });
      }
    },
    publish: (view) => {
      pages.send("all", awakeChannels.changed, view);
      refreshTooltip();
      sync.localChanged();
    },
  });
  // Coming back to this computer. A test instance never watches the owner's real presence: the comeback scenario plays
  // one absence (untouched from 8 s to 14 s after start) while its portrait screen hops to another input by itself.
  const comebackScript = fixture && process.env.DESKSWITCH_FIXTURE_TOPOLOGY === "comeback";
  const started = Date.now();
  const comebackSystem: ComebackSystem = profile
    ? {
        idleSeconds: () => {
          const elapsed = Date.now() - started;
          return comebackScript && elapsed > 8_000 && elapsed < 14_000 ? 600 : 0;
        },
        watch: () => () => {},
      }
    : {
        // Sending keyboard and mouse to another computer is not being here.
        idleSeconds: () => (input?.sending() ? 3600 : powerMonitor.getSystemIdleTime()),
        watch: (away, back) => {
          const events = [
            ["lock-screen", away],
            ["suspend", away],
            ["unlock-screen", back],
            ["resume", back],
          ] as const;
          for (const [event, listener] of events) powerMonitor.on(event as "lock-screen", listener);
          return () => {
            for (const [event, listener] of events) powerMonitor.off(event as "lock-screen", listener);
          };
        },
      };
  const portLabel = (id: string, input: number) => ownLabel(displays.target(id)?.own, input) || inputLabel(input, false);
  const screenName = async (id: string, name: string) => (await aliases.list().catch(() => [])).find((item) => item.path === id && item.name === name)?.alias || name;
  const comeback: ComebackService = new ComebackService(
    comebackSystem,
    {
      mode: () => preferences.get().comeback,
      known: () =>
        displays
          .known()
          .filter((item) => item.target.name && !item.stale)
          .map((item) => ({ id: item.target.id, name: item.target.name, ...(item.target.physical ? { physical: item.target.physical } : {}), input: item.input })),
      read: async (id) => {
        const reading = await displays.probe(id, "current").catch(() => null);
        if (!reading) return null;
        pages.send("main", displayChannels.reading, { id, reading });
        return reading.issue || !validInput(reading.input) ? null : reading.input;
      },
      // Asked here (a key, a profile, a paired computer through this one), or by a paired computer on its own cable.
      asked: (screen, since) =>
        displays.switchedAt(screen.id) > since || sync.view().peers.some((peer) => peer.state?.monitors.some((monitor) => monitor.physical === screen.physical && (monitor.switchedAt ?? 0) > since)),
      home: async () => {
        const me = sync.view().me.name.toLocaleLowerCase();
        const named = new Map<string, number>();
        for (const item of await allAssignments()) {
          const display = displays.target(item.path) ?? displays.targets().find((target) => target.id.toLowerCase() === item.path.toLowerCase());
          if (!display || display.name !== item.model || item.computer.toLocaleLowerCase() !== me || named.has(display.id)) continue;
          if (displays.switchablePorts(display).includes(item.input)) named.set(display.id, item.input);
        }
        return named;
      },
      switch: async (id, name, input) => {
        const display = displays.target(id);
        if ((profile && !fixture) || !display || display.name !== name) return "missingTarget";
        return switchHere(display, input);
      },
      busy: () => displays.busy(),
      publish: (view) => pages.send("all", comebackChannels.changed, view),
      notify: (view) => void comebackNotice(view),
    },
    profile ? { tickMs: 500, settleMs: 300, retryMs: 300, attempts: 2 } : undefined,
  );
  // The notice by the clock: what moved, or what came back. A click on a "moved" notice brings it back.
  async function comebackNotice(view: ComebackView) {
    if (!tray || !view.changes.length) return;
    const lines = await Promise.all(
      view.changes.map(async (change) => `${await screenName(change.id, change.name)}: ${change.to === null ? "?" : portLabel(change.id, change.to)} → ${portLabel(change.id, change.from)}`),
    );
    if (view.stage === "found")
      notice(text().comebackFoundTitle, `${lines.join("\n")}\n${text().comebackFoundClick}`, () => {
        if (comeback.view().stage === "found") void comeback.restore();
      });
    else {
      const failed = view.changes.filter((change) => change.status !== "switchConfirmed" && change.status !== "alreadyActive").length;
      notice(failed ? text().comebackSomeFailed : text().comebackDoneTitle, lines.join("\n"));
    }
  }
  const clock = (at: number) => new Date(at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const awakeTooltip = (view: AwakeView) =>
    view.state.active && !view.settings.hidden ? `DeskSwitch · ${view.state.until !== null ? `${text().awakeOnUntil} ${clock(view.state.until)}` : text().awakeOn}` : "DeskSwitch";
  // DeskSwitch Input. A test instance never hooks the owner's keyboard and mouse nor presses a key on this desktop:
  // a stand-in plays one scripted trip (DESKSWITCH_TEST_INPUT=play) and another keeps a cursor of its own.
  const screenRects = (): ScreenRect[] =>
    displays
      .targets()
      .flatMap((target) => (target.bounds && target.bounds.width > 0 ? [{ id: target.id, name: target.name, ...(target.physical ? { physical: target.physical } : {}), ...target.bounds }] : []));
  const inputPeers = () => sync.view().peers.map((peer) => ({ id: peer.id, name: peer.name, online: peer.online, accepts: !!peer.state?.input?.accepts }));
  let inputRoutes: { screens: ScreenRect[]; portals: Portal[]; mine: string[]; shown: (string | null | undefined)[] } = { screens: [], portals: [], mine: [], shown: [] };
  const injectNative = profile ? null : await import("./native/inputInject");
  // The lock screen service. A test instance never asks Windows about services nor installs one: a stand-in keeps a
  // state of its own (DESKSWITCH_TEST_LOCK_SERVICE says how it starts).
  const lock = new LockService(
    profile
      ? new ScriptedLock(process.env.DESKSWITCH_TEST_LOCK_SERVICE)
      : (await import("./native/lockService")).lockSystem(join(process.resourcesPath, "service", "DeskSwitchLockService.exe"), app.getPath("exe"), app.isPackaged),
    (view) => pages.send("all", lockChannels.changed, view),
  );
  // Windows tells when this computer locks and unlocks: locked, the app reaches for the service's helper.
  const screenLocked = () => {
    lock.locked();
    input?.away();
  };
  const screenUnlocked = () => lock.unlocked();
  if (!profile) powerMonitor.on("lock-screen", screenLocked).on("unlock-screen", screenUnlocked);
  input = new InputService(
    folder,
    profile ? new ScriptedCapture(process.env.DESKSWITCH_TEST_INPUT === "play") : new ProcessCapture(),
    injectNative
      ? // On the password screen of a locked computer the service's helper plays what this app cannot.
        new LockAwareInject(
          {
            screens: screenRects,
            cursor: injectNative.cursorPosition,
            move: injectNative.injectMove,
            button: injectNative.injectButton,
            wheel: injectNative.injectWheel,
            key: injectNative.injectKey,
          },
          lock,
          injectNative.normalizedPoint,
        )
      : // A test may say which click "locks" this stand-in (DESKSWITCH_TEST_INPUT_LOCK), to play a password prompt.
        new RecordedInject(screenRects, Number(process.env.DESKSWITCH_TEST_INPUT_LOCK) || 0),
    {
      peers: inputPeers,
      send: (peerId, message) => sync.sendTo(peerId, message),
      screens: () => inputRoutes,
      follow: () => followTarget(inputRoutes.shown, sync.view().me.name, inputPeers()),
      homeAccelerator: () => preferences.get().shortcuts.home ?? defaultAppShortcuts.home,
      bringHome: () => void comeback.bringHome(),
      // Windows answers where the cursor is only while this desktop is in front.
      present: () => !injectNative || injectNative.cursorPosition() !== null,
      // For the diary: the program in front at a click. A test instance names a stand-in.
      front: () => (injectNative ? injectNative.frontProgram() : { program: "notepad.exe", admin: false }),
      // The cursor is back here and nothing on this screen says why: a notice by the clock does.
      shutOut: (name) => notice(text().inputShutTitle, text().inputShutBody.replaceAll("{name}", name)),
      publish: (view) => {
        pages.send("all", inputChannels.changed, view);
        refreshTooltip();
      },
    },
  );
  // The routes: this computer's screens, the computer each one shows and the paired computer behind that name.
  let inputJob = Promise.resolve();
  function refreshInput() {
    if (!input) return;
    inputJob = inputJob
      .then(async () => {
        const assignments = await allAssignments();
        const peers = sync.view().peers;
        const screens = screenRects();
        const known = displays.known();
        const shown = known.map((item) => (item.input === null ? undefined : (computerForInput(item.target, item.input, assignments) ?? null)));
        const portals = known.flatMap((item, index): Portal[] => {
          const name = shown[index]?.toLocaleLowerCase();
          const peer = name ? peers.find((candidate) => candidate.name.toLocaleLowerCase() === name) : undefined;
          const screen = screens.find((rect) => rect.id === item.target.id);
          return peer && screen ? [{ screen, peer: peer.id }] : [];
        });
        // The screens whose confirmed input carries this computer's name: what it tells a paired computer it is on.
        const me = sync.view().me.name.toLocaleLowerCase();
        const mine = known.flatMap((item, index) => (me && shown[index]?.toLocaleLowerCase() === me ? [item.target.id] : []));
        inputRoutes = { screens, portals, mine, shown };
        input?.refresh();
      })
      .catch(() => {});
  }
  // The icon by the clock: its tip, and the second screen in blue while this computer is held awake. Hidden by Coffee
  // break, Keep awake changes neither.
  function refreshTooltip() {
    const state = input?.view().state;
    const view = awake.view();
    tray?.tooltip(state?.role === "sending" ? `DeskSwitch · ${text().inputTooltipSending} ${state.name}` : awakeTooltip(view));
    tray?.lit(view.state.active && !view.settings.hidden);
  }
  // DeskSwitch Clipboard. A test instance never reads or writes the owner's clipboard: a stand-in copies scripted text
  // (DESKSWITCH_TEST_CLIP=play) and takes what arrives without touching Windows.
  clipboard = new ClipboardService(folder, profile ? new ScriptedClipboard(process.env.DESKSWITCH_TEST_CLIP === "play") : new ProcessClipboard(), {
    peers: () => sync.view().peers.map((peer) => ({ id: peer.id, name: peer.name, online: peer.online, accepts: !!peer.state?.clipboard?.accepts })),
    send: (peerId, message) => sync.sendTo(peerId, message),
    backlog: (peerId) => sync.backlog(peerId),
    publish: (view) => pages.send("all", clipboardChannels.changed, view),
  });
  await clipboard.start();
  // The inputs the owner declared, before any window lists the monitors.
  displays.setOwn(await monitorInputs.list().catch(() => []));
  // Sync starts only now: the first state it sends to a paired computer carries Keep awake, Input and Clipboard.
  void sync.start().catch((error) => console.error("Sync:", error));
  // "All" sends the same manual mode to every connected paired computer; each answers for itself.
  async function setAwake(manual: AwakeManual, everyone: boolean): Promise<AwakeChange> {
    const view = await awake.setManual(manual);
    const online = everyone ? sync.view().peers.filter((peer) => peer.online) : [];
    const peers = await Promise.all(online.map(async (peer) => ({ id: peer.id, name: peer.name, done: await sync.remoteAwake(peer.id, manual) })));
    return { view, peers };
  }

  // Profiles: a global shortcut, the quick panel and the tray all hand the profile to the main window, which applies
  // it as a click would and reports how it ended. One that applies itself (a set hour, the USB switch) says so: the
  // window stays on the page it is on.
  const runProfile = (id: string, own = false) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    pages.send("main", profileChannels.activate, { id, ...(own ? { own: true as const } : {}) } satisfies ProfileRequest);
    return true;
  };
  // The notice by the clock, and what a click on it does: only the last one shown can be clicked.
  let noticeClick: (() => void) | null = null;
  const notice = (title: string, body: string, click: (() => void) | null = null) => {
    if (!tray) return;
    noticeClick = click;
    tray.balloon(title, body);
  };
  // The way home, asked on this computer: keyboard and mouse come back from wherever they are (or go back to the
  // computer that was sending them here), then the screens.
  const bringHome = () => {
    input?.home();
    void comeback.bringHome();
  };
  const quickTest = !!profile && process.env.DESKSWITCH_TEST_QUICK === "1";
  const quick = new QuickPanel(pages, surface, !quickTest);
  // Global shortcuts: the app's own actions first, then the profiles. A test instance never takes a combination on
  // the owner's desktop: a stand-in accepts every one but Ctrl+Alt+F12, which plays a combination another app holds.
  const shortcutSystem: ShortcutSystem = profile ? { register: (accelerator) => accelerator !== "Ctrl+Alt+F12", unregister: () => {} } : globalShortcut;
  const shortcuts = new GlobalShortcuts(shortcutSystem);
  let profileList: InputProfile[] = [];
  const appActions: Record<AppShortcutAction, () => void> = {
    quick: () => quick.toggle(tray?.bounds()),
    open: showMain,
    awake: () => void setAwake(liveManual(awake.view().settings.manual, Date.now()).mode === "off" ? { mode: "on" } : { mode: "off" }, false),
    home: () => bringHome(),
    // Keyboard and mouse only: the same return as Home for input, without bringing the screens back.
    input: () => input?.home(),
    // Coffee break: hides or shows everything about Keep awake on this computer. What is set keeps working.
    coffee: () => void awake.update({ hidden: !awake.view().settings.hidden }).catch(() => {}),
  };
  function applyShortcuts(): ProfileListing {
    const own = appShortcutActions.flatMap((action) => {
      const accelerator = preferences.get().shortcuts[action];
      return accelerator ? [{ id: `app:${action}`, accelerator, run: appActions[action] }] : [];
    });
    const profileShortcuts = profileList.flatMap((item) => (item.shortcut ? [{ id: `profile:${item.id}`, accelerator: item.shortcut, run: () => void runProfile(item.id) }] : []));
    const refused = shortcuts.update([...own, ...profileShortcuts]);
    return { profiles: profileList, unavailableShortcuts: refused.filter((id) => id.startsWith("profile:")).map((id) => id.slice(8)) };
  }
  let profileJobs = Promise.resolve();
  function withProfiles(load: () => Promise<InputProfile[]>) {
    const job = profileJobs.then(load).then(async (items) => {
      profileList = items;
      const own = preferences.get().shortcuts;
      const yielded = yieldedDefaults(
        own,
        (action) => preferences.shortcutChosen(action),
        items.map((item) => item.shortcut),
      );
      if (yielded.length) await preferences.setShortcuts({ ...own, ...Object.fromEntries(yielded.map((action) => [action, null])) }).catch(() => {});
      const listing = applyShortcuts();
      pages.send("all", profileChannels.changed, listing);
      pages.send("main", preferenceChannels.changed, preferenceView());
      return listing;
    });
    profileJobs = job.then(
      () => {},
      () => {},
    );
    return job;
  }

  // Profiles with set hours apply themselves while the app runs, through the main window like a click. A busy window
  // gets three more tries, half a minute apart; a time that passed while the app was closed or asleep is let go.
  let scheduleLook = Date.now();
  const scheduleRetries = new Map<string, { tries: number; timer: ReturnType<typeof setTimeout> | null }>();
  const scheduleTimer = setInterval(() => {
    const now = Date.now();
    for (const item of dueProfiles(profileList, scheduleLook, now)) {
      scheduleRetries.set(item.id, { tries: 0, timer: null });
      void runProfile(item.id, true);
    }
    scheduleLook = now;
  }, 20_000);
  // Profiles the USB switch asked for, by the way the device went: when one ends, a notice by the clock says so.
  const usbAsked = new Map<string, "arrived" | "left">();
  const scheduledOutcome = (outcome: ProfileOutcome) => {
    const retry = scheduleRetries.get(outcome.id);
    if (retry) {
      if (!outcome.busy || retry.tries >= 3) scheduleRetries.delete(outcome.id);
      else {
        retry.tries++;
        retry.timer = setTimeout(() => void runProfile(outcome.id, true), 30_000);
      }
    }
    // Still to be tried again: the notice waits for how it ends.
    const way = usbAsked.get(outcome.id);
    if (!way || scheduleRetries.has(outcome.id)) return;
    usbAsked.delete(outcome.id);
    const { title, body } = usbNotice(text(), way, outcome);
    notice(title, body, showMain);
  };
  // While Keep awake is hidden, no text of the tray names it.
  const quiet = { "pt-BR": quietMessages(dictionaries["pt-BR"]), en: quietMessages(dictionaries.en) };
  const text = () => (awake.view().settings.hidden ? quiet : dictionaries)[locale];
  const shownProfiles = () => listedProfiles(profileList, awake.view().settings.hidden);
  const trayMenu = (): MenuItemConstructorOptions[] => [
    { label: text().trayOpen, click: showMain },
    { label: text().trayQuick, accelerator: preferences.get().shortcuts.quick ?? undefined, click: () => quick.show(tray?.bounds()) },
    { label: text().shortcutHome, accelerator: preferences.get().shortcuts.home ?? undefined, click: () => bringHome() },
    { type: "separator" },
    {
      label: text().trayProfiles,
      submenu: shownProfiles().length
        ? shownProfiles().map((item) => ({ label: item.name, accelerator: item.shortcut, click: () => void runProfile(item.id) }))
        : [{ label: text().trayNoProfiles, enabled: false }],
    },
    ...(awake.view().settings.hidden ? [] : [awakeMenu()]),
    { type: "separator" },
    { label: text().trayQuit, click: () => app.quit() },
  ];
  const awakeMenu = (): MenuItemConstructorOptions => ({
    label: text().awakeTitle,
    submenu: (() => {
      const manual = liveManual(awake.view().settings.manual, Date.now());
      const item = (label: string, next: () => AwakeManual, checked: boolean): MenuItemConstructorOptions => ({ label, type: "radio", checked, click: () => void setAwake(next(), false) });
      const durations = { 30: text().awake30, 60: text().awake60, 120: text().awake120, 240: text().awake240 } as const;
      return [
        item(text().awakeOff, () => ({ mode: "off" }), manual.mode === "off"),
        ...awakeDurations.map((minutes) => item(durations[minutes], () => untilIn(Date.now(), minutes), false)),
        item(text().awakeAlways, () => ({ mode: "on" }), manual.mode === "on"),
        ...(manual.mode === "until" ? [{ label: `${text().awakeOnUntil} ${clock(manual.until)}`, type: "radio" as const, checked: true, enabled: false }] : []),
      ];
    })(),
  });
  const tray = trayAllowed
    ? new AppTray(join(__dirname, "../../build"), {
        quick: (anchor) => quick.toggle(anchor),
        menu: trayMenu,
        balloonClick: () => noticeClick?.(),
      })
    : null;
  void withProfiles(() => profiles.list()).catch(() => {});
  // Following a button USB switch. A test instance never lists the owner's USB devices: a stand-in has its own.
  const usb = new UsbFollow(
    folder,
    // DESKSWITCH_TEST_USB=real lets a test instance list this computer's devices through the USB process: a read.
    profile && process.env.DESKSWITCH_TEST_USB !== "real" ? new ScriptedUsb(process.env.DESKSWITCH_TEST_USB) : new ProcessUsb(),
    {
      profiles: () => profileList.map(({ id, name }) => ({ id, name })),
      // Like a profile at its set hour: a window busy with something else gets a few more tries.
      run: (id, way) => {
        scheduleRetries.set(id, { tries: 0, timer: null });
        usbAsked.set(id, way);
        return runProfile(id, true);
      },
      publish: (view) => pages.send("main", usbChannels.changed, view),
    },
    profile ? { pollMs: 300, settleMs: 600, wakeMs: 1_000 } : undefined,
  );
  void usb.start().catch(() => {});
  const usbWoke = () => usb.woke();
  if (!profile) powerMonitor.on("resume", usbWoke);
  // Profiles copied from paired computers. A monitor is told to them by its physical key and the name it has here;
  // one this computer does not list right now goes without a key, and stays out of the copy.
  const imports: ProfileImports = new ProfileImports({
    peers: () => sync.view().peers,
    ask: (peerId) => sync.remoteProfiles(peerId),
    local: () => profileList,
    around: () => ({
      screens: displays.targets().map((target) => ({ path: target.id, name: target.name, ...(target.physical ? { physical: target.physical } : {}) })),
      me: sync.view().me.id,
      copyName: text().importCopyName,
    }),
    describer: async () => {
      const names = monitorNames(await aliases.list().catch(() => []));
      return (target) => {
        const display = displays.target(target.path);
        const listed = display?.name === target.name ? display : undefined;
        return { physical: listed?.physical ?? null, name: names.forAssignment(target) || (listed && isBuiltIn(listed) ? text().builtInName : text().name) };
      };
    },
    save: (item) => withProfiles(() => profiles.change("save", item)),
  });

  function preferenceView(): PreferenceView {
    const { closeToTray, minimizeToTray, openAtLogin, comeback: comebackMode, shortcuts: own, firstUseShown } = preferences.get();
    const refused = shortcuts.refusedIds();
    return {
      closeToTray: closeToTray && !!tray,
      minimizeToTray: minimizeToTray && !!tray,
      openAtLogin: loginAvailable ? app.getLoginItemSettings({ args: loginArgs }).openAtLogin : openAtLogin,
      comeback: comebackMode,
      tray: !!tray,
      loginAvailable,
      shortcuts: own,
      refusedShortcuts: appShortcutActions.filter((action) => refused.includes(`app:${action}`)),
      firstUse: !firstUseShown,
    };
  }

  // The main window.
  const url = pageUrl();
  const window = new BrowserWindow({
    title: "DeskSwitch",
    titleBarStyle: "hidden",
    backgroundColor: surface(nativeTheme.shouldUseDarkColors),
    titleBarOverlay: overlay(nativeTheme.shouldUseDarkColors),
    icon,
    width: 1100,
    height: 760,
    minWidth: 480,
    minHeight: 420,
    show: false,
    autoHideMenuBar: true,
    // Shortcuts and the quick panel apply profiles through this page while it sits hidden in the tray.
    webPreferences: { preload: join(__dirname, "../preload/index.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  mainWindow = window;
  window.setMenu(null);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  pages.add(window.webContents, "main", url.href);
  // Closing keeps the app in the tray when the owner chose so; the first time, the icon says where it went.
  window.on("close", (event) => {
    if (quitting || !tray || !preferences.get().closeToTray) return;
    event.preventDefault();
    window.hide();
    if (!preferences.get().trayHintShown) {
      notice(text().trayHintTitle, text().trayHint);
      void preferences.set("trayHintShown", true).catch(() => {});
    }
  });
  // Minimizing can send the window to the tray too, when the owner asks for it.
  window.on("minimize", () => {
    if (tray && preferences.get().minimizeToTray) window.hide();
  });
  window.once("closed", () => {
    mainWindow = null;
    app.quit();
  });

  // Every handler checks its sender; the quick panel reaches only what it shows.
  handlers.handle(versionChannel, both, () => app.getVersion());
  handlers.handle(aboutChannels.info, mainOnly, () => aboutInfo());
  handlers.handle(aboutChannels.open, mainOnly, (link) => openAboutLink(link, !!profile));
  handlers.handle(updateChannels.status, mainOnly, () => updates.current());
  handlers.handle(updateChannels.check, mainOnly, () => updates.check());
  handlers.handle(updateChannels.install, mainOnly, () => updates.install());
  handlers.handle(pictureChannels.read, both, async (id, name) => {
    if (!displays.listedName(id, name)) return { ...noLevels };
    return fixture ? fixturePicture(id, name as string) : locks.run(id, () => picture.read(id, name as string)).catch(() => ({ ...noLevels }));
  });
  handlers.handle(pictureChannels.set, both, async (id, name, feature, value) => {
    if (profile && !fixture) throw new Error("Hardware writes disabled for test instances");
    if (!isImageFeature(feature) || !isLevelValue(value)) throw new Error("Invalid picture level");
    if (!displays.listedName(id, name)) return imageResult("missingTarget");
    if (fixture) return fixtureSetPicture(id, name as string, feature, value);
    // SDR brightness goes to Windows, not over the monitor's DDC/CI bus: it does not wait for the monitor's turn.
    const job = () => picture.set({ action: "set", id, name: name as string, feature, value });
    return (isDdcFeature(feature) ? locks.run(id, job) : job()).catch(() => imageResult("deliveryUnknown"));
  });
  handlers.handle(syncChannels.view, both, () => sync.view());
  handlers.handle(syncChannels.enable, mainOnly, (enabled) => {
    if (typeof enabled !== "boolean") throw new Error("Invalid sync switch");
    return sync.setEnabled(enabled);
  });
  handlers.handle(syncChannels.pair, mainOnly, (deviceId) => {
    if (typeof deviceId !== "string") throw new Error("Invalid device");
    return sync.startPairing(deviceId);
  });
  handlers.handle(syncChannels.answer, mainOnly, (accept) => {
    if (typeof accept !== "boolean") throw new Error("Invalid answer");
    return sync.answerPairing(accept);
  });
  handlers.handle(syncChannels.rename, mainOnly, async (name) => {
    if (typeof name !== "string") throw new Error("Invalid computer name");
    const view = await sync.rename(name);
    void awake.check();
    return view;
  });
  handlers.handle(syncChannels.unpair, mainOnly, (peerId) => {
    if (typeof peerId !== "string") throw new Error("Invalid peer");
    return sync.unpair(peerId);
  });
  handlers.handle(syncChannels.remote, mainOnly, (peerId, physical, input) => {
    if (typeof peerId !== "string" || typeof physical !== "string" || !validInput(input)) throw new Error("Invalid remote switch");
    return sync.remoteSwitch(peerId, physical, input);
  });
  handlers.handle(aliasChannels.list, both, () => aliases.list());
  handlers.handle(aliasChannels.save, mainOnly, (path, name, alias) => {
    if (typeof path !== "string" || typeof name !== "string" || !name.trim() || !displays.listedName(path, name)) throw new Error("Unlisted monitor identity");
    return aliases.save(path, name, alias).then((saved) => {
      sync.localChanged();
      return saved;
    });
  });
  // Inputs the owner declares for a monitor. When each was read there is this computer's own account, never the
  // page's: kept from before, or now for the input the monitor is on.
  handlers.handle(inputsChannels.save, mainOnly, async (path, name, value) => {
    if (typeof path !== "string" || !displays.listedName(path, name)) throw new Error("Unlisted monitor identity");
    const display = displays.target(path)!;
    if (isBuiltIn(display) || !display.name) throw new Error("No inputs to declare");
    const wanted = value === null ? null : ownInputs(value);
    if (value !== null && !wanted) throw new Error("Invalid inputs");
    const current = displays.known().find((item) => item.target.id === path)?.input ?? null;
    const own = wanted && {
      replace: wanted.replace,
      inputs: wanted.inputs.map(({ code, label }) => {
        const seenAt = display.own?.inputs.find((item) => item.code === code)?.seenAt ?? (current === code ? Date.now() : undefined);
        return { code, label, ...(seenAt ? { seenAt } : {}) };
      }),
    };
    const targets = displays.setOwn(await monitorInputs.save(display, own));
    // The main window follows at once, with its readings as they are.
    pages.send("main", displayChannels.targets, targets);
    sync.localChanged();
    refreshInput();
    return targets;
  });
  handlers.handle(inputComputerChannels.list, both, () => inputComputers.list());
  handlers.handle(inputComputerChannels.save, mainOnly, (path, name, connector, input, computer) => {
    const display = displays.listedComputerTarget(path, name, connector);
    if (!validInput(input) || !displays.switchablePorts(display).includes(input)) throw new Error("Unlisted input");
    return inputComputers.save(display, input, computer).then((saved) => {
      sync.localChanged();
      refreshInput();
      return saved;
    });
  });
  handlers.handle(profileChannels.list, both, () => withProfiles(() => profiles.list()));
  handlers.handle(profileChannels.save, mainOnly, (value) => {
    const wanted = value && typeof value === "object" ? normalizeShortcut((value as InputProfile).shortcut) : null;
    if (wanted && appShortcutActions.some((action) => preferences.get().shortcuts[action] === wanted)) throw new Error("Shortcut taken");
    return withProfiles(() => profiles.change("save", value));
  });
  handlers.handle(profileChannels.remove, mainOnly, (id) => withProfiles(() => profiles.change("remove", id)));
  handlers.handle(profileChannels.run, both, (id) => {
    if (typeof id !== "string" || !profileList.some((item) => item.id === id)) throw new Error("Unknown profile");
    return runProfile(id);
  });
  // A profile's Keep awake, read from the saved profile only: this computer at once, each paired computer by request.
  handlers.handle(profileChannels.awake, mainOnly, async (id) => {
    const item = profileList.find((candidate) => candidate.id === id);
    if (!item) throw new Error("Unknown profile");
    const now = Date.now();
    const peers = sync.view().peers;
    return Promise.all(
      (item.awake ?? []).map(async ({ computer, name, mode }): Promise<ProfileAwakeResult> => {
        const manual = profileAwakeManual(mode, now);
        if (computer === thisComputer) {
          await awake.setManual(manual);
          return { computer, name: "", mode, status: "done" };
        }
        const peer = peers.find((candidate) => candidate.id === computer);
        const result = { computer, name: peer?.name ?? name ?? "", mode };
        if (!peer) return { ...result, status: "unpaired" };
        if (!peer.online) return { ...result, status: "offline" };
        return { ...result, status: (await sync.remoteAwake(peer.id, manual)) ? "done" : "noAnswer" };
      }),
    );
  });
  handlers.handle(profileChannels.offers, mainOnly, () => imports.offers());
  handlers.handle(profileChannels.import, mainOnly, (picks) => imports.run(picks));
  handlers.handle(profileChannels.report, mainOnly, (outcome) => {
    const item = outcome as ProfileOutcome;
    const count = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1024;
    if (!item || typeof item.id !== "string" || typeof item.name !== "string" || item.name.length > 64 || !count(item.confirmed) || !count(item.total)) throw new Error("Invalid outcome");
    pages.send("quick", profileChannels.outcome, { id: item.id, name: item.name, confirmed: item.confirmed, total: item.total, ...(item.busy ? { busy: true } : {}) });
    scheduledOutcome(item);
  });
  handlers.handle(chromeChannel, mainOnly, (dark, language) => {
    if (typeof dark !== "boolean" || typeof language !== "string") throw new Error("Invalid appearance");
    locale = resolveLocale(language);
    window.setTitleBarOverlay(overlay(dark));
    window.setBackgroundColor(surface(dark));
  });
  // A monitor whose inputs were proven on the bench gets them as declared inputs the first time it is listed here.
  async function giveProven(targets: DisplayTarget[]) {
    // No such monitor on this desk: nothing is read from disk.
    if (!provenSeeds(targets, [], []).length) return targets;
    const listed = () => targets.map((target) => displays.target(target.id) ?? target);
    try {
      const seeds = provenSeeds(targets, await monitorInputs.list(), await monitorInputs.provenGiven());
      if (!seeds.length) return targets;
      let saved = await monitorInputs.list();
      for (const { target, own } of seeds) {
        saved = await monitorInputs.save(target, own);
        await monitorInputs.markProvenGiven(target.physical!);
      }
      displays.setOwn(saved);
      return listed();
    } catch (error) {
      // The files could not be read or written: the monitor still has its proven inputs while the app is open.
      console.error("Proven inputs:", error);
      const kept = displays.declared();
      displays.setOwn(provenSeeds(targets, kept, []).reduce((list, { target, own }) => withInputs(list, target, own), kept));
      return listed();
    }
  }
  handlers.handle(displayChannels.list, mainOnly, async () => giveProven(await displays.list()));
  handlers.handle(displayChannels.probe, mainOnly, (id, mode = "full") => {
    if (typeof id !== "string" || !displays.target(id)) throw new Error("Unlisted target");
    if (mode !== "full" && mode !== "current" && mode !== "ports") throw new Error("Invalid input read");
    return displays.probe(id, mode);
  });
  handlers.handle(displayChannels.switch, mainOnly, (id, name, input) => {
    if (profile && !fixture) throw new Error("Hardware writes disabled for test instances");
    if (typeof id !== "string" || typeof name !== "string" || !validInput(input)) throw new Error("Invalid input switch");
    return displays.switchTarget(id, name, input);
  });
  handlers.handle(displayChannels.known, both, () => displays.known());
  handlers.handle(awakeChannels.view, both, () => awake.view());
  handlers.handle(awakeChannels.set, both, (manual, everyone) => {
    if (!isAwakeManual(manual) || typeof everyone !== "boolean") throw new Error("Invalid keep awake");
    return setAwake(manual, everyone);
  });
  handlers.handle(awakeChannels.update, mainOnly, (patch) => awake.update(patch));
  handlers.handle(awakeChannels.programs, mainOnly, () => awakeSystem.running());
  // Another program sharing keyboard and mouse on this computer fights DeskSwitch Input over the same events: looked
  // for when the page opens, when the mode changes and once a minute while Input is on. Only the names are read.
  const checkRivals = async () => input?.setRivals(rivalsRunning(await awakeSystem.running().catch(() => [])));
  const rivalTimer = setInterval(() => {
    if (input?.accepts()) void checkRivals();
  }, 60_000);
  handlers.handle(inputChannels.view, mainOnly, async () => {
    await checkRivals();
    return input!.view();
  });
  handlers.handle(inputChannels.set, mainOnly, async (patch) => {
    const view = await input!.update(patch);
    sync.localChanged();
    void checkRivals();
    return view;
  });
  // The History asks every paired computer for its own account of the sessions it had with this one, all at once.
  const peerDiaries = () =>
    Promise.all(
      sync.view().peers.map(async (peer): Promise<PeerDiary> => {
        const base = { id: peer.id, name: peer.name, version: peer.state?.version ?? null, diary: [] };
        const ask = diaryAsk(peer.online, peer.state);
        if (ask !== "ask") return { ...base, status: ask };
        const list = await sync.remoteDiary(peer.id);
        return list === null ? { ...base, status: "noAnswer" } : { ...base, status: "ok", diary: diaryEntries(list) };
      }),
    );
  handlers.handle(inputChannels.diaries, mainOnly, () => peerDiaries());
  // Sobre's diagnostic: what each part of the app knows now, without addresses, keys or folders.
  handlers.handle(aboutChannels.diagnostic, mainOnly, async () => {
    const [savedAliases, assignments, devices] = await Promise.all([aliases.list().catch(() => []), allAssignments().catch(() => []), usb.devices().catch(() => [])]);
    const same = (path: string, model: string, target: DisplayTarget) => path.toLowerCase() === target.id.toLowerCase() && model === target.name;
    const syncView = sync.view();
    const inputView = input!.view();
    const lockView = lock.view();
    const usbView = usb.view();
    const clipView = clipboard!.view();
    const peerName = (id: string) => syncView.peers.find((peer) => peer.id === id)?.name ?? id;
    const facts: DiagnosticFacts = {
      monitors: displays.known().map((item) => ({
        model: item.target.name,
        alias: savedAliases.find((saved) => same(saved.path, saved.name, item.target))?.alias || null,
        connector: item.target.connector,
        input: item.input,
        ports: item.ports,
        own: !!item.target.own,
        computers: assignments.filter((assigned) => same(assigned.path, assigned.model, item.target)).map(({ input, computer }) => ({ input, computer })),
        mappingIssue: item.mappingIssue,
        stale: !!item.stale,
        hdr: !!item.target.hdr,
      })),
      sync: {
        enabled: syncView.enabled,
        peers: syncView.peers.map((peer) => ({
          name: peer.name,
          online: peer.online,
          version: peer.state?.version ?? null,
          input: !!peer.state?.input?.accepts,
          clipboard: !!peer.state?.clipboard?.accepts,
        })),
      },
      input: {
        mode: inputView.settings.mode,
        follow: inputView.settings.follow,
        neighbors: Object.entries(inputView.settings.neighbors).map(([id, side]) => ({ name: peerName(id), side })),
        state: inputView.state.role === "idle" ? "idle" : `${inputView.state.role} ${inputView.state.name}`,
        problem: inputView.problem,
        rivals: inputView.rivals,
        portals: inputView.portals.map((portal) => `${portal.name} (${portal.model})`),
      },
      lock: { available: lockView.available, state: lockView.state, version: lockView.version, problem: lockView.problem, code: lockView.code },
      clipboard: { mode: clipView.settings.mode, problem: clipView.problem },
      usb: {
        following: usbView.settings.enabled ? (usbView.settings.device?.name ?? null) : null,
        present: usbView.present,
        deskhop: usbView.deskhop,
        devices: devices.map(({ name, key }) => ({ name, key })),
      },
    };
    return diagnosticLines(facts);
  });
  handlers.handle(lockChannels.view, mainOnly, () => lock.view());
  handlers.handle(lockChannels.install, mainOnly, () => lock.install());
  handlers.handle(lockChannels.remove, mainOnly, () => lock.remove());
  handlers.handle(clipboardChannels.view, mainOnly, () => clipboard!.view());
  handlers.handle(usbChannels.view, mainOnly, () => usb.view());
  handlers.handle(usbChannels.set, mainOnly, (patch) => usb.update(patch));
  handlers.handle(usbChannels.devices, mainOnly, () => usb.devices());
  handlers.handle(clipboardChannels.set, mainOnly, async (patch) => {
    const view = await clipboard!.update(patch);
    sync.localChanged();
    return view;
  });
  handlers.handle(comebackChannels.view, both, () => comeback.view());
  handlers.handle(comebackChannels.restore, both, () => comeback.restore());
  handlers.handle(comebackChannels.home, both, () => {
    input?.home();
    return comeback.bringHome();
  });
  handlers.handle(comebackChannels.dismiss, mainOnly, () => comeback.dismiss());
  handlers.handle(quickChannels.size, ["quick"], (height) => quick.resize(height));
  handlers.handle(quickChannels.hide, ["quick"], () => quick.hide());
  handlers.handle(quickChannels.switch, ["quick"], (id, name, input) => {
    if (profile && !fixture) throw new Error("Hardware writes disabled for test instances");
    if (!displays.listedName(id, name) || !validInput(input)) throw new Error("Invalid input switch");
    const display = displays.target(id)!;
    if (!displays.switchablePorts(display).includes(input)) throw new Error("Unlisted input");
    return switchHere(display, input);
  });
  handlers.handle(quickChannels.openMain, ["quick"], () => {
    quick.hide();
    showMain();
  });
  handlers.handle(preferenceChannels.get, mainOnly, () => preferenceView());
  handlers.handle(preferenceChannels.set, mainOnly, async (key, value) => {
    if (key === "comeback") {
      if (!isComebackMode(value)) throw new Error("Invalid preference");
      await preferences.setComeback(value);
      comeback.modeChanged();
      const view = preferenceView();
      pages.send("main", preferenceChannels.changed, view);
      return view;
    }
    if ((key !== "closeToTray" && key !== "minimizeToTray" && key !== "openAtLogin") || typeof value !== "boolean") throw new Error("Invalid preference");
    if (key === "openAtLogin") {
      if (!loginAvailable) throw new Error("Start with Windows applies to the installed app");
      app.setLoginItemSettings({ openAtLogin: value, args: loginArgs });
    }
    await preferences.set(key, value);
    const view = preferenceView();
    pages.send("main", preferenceChannels.changed, view);
    return view;
  });
  // A combination for one of the app's actions; one already used by another action or a profile is refused.
  handlers.handle(preferenceChannels.shortcut, mainOnly, async (action, accelerator) => {
    if (!appShortcutActions.includes(action as AppShortcutAction)) throw new Error("Invalid shortcut action");
    const wanted = accelerator === null ? null : normalizeShortcut(accelerator);
    if (accelerator !== null && !wanted) throw new Error("Invalid shortcut");
    const current = preferences.get().shortcuts;
    if (wanted && (profileList.some((item) => item.shortcut === wanted) || appShortcutActions.some((other) => other !== action && current[other] === wanted))) throw new Error("Shortcut taken");
    await preferences.setShortcuts({ ...current, [action as AppShortcutAction]: wanted });
    pages.send("all", profileChannels.changed, applyShortcuts());
    const view = preferenceView();
    pages.send("main", preferenceChannels.changed, view);
    return view;
  });
  handlers.handle(preferenceChannels.firstUse, mainOnly, async () => {
    if (preferences.get().firstUseShown) return;
    await preferences.set("firstUseShown", true);
    pages.send("main", preferenceChannels.changed, preferenceView());
  });
  handlers.handle(preferenceChannels.pause, mainOnly, (paused) => {
    if (typeof paused !== "boolean") throw new Error("Invalid pause");
    shortcuts.pause(paused);
    if (!paused) pages.send("main", preferenceChannels.changed, preferenceView());
  });

  const changed = () => displays.changed();
  if (!fixture) screen.on("display-added", changed).on("display-removed", changed).on("display-metrics-changed", changed);
  // Everything this function opened, released once: on Quit, on an update install, or when the window closes for good.
  const markQuitting = () => {
    quitting = true;
  };
  let shut = false;
  const shutdown = () => {
    if (shut) return;
    shut = true;
    quitting = true;
    screen.off("display-added", changed).off("display-removed", changed).off("display-metrics-changed", changed);
    autoUpdater.off("before-quit-for-update", markQuitting);
    app.off("before-quit", markQuitting);
    if (knownTimer) clearTimeout(knownTimer);
    clearInterval(scheduleTimer);
    clearInterval(rivalTimer);
    for (const retry of scheduleRetries.values()) if (retry.timer) clearTimeout(retry.timer);
    scheduleRetries.clear();
    handlers.dispose();
    shortcuts.close();
    service.close();
    updates.quitting?.();
    updates.close();
    sync.close();
    awake.close();
    comeback.close();
    input?.close();
    powerMonitor.off("lock-screen", screenLocked).off("unlock-screen", screenUnlocked);
    lock.close();
    powerMonitor.off("resume", usbWoke);
    usb.close();
    clipboard?.close();
    picture.close();
    quick.close();
    tray?.close();
  };
  app.on("before-quit", markQuitting);
  autoUpdater.on("before-quit-for-update", markQuitting);
  app.once("will-quit", shutdown);

  void awake.start().catch((error) => console.error("Keep awake:", error));
  comeback.start();
  void input.start().then(refreshInput, () => {});
  window.once("ready-to-show", () => {
    if (!(startHidden && tray)) window.show();
  });
  // Test hook: the quick panel opens once the main window is on screen (opening it earlier, the window would take the
  // focus and the panel would hide, as it does for the owner).
  if (quickTest) window.once("show", () => setTimeout(() => quick.show(), 300));
  await window.loadURL(url.href);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // The installer opens the updated app with --updated. When the owner already opened it, that late start must not take
  // the focus from whatever is being typed.
  app.on("second-instance", (_event, argv) => {
    if (!argv.includes("--updated")) showMain();
  });
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      console.error(error);
      app.exit(1);
    });
  app.on("window-all-closed", () => app.quit());
}
