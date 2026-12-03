import { useEffect, useState } from "react";
import type { Messages } from "../shared/locale";
import { diaryLines, diaryText, troubled, type DiaryWords, type InputDiaryEntry } from "../shared/inputDiary";
import { State } from "./status";

export function diaryWords(text: Messages): DiaryWords {
  return {
    sent: text.inputDiarySent,
    received: text.inputDiaryReceived,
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
    frontUnknown: text.inputDiaryFrontUnknown,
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
    },
  };
}

// Keyboard and mouse history: the last sessions on this computer, closed until asked for. Each one says how it ended
// first, marked when something went wrong, then what was counted. Copy gives the same lines as text, to send along.
export function InputDiary({ diary, computer, text }: { diary: InputDiaryEntry[]; computer: string; text: Messages }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [version, setVersion] = useState("");
  useEffect(() => {
    let live = true;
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
  const copy = () => {
    const heading = text.inputDiaryHeading.replace("{version}", version).replace("{name}", computer || "DeskSwitch");
    navigator.clipboard.writeText(diaryText(diary, words, locale, heading)).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <div className="input-diary">
      <div className="input-diary-head">
        <h3 className="label">{text.inputDiary}</h3>
        <span className="input-diary-keys">
          {open && diary.length > 0 && (
            <button className="btn small" type="button" onClick={copy}>
              {copied ? text.inputDiaryCopied : text.inputDiaryCopy}
            </button>
          )}
          <button className="btn small" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? text.inputDiaryHide : text.inputDiaryShow}
          </button>
        </span>
      </div>
      {open && (
        <>
          <p className="fine">{text.inputDiaryNote}</p>
          {diary.length ? (
            <ol className="input-diary-list">
              {diary.map((entry) => {
                const [head, ...rest] = diaryLines(entry, words, locale);
                return (
                  <li key={`${entry.role}-${entry.started}`}>
                    <State kind={troubled(entry) ? "unknown" : "confirmed"}>{head}</State>
                    {rest.map((line) => (
                      <span key={line} className="fine">
                        {line}
                      </span>
                    ))}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="fine">{text.inputDiaryEmpty}</p>
          )}
        </>
      )}
    </div>
  );
}
