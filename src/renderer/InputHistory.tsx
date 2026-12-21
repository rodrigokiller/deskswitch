import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import { pairSessions, sessionParts, sessionText, type DiaryWords, type InputDiaryEntry, type PeerDiary } from "../shared/inputDiary";
import type { SyncPeer } from "../shared/sync";
import { icons } from "./icons";
import { Plate, PlateTop } from "./Plate";
import { Glyph, State } from "./status";

/** Sessions shown at first, and added by each press of Show more. */
const page = 10;

export function diaryWords(text: Messages): DiaryWords {
  return {
    way: text.inputDiaryWay,
    here: text.inputDiaryHere,
    moves: text.inputDiaryMoves,
    clicks: text.inputDiaryClicks,
    keys: text.inputDiaryKeys,
    wheels: text.inputDiaryWheels,
    lastEvent: text.inputDiaryLastEvent,
    lastHeard: text.inputDiaryLastHeard,
    neverHeard: text.inputDiaryNeverHeard,
    unfollowed: text.inputDiaryUnfollowed,
    refused: text.inputDiaryRefused,
    front: text.inputDiaryFront,
    displaced: text.inputDiaryDisplaced,
    confined: text.inputDiaryConfined,
    mover: text.inputDiaryMover,
    unnamed: text.inputDiaryUnnamed,
    admin: text.inputDiaryAdmin,
    adminMaybe: text.inputDiaryAdminMaybe,
    ends: {
      edge: text.inputEndEdge,
      returned: text.inputEndReturned,
      ended: text.inputEndEnded,
      home: text.inputEndHome,
      secure: text.inputEndSecure,
      noAnswer: text.inputEndNoAnswer,
      refused: text.inputEndRefused,
      silent: text.inputEndSilent,
      gone: text.inputEndGone,
      screens: text.inputEndScreens,
      away: text.inputEndAway,
      off: text.inputEndOff,
      closed: text.inputEndClosed,
      replaced: text.inputEndReplaced,
      taken: text.inputEndTaken,
    },
  };
}

/** Why a paired computer's account is missing, in a sentence; null when it answered. */
function peerNote(peer: PeerDiary, text: Messages) {
  if (peer.status === "ok") return null;
  const template = peer.status === "offline" ? text.inputDiaryOffline : peer.status === "old" ? text.inputDiaryOld : text.inputDiaryNoAnswer;
  return template.replace("{name}", peer.name).replace("{version}", peer.version ?? text.syncVersionOld);
}

/** The history as text, both sides of each session: what Copy here and Sobre's diagnostic paste. */
export function historyText(diary: readonly InputDiaryEntry[], peers: readonly PeerDiary[], computer: string, version: string, text: Messages) {
  const heading = text.inputDiaryHeading.replace("{version}", version).replace("{name}", computer || text.inputDiaryHere);
  const notes = peers.flatMap((peer) => peerNote(peer, text) ?? []);
  const sessions = pairSessions(
    diary,
    peers.filter((peer) => peer.status === "ok"),
  );
  return sessions.length ? sessionText(sessions, computer, diaryWords(text), document.documentElement.lang, heading, notes) : [heading, ...notes, text.inputDiaryEmpty].join("\n");
}

/** The key on the Keyboard and mouse page: the history opens over the window, never on the page itself. */
export function InputHistoryKey({ diary, computer, peers, text }: { diary: InputDiaryEntry[]; computer: string; peers: SyncPeer[]; text: Messages }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn small" type="button" onClick={() => setOpen(true)}>
        {text.inputDiaryShow}
      </button>
      {open && <InputHistory diary={diary} computer={computer} peers={peers} text={text} onClose={() => setOpen(false)} />}
    </>
  );
}

// Keyboard and mouse history: each session once, with this computer's account and the other's, asked when it opens. Ten
// at a time; Copy takes all of them. A session where something got in the way is marked.
function InputHistory({ diary, computer, peers, text, onClose }: { diary: InputDiaryEntry[]; computer: string; peers: SyncPeer[]; text: Messages; onClose: () => void }) {
  const [answers, setAnswers] = useState<PeerDiary[] | null>(null);
  const [version, setVersion] = useState("");
  const [shown, setShown] = useState(page);
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    window.api.inputDiaries().then(
      (value) => live && setAnswers(value),
      () => live && setAnswers([]),
    );
    window.api.getVersion().then(
      (value) => live && setVersion(value),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const locale = document.documentElement.lang;
  const words = diaryWords(text);
  const sessions = pairSessions(diary, answers?.filter((peer) => peer.status === "ok") ?? []);
  const notes = answers ? answers.flatMap((peer) => peerNote(peer, text) ?? []) : peers.map((peer) => text.inputDiaryAsking.replace("{name}", peer.name));
  const copy = () => {
    navigator.clipboard.writeText(historyText(diary, answers ?? [], computer, version, text)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <Plate labelledBy="history-name" wide onClose={onClose}>
      <PlateTop id="history-name" line={text.inputDiary} close={text.aboutClose} onClose={onClose} />
      <p className="about-what">{text.inputDiaryNote}</p>
      {notes.length > 0 && (
        <div className="history-notes" role="status">
          {notes.map((note) => (
            <State key={note} kind={answers ? "unknown" : "running"}>
              {note}
            </State>
          ))}
        </div>
      )}
      {sessions.length ? (
        <ol className="history-list">
          {sessions.slice(0, shown).map((session, index) => {
            const parts = sessionParts(session, computer, words, locale);
            return (
              <li key={`${session.started}-${session.here?.sid ?? session.there?.entry.sid ?? index}`}>
                <State kind={parts.troubled ? "unknown" : "confirmed"}>{parts.head}</State>
                <dl>
                  {parts.sides.map((side) => (
                    <div key={side.name}>
                      <dt>{side.name}</dt>
                      <dd>
                        <span>
                          {side.end} · {side.counts}
                        </span>
                        {side.windows && <span className="history-windows">{side.windows}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="fine">{text.inputDiaryEmpty}</p>
      )}
      <footer className="history-foot">
        {sessions.length > shown ? (
          <button className="btn" type="button" onClick={() => setShown(shown + page)}>
            {text.inputDiaryMore.replace("{shown}", String(shown)).replace("{total}", String(sessions.length))}
          </button>
        ) : (
          <span />
        )}
        <button className="btn quiet" type="button" disabled={!sessions.length} data-state={copied === null ? undefined : copied ? "confirmed" : "error"} onClick={copy}>
          {copied === null ? icons.copy : <Glyph kind={copied ? "confirmed" : "error"} />}
          <span>{copied === null ? text.inputDiaryCopy : copied ? text.inputDiaryCopied : text.inputDiaryCopyFailed}</span>
        </button>
      </footer>
    </Plate>
  );
}
