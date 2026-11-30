// Back and forward through the places the window showed, as a browser does it. Opening a place puts it after the one
// shown and drops the ones ahead; back and forward walk the list without adding to it; the place already shown is not
// added twice. What a place remembers of itself (a search, a scroll, a field being edited) is replaced in place.

export interface NavHistory<Place> {
  list: Place[];
  at: number;
}
/** Places kept; the oldest leave first. */
export const navLimit = 50;

export const startNav = <Place>(first: Place): NavHistory<Place> => ({ list: [first], at: 0 });
export const navPlace = <Place>(history: NavHistory<Place>): Place => history.list[history.at]!;
export const canGoBack = <Place>(history: NavHistory<Place>) => history.at > 0;
export const canGoForward = <Place>(history: NavHistory<Place>) => history.at < history.list.length - 1;

/** Opens a place after the one shown. `same` says when it is the one shown already: then nothing is added. */
export function openPlace<Place>(history: NavHistory<Place>, place: Place, same: (a: Place, b: Place) => boolean = Object.is): NavHistory<Place> {
  if (same(navPlace(history), place)) return history;
  const list = [...history.list.slice(0, history.at + 1), place];
  const cut = Math.max(0, list.length - navLimit);
  return { list: list.slice(cut), at: list.length - 1 - cut };
}
/** The place shown, with what it remembers changed: no new entry, and the ones ahead stay. */
export function replacePlace<Place>(history: NavHistory<Place>, place: Place): NavHistory<Place> {
  return { list: history.list.map((item, index) => (index === history.at ? place : item)), at: history.at };
}
/** One step back (-1) or forward (1); the same history at either end. */
export function walkNav<Place>(history: NavHistory<Place>, step: -1 | 1): NavHistory<Place> {
  const at = history.at + step;
  return at < 0 || at >= history.list.length ? history : { list: history.list, at };
}
