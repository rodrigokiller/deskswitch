// Updates of the installed app: the states the About section shows, and how the updater's events move between them.
// The feed is GitHub Releases (package.json build.publish); a version reaches it only through scripts/release.mjs.

/** What went wrong, sorted into what a person can act on. */
export type UpdateError = "offline" | "feed" | "corrupt" | "disk" | "other";

export type UpdateStatus =
  /** Development build or test instance: there is no updater. */
  | { state: "off" }
  /** Installed, before the first check. */
  | { state: "idle" }
  | { state: "checking" }
  | { state: "latest"; at: number }
  /** A newer version is downloading on its own. */
  | { state: "downloading"; version: string; percent: number }
  /** Downloaded and being unpacked beside the installed app. */
  | { state: "preparing"; version: string; percent: number }
  /** Downloaded: it installs when the app quits, or now with a restart. `fast` when it was prepared beside the app and
   * a restart only swaps the folders. */
  | { state: "ready"; version: string; fast?: true }
  /** Restart and update was pressed: the app is closing for the installer, which opens it again. */
  | { state: "installing"; version: string }
  | { state: "error"; error: UpdateError; at: number };

export type UpdateEvent =
  | { type: "checking" }
  | { type: "available"; version: string }
  | { type: "none"; at: number }
  | { type: "progress"; percent: number }
  | { type: "preparing"; percent: number }
  | { type: "downloaded"; version: string; fast?: boolean }
  | { type: "error"; message: string; at: number };

const percent = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0);

/** The status after an event. A downloaded version stays ready whatever a later check says, and a check never hides a download in progress. */
export function nextUpdate(previous: UpdateStatus, event: UpdateEvent): UpdateStatus {
  if (previous.state === "off" || previous.state === "installing") return previous;
  if (previous.state === "ready" && event.type !== "downloaded") return previous;
  const downloading = previous.state === "downloading" || previous.state === "preparing" ? previous : null;
  switch (event.type) {
    case "checking":
      return downloading ?? { state: "checking" };
    case "available":
      return downloading?.version === event.version ? downloading : { state: "downloading", version: event.version, percent: 0 };
    case "none":
      return downloading ?? { state: "latest", at: event.at };
    case "progress":
      return { state: "downloading", version: downloading?.version ?? "", percent: percent(event.percent) };
    case "preparing":
      return { state: "preparing", version: downloading?.version ?? "", percent: percent(event.percent) };
    case "downloaded":
      return { state: "ready", version: event.version, ...(event.fast ? { fast: true as const } : {}) };
    case "error":
      return { state: "error", error: updateError(event.message), at: event.at };
  }
}

/** The updater's message (electron-updater's, Node's or Chromium's) sorted into an UpdateError. */
export function updateError(message: string): UpdateError {
  const text = message ?? "";
  if (/checksum mismatch|sha512|ERR_CHECKSUM|ERR_CONTENT_LENGTH_MISMATCH/i.test(text)) return "corrupt";
  if (/\b(ENOSPC|EPERM|EACCES|EBUSY|EROFS)\b|not enough space|disk full/i.test(text)) return "disk";
  if (
    /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NAME_RESOLUTION_FAILED|CONNECTION_\w+|NETWORK_\w+|TIMED_OUT|ADDRESS_UNREACHABLE|PROXY_\w+)|\b(ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH)\b|socket hang up/i.test(
      text,
    )
  )
    return "offline";
  if (/ERR_UPDATER_\w+|latest\.yml|HttpError|status ?code:? ?[45]\d\d|\b(404|403|500|502|503)\b/i.test(text)) return "feed";
  return "other";
}
