import { randomUUID } from "node:crypto";
import { createSocket, type Socket as Udp } from "node:dgram";
import { connect, createServer, type Server, type Socket } from "node:net";
import { networkInterfaces } from "node:os";
import { Channel, type Message, type PeerHello } from "./channel";
import type { PairedPeer, SyncSettings, SyncStore } from "./store";
import { validInput, type SwitchStatus } from "../../shared/inputSwitch";
import { peerState, type PeerState, type SyncComputer, type SyncMonitor, type SyncPairing, type SyncView } from "../../shared/sync";
import { isAwakeManual, type AwakeManual, type AwakeSummary } from "../../shared/awake";

// DeskSwitch Sync on the local network. Off until the owner turns it on; then this computer announces itself by UDP
// (id, name and port only), listens for paired computers on TCP, and keeps one sealed session per paired computer
// that is on. The computer with the smaller id opens each session, so two computers never race to connect.
// Pairing needs the same six digits confirmed on both screens. Everything it opens is released by close() or when
// Sync is turned off, and both tolerate repeated calls.

export interface SyncHooks {
  localState(): Promise<{
    monitors: SyncMonitor[];
    computers: SyncComputer[];
    awake?: AwakeSummary;
    input?: { accepts: boolean };
    clipboard?: { accepts: boolean };
    profiles?: true;
    version?: string;
  }>;
  runSwitch(physical: string, input: number): Promise<SwitchStatus>;
  /** A paired computer set Keep awake on this one; true when it took. */
  runAwake?(manual: AwakeManual): Promise<boolean>;
  publish(view: SyncView): void;
  /** DeskSwitch Input: a keyboard and mouse message from a paired computer. */
  input?(peerId: string, message: Message): void;
  /** DeskSwitch Clipboard: a copy, or part of one, from a paired computer. */
  clipboard?(peerId: string, message: Message): void;
  /** This computer's profiles as a paired computer may copy them: monitors by physical key, never by path. */
  profiles?(): Promise<unknown[]>;
  /** The Keyboard and mouse sessions this computer had with that paired computer, for it to show beside its own. */
  diary?(peerId: string): unknown[];
  /** A paired computer's session closed. */
  peerGone?(peerId: string): void;
}
export interface SyncNetwork {
  /** 0.0.0.0 on the local network; 127.0.0.1 keeps a test instance off the network (and off the Windows firewall). */
  host: string;
  port: number;
  discoveryPort: number;
  /** Fixed host:port list to announce to instead of broadcasting (tests). */
  targets: string[] | null;
}

const announceMs = 4_000;
const forgetMs = 15_000;
const pairingMs = 120_000;
const switchMs = 60_000;
const profilesMs = 6_000;
const diaryMs = 4_000;
const statuses = new Set<SwitchStatus>([
  "alreadyActive",
  "switchConfirmed",
  "sentUnconfirmed",
  "reportedOtherInput",
  "inputConflict",
  "inputUnverified",
  "deliveryUnknown",
  "unsupportedInput",
  "noPorts",
  "portsUnavailable",
  "missingTarget",
  "writeFailed",
]);

type Pairing = SyncPairing & { channel: Channel | null; staticKey: string | null; local: boolean; remote: boolean; timer: ReturnType<typeof setTimeout> | null };

export class SyncService {
  private settings: SyncSettings | null = null;
  private server: Server | null = null;
  private udp: Udp | null = null;
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private readonly devices = new Map<string, { name: string; address: string; port: number; seen: number }>();
  private readonly sessions = new Map<string, Channel>();
  private readonly connecting = new Set<string>();
  private readonly states = new Map<string, PeerState>();
  private readonly requests = new Map<string, { resolve: (status: SwitchStatus) => void; timer: ReturnType<typeof setTimeout> }>();
  private readonly awakeRequests = new Map<string, { resolve: (done: boolean) => void; timer: ReturnType<typeof setTimeout> }>();
  private readonly profileRequests = new Map<string, { resolve: (list: unknown) => void; timer: ReturnType<typeof setTimeout> }>();
  private readonly diaryRequests = new Map<string, { resolve: (list: unknown) => void; timer: ReturnType<typeof setTimeout> }>();
  private pairing: Pairing | null = null;
  private problem = false;
  private closed = false;
  private stateTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly store: SyncStore,
    private readonly network: SyncNetwork,
    private readonly hooks: SyncHooks,
    private readonly name?: string,
  ) {}

  async start() {
    this.settings = await this.store.load(this.name);
    if (this.closed) return;
    if (this.settings.enabled) this.openNetwork();
    this.publish();
  }

  view(): SyncView {
    const settings = this.settings;
    if (!settings) return { enabled: false, me: { id: "", name: "" }, devices: [], peers: [], pairing: null };
    return {
      enabled: settings.enabled,
      me: { id: settings.id, name: settings.name },
      devices: [...this.devices].map(([id, device]) => ({ id, name: device.name, address: device.address, paired: settings.peers.some((peer) => peer.id === id) })),
      peers: settings.peers.map((peer) => ({ id: peer.id, name: peer.name, online: this.sessions.has(peer.id), state: this.sessions.has(peer.id) ? (this.states.get(peer.id) ?? null) : null })),
      pairing: this.pairing && { id: this.pairing.id, name: this.pairing.name, role: this.pairing.role, stage: this.pairing.stage, code: this.pairing.code },
      ...(this.problem ? { problem: "network" as const } : {}),
    };
  }

  /** This computer's name for paired computers and the input associations. Open sessions start again, so each paired
   * computer hears the new name in the greeting. */
  async rename(name: string) {
    const settings = this.settings;
    const next = name.trim();
    if (!settings || this.closed || !next || next.length > 64) throw new Error("Invalid computer name");
    if (settings.name === next) return this.view();
    await this.store.save({ ...settings, name: next });
    settings.name = next;
    if (settings.enabled) {
      this.closeNetwork();
      this.openNetwork();
    }
    this.publish();
    return this.view();
  }

  async setEnabled(enabled: boolean) {
    const settings = this.settings;
    if (!settings || this.closed || settings.enabled === enabled) return this.view();
    await this.store.save({ ...settings, enabled });
    settings.enabled = enabled;
    if (enabled) this.openNetwork();
    else this.closeNetwork();
    this.publish();
    return this.view();
  }

  startPairing(deviceId: string) {
    const device = this.devices.get(deviceId);
    if (!this.settings?.enabled || !device || (this.pairing && this.pairing.stage !== "done" && this.pairing.stage !== "failed")) return this.view();
    const pairing: Pairing = { id: deviceId, name: device.name, role: "initiator", stage: "connecting", code: null, channel: null, staticKey: null, local: false, remote: false, timer: null };
    this.setPairing(pairing);
    const channel = new Channel(connect(device.port, device.address), {
      role: "initiator",
      identity: this.identity(),
      mode: "pair",
      accept: (peer) => peer.id === deviceId,
    });
    pairing.channel = channel;
    channel.once("open", (peer: PeerHello, _mode: unknown, code: string) => this.pairingOpened(channel, peer, code));
    channel.once("close", () => this.pairing === pairing && pairing.stage !== "done" && this.failPairing());
    this.publish();
    return this.view();
  }

  answerPairing(accept: boolean) {
    const pairing = this.pairing;
    if (!pairing?.channel || pairing.stage !== "confirm") return this.view();
    pairing.channel.send({ t: "pair", accept });
    if (!accept) this.failPairing();
    else {
      pairing.local = true;
      pairing.stage = "waiting";
      this.finishPairing();
    }
    this.publish();
    return this.view();
  }

  async unpair(peerId: string) {
    const settings = this.settings;
    if (!settings) return this.view();
    this.sessions.get(peerId)?.send({ t: "unpair" });
    await this.forget(peerId);
    return this.view();
  }

  remoteSwitch(peerId: string, physical: string, input: number): Promise<SwitchStatus> {
    const channel = this.sessions.get(peerId);
    if (!channel || !validInput(input) || typeof physical !== "string") return Promise.resolve("missingTarget");
    const req = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.requests.delete(req);
        resolve("deliveryUnknown");
      }, switchMs);
      this.requests.set(req, { resolve, timer });
      if (!channel.send({ t: "switch", req, physical, input })) {
        clearTimeout(timer);
        this.requests.delete(req);
        resolve("deliveryUnknown");
      }
    });
  }

  /** Input and Clipboard: a message on the open session with a paired computer; false when there is none. */
  sendTo(peerId: string, message: Message) {
    return this.sessions.get(peerId)?.send(message) ?? false;
  }
  /** Bytes still queued on the session with that computer. */
  backlog(peerId: string) {
    return this.sessions.get(peerId)?.backlog() ?? 0;
  }

  /** Asks a paired computer to set its Keep awake; false when it did not answer or refused. */
  remoteAwake(peerId: string, manual: AwakeManual): Promise<boolean> {
    const channel = this.sessions.get(peerId);
    if (!channel || !isAwakeManual(manual)) return Promise.resolve(false);
    const req = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.awakeRequests.delete(req);
        resolve(false);
      }, 10_000);
      this.awakeRequests.set(req, { resolve, timer });
      if (!channel.send({ t: "awake", req, manual })) {
        clearTimeout(timer);
        this.awakeRequests.delete(req);
        resolve(false);
      }
    });
  }

  /** Asks a paired computer for its profiles; null when it did not answer. What comes back is not checked here. */
  remoteProfiles(peerId: string): Promise<unknown> {
    const channel = this.sessions.get(peerId);
    if (!channel) return Promise.resolve(null);
    const req = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.profileRequests.delete(req);
        resolve(null);
      }, profilesMs);
      this.profileRequests.set(req, { resolve, timer });
      if (!channel.send({ t: "profiles-ask", req })) {
        clearTimeout(timer);
        this.profileRequests.delete(req);
        resolve(null);
      }
    });
  }

  /** Asks a paired computer for the Keyboard and mouse sessions it had with this one; null when it did not answer (a
   * version before 0.40.0 never does). What comes back is not checked here. */
  remoteDiary(peerId: string): Promise<unknown> {
    const channel = this.sessions.get(peerId);
    if (!channel) return Promise.resolve(null);
    const req = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.diaryRequests.delete(req);
        resolve(null);
      }, diaryMs);
      this.diaryRequests.set(req, { resolve, timer });
      if (!channel.send({ t: "diary-ask", req })) {
        clearTimeout(timer);
        this.diaryRequests.delete(req);
        resolve(null);
      }
    });
  }

  /** Something this computer knows about its monitors changed: tell the paired computers, at most a few times a second. */
  localChanged() {
    if (this.closed || !this.sessions.size || this.stateTimer) return;
    this.stateTimer = setTimeout(() => {
      this.stateTimer = null;
      for (const channel of this.sessions.values()) void this.sendState(channel);
    }, 400);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.stateTimer) clearTimeout(this.stateTimer);
    this.stateTimer = null;
    this.closeNetwork();
    if (this.pairing?.timer) clearTimeout(this.pairing.timer);
    this.pairing = null;
  }

  private identity() {
    const { id, name, keys } = this.settings!;
    return { id, name, keys };
  }

  private publish() {
    if (!this.closed) this.hooks.publish(this.view());
  }

  private openNetwork() {
    if (this.server || this.closed) return;
    this.problem = false;
    const server = createServer((socket) => this.incoming(socket));
    server.on("error", () => {
      this.problem = true;
      this.closeNetwork();
      this.publish();
    });
    server.listen(this.network.port, this.network.host);
    this.server = server;
    const udp = createSocket({ type: "udp4", reuseAddr: true });
    udp.on("message", (message, info) => this.discovered(message, info.address));
    udp.on("error", () => {
      this.problem = true;
      this.publish();
    });
    udp.bind(this.network.discoveryPort, this.network.host === "127.0.0.1" ? "127.0.0.1" : undefined, () => {
      if (!this.network.targets) udp.setBroadcast(true);
      this.announce();
    });
    this.udp = udp;
    this.timers.push(
      setInterval(() => this.announce(), announceMs),
      setInterval(() => this.maintain(), 2_000),
    );
  }

  private closeNetwork() {
    for (const timer of this.timers) clearInterval(timer);
    this.timers.length = 0;
    this.udp?.close();
    this.udp = null;
    this.server?.close();
    this.server = null;
    for (const channel of this.sessions.values()) channel.close("off");
    this.sessions.clear();
    this.connecting.clear();
    this.states.clear();
    this.devices.clear();
    if (this.pairing) this.failPairing(false);
    for (const [req, request] of this.requests) {
      clearTimeout(request.timer);
      request.resolve("deliveryUnknown");
      this.requests.delete(req);
    }
    for (const [req, request] of this.awakeRequests) {
      clearTimeout(request.timer);
      request.resolve(false);
      this.awakeRequests.delete(req);
    }
    for (const [req, request] of this.profileRequests) {
      clearTimeout(request.timer);
      request.resolve(null);
      this.profileRequests.delete(req);
    }
    for (const [req, request] of this.diaryRequests) {
      clearTimeout(request.timer);
      request.resolve(null);
      this.diaryRequests.delete(req);
    }
  }

  private destinations(): [string, number][] {
    if (this.network.targets)
      return this.network.targets.flatMap((target) => {
        const [host, port] = target.split(":");
        return host && Number(port) ? [[host, Number(port)] as [string, number]] : [];
      });
    // Each interface's broadcast address, plus the limited broadcast for networks that route it.
    const addresses = new Set(["255.255.255.255"]);
    for (const entries of Object.values(networkInterfaces()))
      for (const entry of entries ?? []) {
        if (entry.family !== "IPv4" || entry.internal) continue;
        const ip = entry.address.split(".").map(Number),
          mask = entry.netmask.split(".").map(Number);
        addresses.add(ip.map((part, index) => (part & mask[index]!) | (~mask[index]! & 255)).join("."));
      }
    return [...addresses].map((address) => [address, this.network.discoveryPort]);
  }

  private announce() {
    if (!this.udp || !this.settings) return;
    const packet = Buffer.from(JSON.stringify({ app: "deskswitch-sync", v: 1, id: this.settings.id, name: this.settings.name, port: this.network.port }));
    for (const [address, port] of this.destinations()) this.udp.send(packet, port, address, () => {});
  }

  private discovered(message: Buffer, address: string) {
    let packet: Record<string, unknown>;
    try {
      packet = JSON.parse(message.toString("utf8"));
    } catch {
      return;
    }
    const { app, v, id, name, port } = packet;
    if (app !== "deskswitch-sync" || v !== 1 || typeof id !== "string" || id.length > 64 || id === this.settings?.id) return;
    if (typeof name !== "string" || !name || name.length > 64 || !Number.isInteger(port) || (port as number) < 1 || (port as number) > 65535) return;
    const known = this.devices.get(id);
    this.devices.set(id, { name, address, port: port as number, seen: Date.now() });
    if (!known || known.name !== name || known.address !== address) {
      this.publish();
      this.maintain();
    }
  }

  private maintain() {
    const settings = this.settings;
    if (!settings?.enabled || this.closed) return;
    let changed = false;
    for (const [id, device] of this.devices)
      if (Date.now() - device.seen > forgetMs) {
        this.devices.delete(id);
        changed = true;
      }
    for (const peer of settings.peers) {
      const device = this.devices.get(peer.id);
      if (!device || this.sessions.has(peer.id) || this.connecting.has(peer.id) || settings.id > peer.id) continue;
      this.openSession(peer, device);
    }
    if (changed) this.publish();
  }

  private openSession(peer: PairedPeer, device: { address: string; port: number }) {
    this.connecting.add(peer.id);
    const channel = new Channel(connect(device.port, device.address), {
      role: "initiator",
      identity: this.identity(),
      mode: "session",
      accept: (hello) => hello.id === peer.id && hello.staticKey === peer.staticKey,
    });
    channel.once("open", (hello: PeerHello) => this.attach(hello, channel));
    channel.once("close", () => this.connecting.delete(peer.id));
  }

  private incoming(socket: Socket) {
    if (!this.settings?.enabled) return socket.destroy();
    const channel = new Channel(socket, {
      role: "responder",
      identity: this.identity(),
      accept: (hello, mode) => (mode === "session" ? this.settings!.peers.some((peer) => peer.id === hello.id && peer.staticKey === hello.staticKey) : !this.pairingBusy()),
    });
    channel.once("open", (hello: PeerHello, mode: string, code: string) => (mode === "session" ? this.attach(hello, channel) : this.pairingOpened(channel, hello, code)));
  }

  private attach(hello: PeerHello, channel: Channel) {
    this.connecting.delete(hello.id);
    const existing = this.sessions.get(hello.id);
    if (existing && existing !== channel) existing.close("replaced");
    this.sessions.set(hello.id, channel);
    channel.on("message", (message: Message) => this.onMessage(hello.id, channel, message));
    channel.once("close", () => {
      if (this.sessions.get(hello.id) !== channel) return;
      this.sessions.delete(hello.id);
      this.states.delete(hello.id);
      this.hooks.peerGone?.(hello.id);
      this.publish();
    });
    const peer = this.settings!.peers.find((item) => item.id === hello.id);
    if (peer && peer.name !== hello.name) {
      peer.name = hello.name;
      void this.store.save(this.settings!).catch(() => {});
    }
    void this.sendState(channel);
    this.publish();
  }

  private async sendState(channel: Channel) {
    try {
      const state = await this.hooks.localState();
      channel.send({ t: "state", ...state, at: Date.now() });
    } catch {}
  }

  private onMessage(peerId: string, channel: Channel, message: Message) {
    if (message.t === "state") {
      const state = peerState(message);
      if (!state) return;
      this.states.set(peerId, state);
      this.publish();
    } else if (message.t === "switch") {
      const { req, physical, input } = message;
      if (typeof req !== "string" || req.length > 64 || typeof physical !== "string" || physical.length > 96 || !validInput(input)) return;
      this.hooks.runSwitch(physical, input).then(
        (status) => channel.send({ t: "switched", req, status }),
        () => channel.send({ t: "switched", req, status: "deliveryUnknown" }),
      );
    } else if (message.t === "switched") {
      const request = typeof message.req === "string" ? this.requests.get(message.req) : undefined;
      if (!request) return;
      clearTimeout(request.timer);
      this.requests.delete(message.req as string);
      request.resolve(statuses.has(message.status as SwitchStatus) ? (message.status as SwitchStatus) : "deliveryUnknown");
    } else if (message.t === "awake") {
      const { req, manual } = message;
      if (typeof req !== "string" || req.length > 64) return;
      if (!isAwakeManual(manual) || !this.hooks.runAwake) return void channel.send({ t: "awoke", req, done: false });
      this.hooks.runAwake(manual).then(
        (done) => channel.send({ t: "awoke", req, done }),
        () => channel.send({ t: "awoke", req, done: false }),
      );
    } else if (message.t === "awoke") {
      const request = typeof message.req === "string" ? this.awakeRequests.get(message.req) : undefined;
      if (!request) return;
      clearTimeout(request.timer);
      this.awakeRequests.delete(message.req as string);
      request.resolve(message.done === true);
    } else if (message.t === "profiles-ask") {
      const { req } = message;
      if (typeof req !== "string" || req.length > 64) return;
      // Without a list the other side counts it as no answer.
      Promise.resolve()
        .then(() => this.hooks.profiles?.() ?? Promise.reject(new Error("No profiles")))
        .then(
          (profiles) => channel.send({ t: "profiles-list", req, profiles }),
          () => channel.send({ t: "profiles-list", req }),
        );
    } else if (message.t === "profiles-list") {
      const request = typeof message.req === "string" ? this.profileRequests.get(message.req) : undefined;
      if (!request) return;
      clearTimeout(request.timer);
      this.profileRequests.delete(message.req as string);
      request.resolve(Array.isArray(message.profiles) ? message.profiles : null);
    } else if (message.t === "diary-ask") {
      const { req } = message;
      if (typeof req !== "string" || req.length > 64) return;
      // Only the sessions the asking computer took part in, never the ones with other computers.
      channel.send({ t: "diary-list", req, diary: this.hooks.diary?.(peerId) ?? [] });
    } else if (message.t === "diary-list") {
      const request = typeof message.req === "string" ? this.diaryRequests.get(message.req) : undefined;
      if (!request) return;
      clearTimeout(request.timer);
      this.diaryRequests.delete(message.req as string);
      request.resolve(Array.isArray(message.diary) ? message.diary : null);
    } else if (message.t === "unpair") void this.forget(peerId);
    else if (message.t.startsWith("input-")) this.hooks.input?.(peerId, message);
    else if (message.t.startsWith("clip-")) this.hooks.clipboard?.(peerId, message);
  }

  private async forget(peerId: string) {
    const settings = this.settings!;
    settings.peers = settings.peers.filter((peer) => peer.id !== peerId);
    await this.store.save(settings).catch(() => {});
    // finish() lets a pending "unpair" reach the other computer before the connection goes.
    this.sessions.get(peerId)?.finish("unpaired");
    this.sessions.delete(peerId);
    this.states.delete(peerId);
    this.publish();
  }

  private pairingBusy() {
    return !!this.pairing && this.pairing.stage !== "done" && this.pairing.stage !== "failed";
  }

  private setPairing(pairing: Pairing) {
    if (this.pairing?.timer) clearTimeout(this.pairing.timer);
    pairing.timer = setTimeout(() => this.pairing === pairing && this.failPairing(), pairingMs);
    this.pairing = pairing;
  }

  private pairingOpened(channel: Channel, peer: PeerHello, code: string) {
    let pairing = this.pairing;
    if (!pairing || pairing.channel !== channel) {
      // A computer asked to pair with this one.
      if (this.pairingBusy()) return channel.close("busy");
      pairing = { id: peer.id, name: peer.name, role: "responder", stage: "confirm", code, channel, staticKey: peer.staticKey, local: false, remote: false, timer: null };
      this.setPairing(pairing);
      const current = pairing;
      channel.once("close", () => this.pairing === current && current.stage !== "done" && this.failPairing());
    } else Object.assign(pairing, { stage: "confirm", code, staticKey: peer.staticKey, name: peer.name });
    const current = pairing;
    channel.on("message", (message: Message) => {
      if (message.t !== "pair" || this.pairing !== current) return;
      if (message.accept !== true) return this.failPairing();
      current.remote = true;
      this.finishPairing();
      this.publish();
    });
    this.publish();
  }

  private finishPairing() {
    const pairing = this.pairing;
    if (!pairing?.local || !pairing.remote || !pairing.staticKey || !this.settings) return;
    const settings = this.settings;
    settings.peers = [...settings.peers.filter((peer) => peer.id !== pairing.id), { id: pairing.id, name: pairing.name, staticKey: pairing.staticKey, pairedAt: Date.now() }];
    pairing.stage = "done";
    void this.store.save(settings).catch(() => {});
    // The last decision reaches the other side before the pairing connection goes; the session follows.
    pairing.channel?.finish("paired");
    this.endPairingSoon(pairing);
    this.maintain();
  }

  private failPairing(publish = true) {
    const pairing = this.pairing;
    if (!pairing) return;
    pairing.stage = "failed";
    pairing.channel?.close("cancelled");
    this.endPairingSoon(pairing);
    if (publish) this.publish();
  }

  // The result stays on screen for a moment, then the pairing card goes away.
  private endPairingSoon(pairing: Pairing) {
    if (pairing.timer) clearTimeout(pairing.timer);
    pairing.timer = setTimeout(() => {
      if (this.pairing !== pairing) return;
      this.pairing = null;
      this.publish();
    }, 4_000);
  }
}
