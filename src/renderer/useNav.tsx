import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Messages } from "../shared/locale";
import { canGoBack, canGoForward, navPlace, openPlace, replacePlace, startNav, walkNav, type NavHistory } from "../shared/navHistory";
import type { SettingsPage } from "../shared/settingsSearch";
import { icons } from "./icons";

export const tabs = ["monitors", "profiles", "diagnostics", "settings"] as const;
export type Tab = (typeof tabs)[number];
/** Two shortcuts that want the same combination: the list narrowed to them. */
export interface ShortcutPair {
  accelerator: string;
  ids: [string, string];
}
/** The shortcuts list as it stood: the search, and the field being recorded with the combination it was refused. */
export interface ShortcutsView {
  query: string;
  pair?: ShortcutPair;
  edit?: { id: string; attempt?: string };
}
/** A place the window showed. The tab, the settings page and the pair say which place it is; the rest is what it
 * remembers of itself, so that coming back finds it as it was left. */
export interface Place {
  tab: Tab;
  page: SettingsPage;
  shortcuts: ShortcutsView;
  scroll: number[];
}
const samePlace = (a: Place, b: Place) => a.tab === b.tab && (a.tab !== "settings" || (a.page === b.page && JSON.stringify(a.shortcuts.pair ?? null) === JSON.stringify(b.shortcuts.pair ?? null)));
const panes = () => [...document.querySelectorAll("main, main .scroll, .settings-page")];

// Back and forward through the window's places, as a browser does it (src/shared/navHistory.ts): the arrows in the
// title bar, Alt+Left and Alt+Right, and the side buttons of the mouse. Opening a place starts it at the top; walking
// back to one restores its scroll, its search and the field that was being edited.
export function useNav() {
  const [history, setHistory] = useState<NavHistory<Place>>(() => startNav<Place>({ tab: "monitors", page: "general", shortcuts: { query: "" }, scroll: [] }));
  const [move, setMove] = useState({ count: 0, restore: false });
  const ref = useRef(history);
  ref.current = history;
  const commit = (next: NavHistory<Place>) => {
    ref.current = next;
    setHistory(next);
  };
  const leaving = () => replacePlace(ref.current, { ...navPlace(ref.current), scroll: panes().map((pane) => pane.scrollTop) });
  const walk = (step: -1 | 1) => {
    const next = walkNav(leaving(), step);
    if (next.at === ref.current.at) return;
    commit(next);
    setMove((last) => ({ count: last.count + 1, restore: true }));
  };
  const walkRef = useRef(walk);
  walkRef.current = walk;
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.shiftKey || event.metaKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      // The shortcut recorder takes every combination, and a dialog over the window keeps the place under it.
      if ((event.target as Element | null)?.closest?.("[data-recording]") || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      walkRef.current(event.key === "ArrowLeft" ? -1 : 1);
    };
    const button = (event: MouseEvent) => {
      if ((event.button !== 3 && event.button !== 4) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      walkRef.current(event.button === 3 ? -1 : 1);
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("mouseup", button);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("mouseup", button);
    };
  }, []);
  const place = navPlace(history);
  // A place opened starts at the top; one walked back to gets its scroll again, once its content is laid out.
  useLayoutEffect(() => {
    const wanted = move.restore ? place.scroll : [];
    let frames = 0,
      frame = 0;
    const apply = () => {
      const list = panes();
      list.forEach((pane, index) => pane.scrollTo(0, wanted[index] ?? 0));
      const short = list.some((pane, index) => (wanted[index] ?? 0) > pane.scrollTop + 1);
      if (short && ++frames < 12) frame = requestAnimationFrame(apply);
    };
    apply();
    return () => cancelAnimationFrame(frame);
  }, [move.count]);
  return {
    place,
    canBack: canGoBack(history),
    canForward: canGoForward(history),
    /** Opens a tab, a settings page or the two shortcuts of a taken combination, after the place shown. */
    open(to: { tab?: Tab; page?: SettingsPage; pair?: ShortcutPair; query?: string }) {
      const from = navPlace(ref.current);
      const next: Place = { tab: to.tab ?? from.tab, page: to.page ?? from.page, shortcuts: { query: to.query ?? "", ...(to.pair ? { pair: to.pair } : {}) }, scroll: [] };
      const before = ref.current;
      const after = openPlace(leaving(), next, samePlace);
      commit(after);
      if (after.list.length !== before.list.length || after.at !== before.at) setMove((last) => ({ count: last.count + 1, restore: false }));
    },
    /** What the shortcuts list remembers, changed in place: typing in the search adds no step to the history. */
    shortcuts(patch: Partial<ShortcutsView>) {
      const current = navPlace(ref.current);
      commit(replacePlace(ref.current, { ...current, shortcuts: { ...current.shortcuts, ...patch } }));
    },
    back: () => walk(-1),
    forward: () => walk(1),
  };
}
export type Nav = ReturnType<typeof useNav>;

/** The back and forward keys of the title bar, beside the brand. */
export function NavArrows({ nav, text }: { nav: Nav; text: Messages }) {
  return (
    <div className="nav-arrows">
      <button className="icon-btn" type="button" aria-label={text.navBack} title={text.navBackHint} disabled={!nav.canBack} onClick={nav.back}>
        {icons.back}
      </button>
      <button className="icon-btn" type="button" aria-label={text.navForward} title={text.navForwardHint} disabled={!nav.canForward} onClick={nav.forward}>
        {icons.forward}
      </button>
    </div>
  );
}
