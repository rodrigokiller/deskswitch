import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  HeldInput,
  acceleratorKeys,
  backSide,
  clampToDesktop,
  defaultInput,
  entryPoint,
  exits,
  homeScreens,
  inputMessage,
  inputSettings,
  matchesAccelerator,
  namedReturn,
  remoteMove,
  returnPoint,
  type Crossing,
  type Exit,
  type InputMessage,
  type InputSettings,
  type InputState,
  type InputView,
  type KeyStroke,
  type MouseButton,
  type Point,
  type Portal,
  type ScreenRect,
  type Side,
} from "../shared/input";
import { diaryEntries, diaryLength, emptyTally, withEntry, type DiaryProgram, type InputDiaryEntry, type InputEnd, type InputTally } from "../shared/inputDiary";
import type { CaptureEvent, Zones } from "./inputWorker";

/** The hooks of the computer in use (the input process in the app, a script in tests). */
export interface CaptureSystem {
  start(listener: (event: CaptureEvent) => void): void;
  zones(zones: Zones): void;
  forward(park: Point): void;
  stop(place: Point | null): void;
  arm(on: boolean): void;
  /** Forget what was held down: Windows went to a screen where the hooks never see it come up. */
  forget(): void;
  close(): void;
}
/** Plays events on the computer receiving them (SendInput in the app, a record in tests). */
export interface InjectSystem {
  screens(): ScreenRect[];
  /** Where the cursor is, or null while Windows shows one of its protected screens and keeps every program out. */
  cursor(): Point | null;
  /** Each one says false when Windows refused the event. */
  move(point: Point): boolean | void;
  button(button: MouseButton, down: boolean): boolean | void;
  wheel(delta: number, horizontal: boolean): boolean | void;
  key(key: KeyStroke, down: boolean): boolean | void;
}
export interface InputPeer {
  id: string;
  name: string;
  online: boolean;
  /** It takes keyboard and mouse from paired computers. */
  accepts: boolean;
}
export interface InputHooks {
  peers(): InputPeer[];
  send(peerId: string, message: InputMessage): boolean;
  /** This computer's screens and the ones among them that show a paired computer. `mine`: the ids of the ones whose
   * confirmed input carries this computer's own name. */
  screens(): { screens: ScreenRect[]; portals: Portal[]; mine?: string[] };
  /** The paired computer every screen shows now, when none shows this one. */
  follow(): string | null;
  homeAccelerator(): string | null;
  bringHome(): void;
  /** A paired computer gave keyboard and mouse back from one of Windows' protected screens: the owner is told why. */
  shutOut(name: string): void;
  /** This computer's own desktop is in front: false while Windows shows its lock screen, Ctrl+Alt+Del or an
   * administrator prompt, where the hooks of this app see nothing. Taken as true when not given. */
  present?(): boolean;
  /** The program in front now, and whether it runs as administrator (null: could not tell), for the diary. */
  front?(): DiaryProgram | null;
  publish(view: InputView): void;
}
const answerMs = 2_000;
/** A move the cursor did not follow: farther than this from where it was sent, in pixels. */
const followSlack = 2;
/** A computer on a protected screen is left alone this long before the cursor tries it again, and the owner hears
 * about it once in a while, not at every push against the edge. During a session the computer in use gives a sign of
 * life every beatMs and the other answers it; once one was heard, deadMs without any ends the session on the side that
 * misses it, long before the connection itself is given up. A session this computer is receiving gives way to its own
 * mouse crossing to another computer once nothing arrived for yieldMs: the hand is on this computer now. */
const defaultPace = { retryMs: 2_000, noticeMs: 60_000, beatMs: 1_000, deadMs: 3_500, yieldMs: 1_000 };

// DeskSwitch Input on this computer: settings in input.json, at most one session at a time, sending or receiving.
// Sending, every event goes to the other computer and nothing reaches this one; the session ends when the other gives
// the cursor back through its edge, when it refuses or does not answer, when a screen shows this computer again
// (following), on the way home combination or when the connection drops. Receiving, everything held down is released
// whenever the session ends. Windows keeps every program of the user away from its protected screens (the password
// prompt of a locked computer, Ctrl+Alt+Del, an administrator prompt): a computer on one of them refuses the cursor
// or gives it back at once, saying so, instead of holding the other's keyboard and mouse for nothing. The computer
// in use ends its own session when it goes to one of those screens itself, or the keys it could no longer see
// released would stay down on the other. A computer that falls silent in the middle of a session is given up in a
// few seconds on both sides (signs of life), when it is one that sends them: an earlier version never does, and is
// never judged by them.
// close() ends both and stops the hooks; it tolerates repeated calls.
export class InputService {
  private settings: InputSettings = defaultInput;
  private state: InputState = { role: "idle" };
  private session: {
    sid: string;
    crossing: Crossing | null;
    events: number;
    answer: ReturnType<typeof setTimeout> | null;
    pulse: ReturnType<typeof setInterval>;
    /** When the other computer last answered a sign of life; null until it answers one. */
    heard: number | null;
    started: number;
    tally: InputTally;
    /** When the hooks last handed an event over. */
    lastEvent: number | null;
    /** Moves that found this computer's cursor moved by another program, whether one confined it, and the program in
     * front when it began. */
    displaced: number;
    confined: boolean;
    mover: DiaryProgram | null;
  } | null = null;
  private receiving: {
    sid: string;
    back: Side | null;
    screens: ScreenRect[];
    entered: ScreenRect | null;
    /** The ways back the computer in use told, around the monitors this one sees too. */
    exits: Exit[];
    /** Screens here that show the computer in use, by its word and by this computer's own reading. */
    theirs: ScreenRect[];
    at: Point;
    held: HeldInput;
    events: number;
    watch: ReturnType<typeof setInterval>;
    /** When the computer in use was last heard, once it showed that it sends signs of life; null until then. */
    heard: number | null;
    started: number;
    tally: InputTally;
    lastEvent: number | null;
    /** Moves the cursor did not follow, and events Windows refused: what tells that Windows kept the app out. */
    unfollowed: number;
    refused: number;
    front: DiaryProgram | null;
  } | null = null;
  /** The last sessions, newest first, kept in input-diary.json. */
  private diary: InputDiaryEntry[] = [];
  private diaryRead: Promise<void> = Promise.resolve();
  private diarySaving: Promise<unknown> = Promise.resolve();
  private capturing = false;
  private problem: InputView["problem"] = null;
  private last: InputView["last"] = null;
  private rivals: string[] = [];
  private portals: Portal[] = [];
  /** The computer that last answered from a protected screen: when it may be tried again, when the owner was told. */
  private shut: { peer: string; until: number; told: number } | null = null;
  private readonly keysDown = new Set<number>();
  private saving: Promise<unknown> = Promise.resolve();
  private closed = false;
  private readonly file: string;
  private readonly diaryFile: string;
  private readonly pace: typeof defaultPace;

  constructor(
    folder: string,
    private readonly capture: CaptureSystem,
    private readonly inject: InjectSystem,
    private readonly hooks: InputHooks,
    pace: Partial<typeof defaultPace> = {},
  ) {
    this.file = join(folder, "input.json");
    this.diaryFile = join(folder, "input-diary.json");
    this.pace = { ...defaultPace, ...pace };
  }

  async start() {
    // The diary is read before it is ever written: sessions that end meanwhile go on top of what was saved.
    this.diaryRead = readFile(this.diaryFile, "utf8").then(
      (raw) => {
        try {
          this.diary = [...this.diary, ...diaryEntries(JSON.parse(raw))].slice(0, diaryLength);
        } catch {}
      },
      () => {},
    );
    try {
      this.settings = inputSettings(JSON.parse(await readFile(this.file, "utf8"))) ?? defaultInput;
    } catch {}
    await this.diaryRead;
    if (!this.closed) this.apply();
  }

  view(): InputView {
    const peers = this.hooks.peers();
    const name = (id: string) => peers.find((peer) => peer.id === id)?.name ?? "";
    return {
      settings: this.settings,
      state: this.state,
      portals: this.portals.map((portal) => ({ screen: portal.screen.id, model: portal.screen.name ?? "", peer: portal.peer, name: name(portal.peer) })),
      problem: this.problem,
      last: this.last,
      rivals: this.rivals,
      diary: this.diary,
    };
  }
  /** Other programs sharing keyboard and mouse were looked for: the page learns it when the answer changed. */
  setRivals(names: string[]) {
    if (JSON.stringify(names) === JSON.stringify(this.rivals)) return;
    this.rivals = names;
    this.publish();
  }
  sending() {
    return this.state.role === "sending";
  }
  /** The sessions this computer had with one paired computer, for that computer to show beside its own. */
  diaryFor(peerId: string) {
    return this.diary.filter((entry) => entry.peer === peerId);
  }
  /** This computer takes keyboard and mouse: paired computers learn it with the rest of its state. */
  accepts() {
    return this.settings.mode !== "off";
  }

  async update(patch: unknown) {
    const next = inputSettings({ ...this.settings, ...(patch && typeof patch === "object" ? patch : {}) });
    if (!next) throw new Error("Invalid input settings");
    await this.persist(next);
    if (next.mode === "off") this.endReceiving("off", true);
    this.apply();
    return this.view();
  }

  /** Something the routes depend on changed: screens, their computers, paired computers coming and going. */
  refresh() {
    if (this.closed) return;
    const peers = this.hooks.peers();
    const live = (id: string) => peers.some((peer) => peer.id === id && peer.online && peer.accepts);
    if (this.state.role === "sending" && !live(this.state.peer)) this.endSending("gone");
    if (this.state.role === "receiving" && !peers.some((peer) => peer.id === (this.state as { peer: string }).peer && peer.online)) this.endReceiving("gone");
    const { screens, portals } = this.hooks.screens();
    this.portals = portals.filter((portal) => live(portal.peer));
    if (this.capturing) {
      const neighbors = Object.entries(this.settings.neighbors)
        .filter(([id]) => live(id))
        .map(([peer, side]) => ({ peer, side }));
      this.capture.zones({ screens, portals: this.portals, neighbors });
      const follow = this.settings.follow ? this.hooks.follow() : null;
      if (this.state.role === "sending" && this.state.how === "follow" && !follow) this.endSending("screens");
      this.capture.arm(this.state.role === "idle" && !!follow && live(follow));
    }
    this.publish();
  }

  /** A message from a paired computer's session. */
  message(peerId: string, raw: unknown) {
    const message = inputMessage(raw);
    if (!message || this.closed) return;
    if (message.t === "input-enter") return this.enter(peerId, message.sid, message.entry, message.exits ?? [], message.mine ?? []);
    if (message.t === "input-beat") return this.beat(peerId, message.sid);
    if (message.t === "input-entered" || message.t === "input-leave") {
      if (this.state.role !== "sending" || this.state.peer !== peerId || this.session?.sid !== message.sid) return;
      if (message.t === "input-entered") {
        if (this.session.answer) clearTimeout(this.session.answer);
        this.session.answer = null;
        if (!message.ok) return message.secure ? this.shutOut() : this.endSending("refused");
        return;
      }
      if (message.secure) return this.shutOut();
      const { crossing } = this.session;
      const { screens, portals } = this.hooks.screens();
      // The other computer named the place (an edge of a monitor both see, or a monitor that shows this one): the cursor
      // comes back there. Otherwise by the way it went.
      const place = namedReturn(screens, portals, message) ?? (crossing ? returnPoint(screens, this.portals, crossing, message.ratio, message.screen) : null);
      return this.endSending("returned", place, false);
    }
    const receiving = this.receiving;
    if (!receiving || this.state.role !== "receiving" || this.state.peer !== peerId || receiving.sid !== message.sid) return;
    receiving.events++;
    receiving.lastEvent = Date.now();
    if (receiving.heard !== null) receiving.heard = Date.now();
    if (message.t === "input-release") return this.endReceiving("ended");
    // Windows went to a protected screen (a click on the lock screen brings the password prompt, a program asks for
    // administrator rights): it no longer says where the cursor is and drops whatever is played. The other computer
    // takes its keyboard and mouse back and learns why.
    const real = this.inject.cursor();
    if (!real) {
      this.hooks.send(peerId, { t: "input-leave", sid: message.sid, ratio: 0.5, secure: true });
      return this.endReceiving("secure");
    }
    if (message.t === "input-move") {
      receiving.tally.moves++;
      // The session keeps its own account of where the cursor is: reading it back from Windows after each move loses
      // the steps Windows rounds away, and slow moves stall. A hand on this computer's own mouse moves it for real,
      // and the session goes on from there.
      const from = Math.abs(real.x - receiving.at.x) > 2 || Math.abs(real.y - receiving.at.y) > 2 ? real : receiving.at;
      const moved = remoteMove(receiving.screens, from, message.dx, message.dy, receiving.back, receiving.entered, receiving);
      if ("to" in moved) {
        receiving.at = moved.to;
        return this.played(this.inject.move(moved.to), moved.to);
      }
      // Never while dragging: handing the cursor back would let go of the button in the middle of the drag. The
      // cursor stays at the edge until the button is released.
      if (receiving.held.buttonCount) {
        // Nor onto a monitor that shows the other computer, where nobody would see what is being dragged.
        const stay = receiving.screens.filter((screen) => !receiving.theirs.some((item) => item.id === screen.id));
        receiving.at = clampToDesktop(stay.length ? stay : receiving.screens, { x: from.x + message.dx, y: from.y + message.dy });
        return this.played(this.inject.move(receiving.at), receiving.at);
      }
      this.hooks.send(peerId, { t: "input-leave", sid: message.sid, ...moved.leave });
      return this.endReceiving("edge");
    }
    if (message.t === "input-button") {
      if (message.down) {
        receiving.tally.clicks++;
        receiving.front = this.hooks.front?.() ?? receiving.front;
      }
      receiving.held.button(message.button, message.down);
      return this.played(this.inject.button(message.button, message.down));
    }
    if (message.t === "input-wheel") {
      receiving.tally.wheels++;
      return this.played(this.inject.wheel(message.delta, message.horizontal));
    }
    if (message.t === "input-key") {
      if (message.down) receiving.tally.keys++;
      receiving.held.key(message.key, message.down);
      return this.played(this.inject.key(message.key, message.down));
    }
  }

  /** What Windows did with an event played here, for the diary: refused it, or (a move) left the cursor elsewhere. */
  private played(done: boolean | void, to?: Point) {
    const receiving = this.receiving;
    if (!receiving) return;
    if (done === false) return void receiving.refused++;
    if (!to) return;
    const now = this.inject.cursor();
    if (now && (Math.abs(now.x - to.x) > followSlack || Math.abs(now.y - to.y) > followSlack)) receiving.unfollowed++;
  }

  /** The way home asked on this computer itself (its shortcut, the tray, the page): whatever session there is ends on
   * both sides. Sending, the cursor comes back; receiving, the other computer is told to take its keyboard and mouse
   * back, as when the cursor leaves by the edge. */
  home() {
    if (this.closed) return;
    if (this.state.role === "sending") return this.endSending("home");
    const receiving = this.receiving;
    if (this.state.role !== "receiving" || !receiving) return;
    this.hooks.send(this.state.peer, { t: "input-leave", sid: receiving.sid, ratio: 0.5 });
    this.endReceiving("home");
  }

  /** This computer locked: its hooks see nothing behind the lock screen, so a session it was sending ends now and the
   * other computer lets go of whatever was held. The keys that locked it come up behind that screen too: remembered
   * as held, the next press of one of them on another computer would pass for a repeat and be lost. */
  away() {
    if (this.closed) return;
    if (this.capturing) this.capture.forget();
    if (this.state.role === "sending") this.endSending("away");
  }

  /** A paired computer's session closed. */
  peerGone(peerId: string) {
    if (this.state.role === "sending" && this.state.peer === peerId) this.endSending("gone");
    if (this.state.role === "receiving" && this.state.peer === peerId) this.endReceiving("gone");
    this.refresh();
  }

  /** Ends both sessions and stops the hooks; the promise settles once the diary is written. */
  close(): Promise<unknown> {
    if (this.closed) return this.diarySaving;
    if (this.state.role === "sending") this.endSending("closed");
    this.endReceiving("closed", true);
    this.closed = true;
    this.capture.close();
    this.capturing = false;
    return this.diarySaving;
  }

  private apply() {
    const capture = this.settings.mode === "both";
    if (capture && !this.capturing) {
      this.capturing = true;
      this.problem = null;
      this.capture.start((event) => this.captured(event));
    } else if (!capture && this.capturing) {
      if (this.state.role === "sending") this.endSending("off");
      this.capture.close();
      this.capturing = false;
    }
    this.refresh();
  }

  private captured(event: CaptureEvent) {
    if (this.closed) return;
    if (event.k === "failed") {
      this.problem = "capture";
      this.capturing = false;
      return this.publish();
    }
    if (event.k === "ready") return this.refresh();
    if (event.k === "cross") return this.beginSending(event.crossing.peer, event.crossing.entry.kind === "screen" ? "screen" : "side", event.crossing);
    if (event.k === "touch") {
      const target = this.settings.follow ? this.hooks.follow() : null;
      if (!target) return this.capture.stop(null);
      return this.beginSending(target, "follow", null);
    }
    if (this.state.role !== "sending" || !this.session) return;
    // Another program moved or confined this computer's waiting cursor: only noted, for the diary.
    if (event.k === "displaced") {
      this.session.displaced += event.count;
      if (event.confined) this.session.confined = true;
      this.session.mover ??= this.hooks.front?.() ?? null;
      return;
    }
    const { peer } = this.state;
    const { sid, tally } = this.session;
    this.session.events++;
    this.session.lastEvent = Date.now();
    if (event.k === "delta") {
      tally.moves++;
      return void this.hooks.send(peer, { t: "input-move", sid, dx: event.dx, dy: event.dy });
    }
    if (event.k === "button") {
      if (event.down) tally.clicks++;
      return void this.hooks.send(peer, { t: "input-button", sid, button: event.button, down: event.down });
    }
    if (event.k === "wheel") {
      tally.wheels++;
      return void this.hooks.send(peer, { t: "input-wheel", sid, delta: event.delta, horizontal: event.horizontal });
    }
    // The way home, among the keys being sent: everything back to this computer, the screens too.
    if (event.down && matchesAccelerator(acceleratorKeys(this.hooks.homeAccelerator()), event.key.vk, this.keysDown)) {
      this.endSending("home");
      return this.hooks.bringHome();
    }
    if (event.down) tally.keys++;
    if (event.down) this.keysDown.add(event.key.vk);
    else this.keysDown.delete(event.key.vk);
    this.hooks.send(peer, { t: "input-key", sid, key: event.key, down: event.down });
  }

  private beginSending(peerId: string, how: "screen" | "side" | "follow", crossing: Crossing | null) {
    const peer = this.hooks.peers().find((item) => item.id === peerId && item.online && item.accepts);
    const shut = this.shut?.peer === peerId && Date.now() < this.shut.until;
    // This computer's own mouse crossed while a paired computer holds a session here. A session where something still
    // arrives is somebody at work, and stays. One gone quiet is a mouse left behind on the other computer: it would keep
    // this one from sending for as long as nobody touched it. That session ends on both sides and this one starts.
    const receiving = this.receiving;
    if (peer && !shut && receiving && this.state.role === "receiving" && Date.now() - (receiving.lastEvent ?? receiving.started) >= this.pace.yieldMs) {
      this.hooks.send(this.state.peer, { t: "input-leave", sid: receiving.sid, ratio: 0.5 });
      this.endReceiving("taken", true);
    }
    if (this.state.role !== "idle" || !peer || shut) return this.capture.stop(crossing?.park ?? null);
    const sid = randomUUID().slice(0, 18);
    this.keysDown.clear();
    this.session = {
      sid,
      crossing,
      events: 0,
      // A computer that never answers gets nothing more: the cursor comes back.
      answer: setTimeout(() => this.endSending("noAnswer"), answerMs),
      pulse: setInterval(() => this.pulse(), this.pace.beatMs),
      heard: null,
      started: Date.now(),
      tally: emptyTally(),
      lastEvent: null,
      displaced: 0,
      confined: false,
      mover: null,
    };
    this.state = { role: "sending", peer: peer.id, name: peer.name, how, since: Date.now() };
    // What this computer knows of the desk around the monitors both see goes with the entry: the edges with a screen of
    // its own beyond them, and the monitors that show it now.
    const { screens, portals, mine = [] } = this.hooks.screens();
    const ways = exits(screens, portals, peer.id);
    const shown = screens.flatMap((screen) => (screen.physical && mine.includes(screen.id) ? [screen.physical] : []));
    const entry = crossing?.entry ?? { kind: "follow" as const };
    if (!this.hooks.send(peer.id, { t: "input-enter", sid, entry, ...(ways.length ? { exits: ways } : {}), ...(shown.length ? { mine: shown } : {}) })) return this.endSending("gone");
    this.publish();
  }

  /** Once a beat while sending: this computer must still be in front and the other still there. */
  private pulse() {
    if (this.state.role !== "sending" || !this.session) return;
    if (!(this.hooks.present?.() ?? true)) return this.endSending("away");
    if (this.session.heard !== null && Date.now() - this.session.heard > this.pace.deadMs) return this.endSending("silent");
    this.hooks.send(this.state.peer, { t: "input-beat", sid: this.session.sid });
  }

  /** A sign of life in a session. Receiving, it is answered; sending, the answer is noted. */
  private beat(peerId: string, sid: string) {
    if (this.state.role === "sending" && this.state.peer === peerId && this.session?.sid === sid) return void (this.session.heard = Date.now());
    const receiving = this.receiving;
    if (!receiving || this.state.role !== "receiving" || this.state.peer !== peerId || receiving.sid !== sid) return;
    receiving.heard = Date.now();
    this.hooks.send(peerId, { t: "input-beat", sid });
  }

  /** Receiving from a computer that sends signs of life and stopped: everything held is let go, and it is told to
   * take its keyboard and mouse back in case it is still there. */
  private watch() {
    const receiving = this.receiving;
    if (!receiving || this.state.role !== "receiving" || receiving.heard === null || Date.now() - receiving.heard <= this.pace.deadMs) return;
    this.hooks.send(this.state.peer, { t: "input-leave", sid: receiving.sid, ratio: 0.5 });
    this.endReceiving("silent");
  }

  /** The other computer is on one of Windows' protected screens and takes nothing: the cursor comes back where it
   * waited, the owner is told why (not at every push), and that computer is left alone for a moment. */
  private shutOut() {
    if (this.state.role !== "sending") return;
    const { peer, name } = this.state;
    const now = Date.now();
    const told = this.shut?.peer === peer && now - this.shut.told < this.pace.noticeMs ? this.shut.told : now;
    this.shut = { peer, until: now + this.pace.retryMs, told };
    this.endSending("secure", null, false);
    if (told === now) this.hooks.shutOut(name);
  }

  /** Back to this computer: the cursor at `place`, or where it waited. The other side is told unless it ended it. */
  private endSending(end: InputEnd, place: Point | null = null, tell = true) {
    if (this.state.role !== "sending" || !this.session) return;
    const { peer, name } = this.state;
    const session = this.session;
    if (session.answer) clearTimeout(session.answer);
    clearInterval(session.pulse);
    if (tell) this.hooks.send(peer, { t: "input-release", sid: session.sid });
    this.capture.stop(place ?? session.crossing?.park ?? null);
    const ended = Date.now();
    this.last = { name, role: "sent", events: session.events, ended, ...(end === "secure" ? { secure: true as const } : {}) };
    this.note({
      role: "sent",
      name,
      started: session.started,
      ended,
      end,
      ...session.tally,
      lastEvent: session.lastEvent,
      lastHeard: session.heard,
      sid: session.sid,
      peer,
      ...(session.displaced ? { displaced: session.displaced } : {}),
      ...(session.confined ? { confined: true as const } : {}),
      ...(session.mover ? { mover: session.mover } : {}),
    });
    this.session = null;
    this.keysDown.clear();
    this.state = { role: "idle" };
    this.refresh();
  }

  private enter(peerId: string, sid: string, entry: Parameters<typeof entryPoint>[1], ways: Exit[], mine: string[]) {
    const peer = this.hooks.peers().find((item) => item.id === peerId);
    if (!peer || this.settings.mode === "off" || this.state.role === "sending") return void this.hooks.send(peerId, { t: "input-entered", sid, ok: false });
    this.endReceiving("replaced");
    // On a protected screen nothing would arrive: the cursor stays on the other computer, which learns why.
    if (!this.inject.cursor()) return void this.hooks.send(peerId, { t: "input-entered", sid, ok: false, secure: true });
    const screens = this.inject.screens();
    const { portals } = this.hooks.screens();
    // A cursor that comes in by a side lands on a screen that shows no other computer.
    const at = entryPoint(screens, entry, homeScreens(screens, portals));
    // The monitor both computers see, when the cursor came in on it: leaving it by the same edge goes straight back.
    const entered = entry.kind === "screen" ? (screens.find((screen) => screen.physical === entry.physical) ?? null) : null;
    // A monitor shows the computer in use when both say so: it names the monitor, and this computer's own reading puts
    // that computer on it. Never the one the cursor came in on: the computer in use just said it shows this one.
    const theirs = screens.filter(
      (screen) => screen.id !== entered?.id && !!screen.physical && mine.includes(screen.physical) && portals.some((portal) => portal.peer === peerId && portal.screen.id === screen.id),
    );
    this.receiving = {
      sid,
      back: backSide(entry),
      screens,
      entered,
      exits: ways.filter((exit) => screens.some((screen) => screen.physical === exit.physical)),
      theirs,
      at,
      held: new HeldInput(),
      events: 0,
      watch: setInterval(() => this.watch(), this.pace.beatMs),
      heard: null,
      started: Date.now(),
      tally: emptyTally(),
      lastEvent: null,
      unfollowed: 0,
      refused: 0,
      front: null,
    };
    this.state = { role: "receiving", peer: peer.id, name: peer.name, since: Date.now() };
    this.inject.move(at);
    this.hooks.send(peerId, { t: "input-entered", sid, ok: true });
    this.publish();
  }

  /** Releases whatever the other computer left held down. */
  private endReceiving(end: InputEnd, quiet = false) {
    const receiving = this.receiving;
    if (!receiving) return;
    clearInterval(receiving.watch);
    const { keys, buttons } = receiving.held.drain();
    for (const key of keys) this.inject.key(key, false);
    for (const button of buttons) this.inject.button(button, false);
    if (this.state.role === "receiving") {
      const ended = Date.now();
      const { name, peer } = this.state;
      this.last = { name, role: "received", events: receiving.events, ended, ...(end === "secure" ? { secure: true as const } : {}) };
      this.note({
        role: "received",
        name,
        started: receiving.started,
        ended,
        end,
        ...receiving.tally,
        lastEvent: receiving.lastEvent,
        lastHeard: receiving.heard,
        sid: receiving.sid,
        peer,
        unfollowed: receiving.unfollowed,
        refused: receiving.refused,
        ...(receiving.front ? { front: receiving.front } : {}),
      });
    }
    this.receiving = null;
    this.state = { role: "idle" };
    if (!quiet) this.publish();
  }

  /** A session ended: it goes on top of the diary, which is saved after it was read. */
  private note(entry: InputDiaryEntry) {
    this.diary = withEntry(this.diary, entry);
    const job = this.diarySaving.then(async () => {
      await this.diaryRead;
      const temporary = `${this.diaryFile}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(this.diary), "utf8");
        await rename(temporary, this.diaryFile);
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.diarySaving = job.catch(() => {});
  }

  private publish() {
    if (!this.closed) this.hooks.publish(this.view());
  }

  private persist(next: InputSettings) {
    this.settings = next;
    const job = this.saving.then(async () => {
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(next), "utf8");
        await rename(temporary, this.file);
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.saving = job.catch(() => {});
    return job;
  }
}
