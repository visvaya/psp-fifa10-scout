// The list's last vertical scroll place, kept outside the list view, which unmounts while another view
// shows. A returned list starts there unless the filtered result changed in the meantime.
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { Player } from "../logic/players.ts";

/** The list's scroll storage: the offset of the last result, tied to that result. */
export interface ListScroll {
  /** The offset to place the list at: its saved one while mounted, else only for the same result. */
  start(key: string): number;
  /** Records the result on screen; a fresh list with a different result starts at 0. */
  show(key: string): void;
  /** Marks the list gone for another view: its result and offset stay for the return. */
  detach(): void;
  /** Marks the list with no matches: the next list starts at 0. */
  empty(): void;
  /** Remembers the list's vertical scroll as it moves. */
  save(offset: number): void;
}

/** The scroll store of one app: only methods are exposed, so components do not mutate props. */
const createListScroll = (): ListScroll => {
  let shownKey: string | null = null;
  let offset = 0;
  let active = false;
  return {
    start(key: string): number {
      return active || key === shownKey ? offset : 0;
    },
    show(key: string): void {
      if (!active && key !== shownKey) offset = 0;
      shownKey = key;
      active = true;
    },
    detach(): void {
      active = false;
    },
    empty(): void {
      active = false;
      shownKey = null;
      offset = 0;
    },
    save(next: number): void {
      offset = next;
    },
  };
};

/** One store for an app's lifetime; only methods are exposed, so components do not mutate props. */
export const useListScroll = (): ListScroll => useState(createListScroll)[0];

/** The result's key and the scroll place for it: the same offset while mounted or for the same result. */
export const useListScrollPlace = (scroll: ListScroll, players: readonly Player[]) => {
  const resultKey = useMemo(() => players.map((player) => player.id).join(","), [players]);
  const hasList = players.length > 0;
  const initialOffset = scroll.start(resultKey);
  useEffect(() => {
    if (hasList) scroll.show(resultKey);
    else scroll.empty();
  }, [scroll, hasList, resultKey]);
  useLayoutEffect(
    () => () => {
      scroll.detach();
    },
    [scroll],
  );
  const rememberScroll = useCallback(
    (offset: number) => {
      scroll.save(offset);
    },
    [scroll],
  );
  return { initialOffset, rememberScroll };
};
