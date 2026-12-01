import type { MonitorService } from "./monitorService";
import type { MonitorPortCache } from "./monitorPortCache";
import type { MonitorLocks } from "./monitorLocks";
import type { PictureService } from "./pictureService";
import type { MonitorAlias } from "../shared/monitorAlias";
import type { InputComputer } from "../shared/inputComputer";
import type { KnownDisplay } from "../shared/api";
import type { SyncComputer, SyncMonitor } from "../shared/sync";
import { fixtureProbe, fixtureSwitch, fixtureTopology } from "./fixture";
import { panelKey } from "../shared/edid";
import { destinationInput, validInput, type InputDestination, type SwitchStatus } from "../shared/inputSwitch";
import { isBuiltIn, portEvidence, verifiedSamsungPorts, type DisplayTarget, type InputReadMode, type PortEvidence, type Reading } from "../shared/monitor";

type History = PortEvidence & { verifiedSamsungInputs?: true; reading: Reading };
export interface DisplayDeps {
  service: MonitorService;
  portCache: MonitorPortCache;
  locks: MonitorLocks;
  picture: PictureService;
  fixture: boolean;
  cacheEnabled: boolean;
  /** What this computer knows about its monitors changed (paired computers and the quick panel follow it). */
  stateChanged(): void;
  /** Windows changed the displays: every listing and open handle is stale. */
  topologyChanged(): void;
}

// The monitors this computer sees and what it last read from each. Only targets of the latest listing may be read or
// written, and a reading that crosses a topology change is dropped. One switch at a time across the whole app.
export class Displays {
  private allowed = new Set<string>();
  private listedForSwitch = new Map<string, string>();
  private listedTargets = new Map<string, DisplayTarget>();
  private readonly inputHistory = new Map<string, History>();
  private readonly switched = new Map<string, number>();
  private generation = 0;
  private writing = false;

  constructor(private readonly deps: DisplayDeps) {}

  private key(display: DisplayTarget) {
    return JSON.stringify([display.id, display.name, display.connector]);
  }
  history(display: DisplayTarget) {
    return this.inputHistory.get(this.key(display));
  }
  /** When this computer last sent a switch to the monitor (0 if never). */
  switchedAt(id: string) {
    const display = this.target(id);
    return display ? (this.switched.get(this.key(display)) ?? 0) : 0;
  }
  /** A switch is under way: background reads wait. */
  busy() {
    return this.writing;
  }
  listedName(id: unknown, name: unknown): id is string {
    return typeof id === "string" && typeof name === "string" && this.allowed.has(id) && this.listedForSwitch.get(id) === name;
  }
  target(id: string) {
    return this.allowed.has(id) ? this.listedTargets.get(id) : undefined;
  }
  targets() {
    return [...this.listedTargets.values()];
  }
  byPhysical(physical: string) {
    const key = panelKey(physical);
    return this.targets().find((candidate) => candidate.physical === key);
  }
  /** A listed target for a saved association: path, model and connector must all still match. */
  listedComputerTarget(path: unknown, name: unknown, connector: unknown): DisplayTarget {
    const display = typeof path === "string" ? this.target(path) : undefined;
    if (!display || !display.name || display.name !== name || display.connector !== connector) throw new Error("Unlisted monitor identity");
    return display;
  }
  /** Inputs this computer can switch to on a target: the verified Samsung pair, or the confirmed list. */
  switchablePorts(display: DisplayTarget) {
    const history = this.history(display);
    return history?.verifiedSamsungInputs ? [...verifiedSamsungPorts] : history?.mappingIssue ? [] : (history?.lastPorts ?? []);
  }

  async list() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const request = this.generation;
      const discovered = this.deps.fixture ? fixtureTopology() : await this.deps.service.run({ action: "list" });
      const targets = this.deps.cacheEnabled ? await this.deps.portCache.attach(discovered) : discovered;
      if (request !== this.generation) continue;
      const known = targets.filter((target) => target.pathKnown);
      this.allowed = new Set(known.map((target) => target.id));
      this.listedForSwitch = new Map(known.map((target) => [target.id, target.name]));
      this.listedTargets = new Map(known.map((target) => [target.id, target]));
      this.deps.stateChanged();
      return targets;
    }
    throw new Error("Topology changed during enumeration");
  }

  async probe(id: string, mode: InputReadMode): Promise<Reading> {
    const display = this.target(id);
    if (!display) throw new Error("Unlisted target");
    const { fixture, cacheEnabled, locks, service, portCache } = this.deps;
    const request = this.generation,
      name = display.name;
    let reading: Reading;
    try {
      reading = fixture ? await fixtureProbe(id, cacheEnabled ? mode : "full") : await locks.run(id, () => service.run({ action: "probe", id, name, mode }));
    } catch (error) {
      reading = { input: null, advertised: null, issue: error instanceof Error && error.message === "timeout" ? "timeout" : "failed", at: Date.now() };
    }
    if (request !== this.generation || !this.allowed.has(id) || this.listedForSwitch.get(id) !== name) return { input: null, advertised: null, issue: "changed", at: Date.now() };
    const key = this.key(display);
    if (mode === "ports" && !cacheEnabled) return reading;
    if (reading.advertised?.length && cacheEnabled) {
      reading.portsAt = reading.at;
      await portCache.save(display, reading.advertised, reading.at).catch((error) => console.error("Monitor port cache:", error));
    }
    if (request !== this.generation || this.listedTargets.get(id)?.connector !== display.connector) return { input: null, advertised: null, issue: "changed", at: Date.now() };
    const previous = this.inputHistory.get(key);
    const current = mode === "ports" ? { ...(previous?.reading ?? { input: null, issue: null, at: reading.at }), advertised: reading.advertised, portsAt: reading.portsAt } : reading;
    this.inputHistory.set(key, {
      ...portEvidence(previous ?? (display.cachedPorts && { lastPorts: display.cachedPorts.advertised, portsAt: display.cachedPorts.at, mappingIssue: null }), current),
      verifiedSamsungInputs: current.verifiedSamsungInputs,
      reading: current,
    });
    this.deps.stateChanged();
    return reading;
  }

  /** One switch path for a key click here, a profile, and a request from a paired computer. */
  async switchTarget(id: string, name: string, input: InputDestination): Promise<SwitchStatus> {
    if (!this.allowed.has(id) || this.listedForSwitch.get(id) !== name) return "missingTarget";
    const key = JSON.stringify([id, name, this.listedTargets.get(id)?.connector]);
    const history = this.inputHistory.get(key);
    if (typeof input !== "number") {
      if (!history?.verifiedSamsungInputs) return "unsupportedInput";
    } else if (history?.mappingIssue || history?.verifiedSamsungInputs) return history.mappingIssue ?? "inputUnverified";
    if (this.writing) return "writeFailed";
    this.writing = true;
    this.switched.set(key, Date.now());
    const { fixture, locks, service } = this.deps;
    try {
      const status = await (fixture ? fixtureSwitch(id, name, input) : locks.run(id, () => service.run({ action: "switch", id, name, input })));
      if (status === "inputConflict" && history && this.inputHistory.get(key) === history) this.inputHistory.set(key, { ...history, mappingIssue: status });
      // A confirmed switch is a fresh reading of the new input: paired computers learn it without another read.
      const now = this.inputHistory.get(key);
      if ((status === "switchConfirmed" || status === "alreadyActive") && now)
        this.inputHistory.set(key, { ...now, reading: { ...now.reading, input: destinationInput(input), issue: null, at: Date.now() } });
      if (fixture && !fixtureTopology().some((display) => display.id === id)) this.changed();
      return status;
    } catch {
      return "deliveryUnknown";
    } finally {
      this.writing = false;
      this.deps.stateChanged();
    }
  }

  changed() {
    this.generation++;
    this.deps.picture.reset();
    this.allowed.clear();
    this.deps.topologyChanged();
  }

  /** Listed monitors with their last confirmed input, for the quick panel and Keep awake. Reading writes nothing. */
  known(): KnownDisplay[] {
    return this.targets().map((target) => {
      const history = this.history(target);
      const reading = history?.reading;
      return {
        target,
        input: reading && !reading.issue && validInput(reading.input) ? reading.input : null,
        mappingIssue: !!history?.mappingIssue,
        ...(history?.verifiedSamsungInputs ? { verifiedSamsungInputs: true as const } : {}),
        ports: this.switchablePorts(target),
        ...(this.allowed.has(target.id) ? {} : { stale: true as const }),
      };
    });
  }

  /** What paired computers see of this one: monitors by physical key, their confirmed input and the computer names. */
  syncState(aliases: MonitorAlias[], computers: InputComputer[]): { monitors: SyncMonitor[]; computers: SyncComputer[] } {
    // A notebook's own screen has nothing to switch: paired computers do not list it.
    const displays = this.targets().filter((display) => display.physical && !isBuiltIn(display));
    const monitors = displays.map((display) => {
      const history = this.history(display);
      const reading = history?.reading;
      const alias = aliases.find((item) => item.path === display.id && item.name === display.name)?.alias;
      return {
        physical: display.physical!,
        model: display.name || "Monitor",
        ...(alias ? { alias } : {}),
        input: reading && !reading.issue && validInput(reading.input) ? reading.input : null,
        inputs: history?.verifiedSamsungInputs ? [...verifiedSamsungPorts] : history?.mappingIssue ? [] : (history?.lastPorts ?? display.cachedPorts?.advertised ?? []),
        ...(history?.verifiedSamsungInputs ? { verified: true as const } : {}),
        ...(this.switched.has(this.key(display)) ? { switchedAt: this.switched.get(this.key(display))! } : {}),
      };
    });
    const named = computers.flatMap((item) => {
      const display = displays.find((candidate) => candidate.id.toLowerCase() === item.path.toLowerCase() && candidate.name === item.model && candidate.connector === item.connector);
      return display ? [{ physical: display.physical!, input: item.input, computer: item.computer }] : [];
    });
    return { monitors, computers: named };
  }
}
