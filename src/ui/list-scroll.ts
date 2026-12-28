// The list's last vertical scroll place, kept outside the list view, which unmounts while another view
// shows. A returned list starts there unless the filtered result changed in the meantime.
import { useCallback, useMemo, useState } from "react";
import type { Player } from "../logic/players.ts";

/** The list's scroll storage: the offset of the last result, tied to that result. */
export interface ListScroll {
  /** The offset to start a result at: the last one only while the result is unchanged. */
  start(key: string): number;
  /** Remembers the list's vertical scroll as it moves. */
  save(offset: number): void;
}

/** One store for an app's lifetime; only methods are exposed, so components do not mutate props. */
export const useListScroll = (): ListScroll =>
  useState(() => {
    let shownKey: string | null = null;
    let offset = 0;
    return {
      start(key: string): number {
        if (key !== shownKey) {
          shownKey = key;
          offset = 0;
          return 0;
        }
        return offset;
      },
      save(next: number): void {
        offset = next;
      },
    };
  })[0];

/** The result's key and the scroll place for it: the same offset if the result did not change. */
export const useListScrollPlace = (scroll: ListScroll, players: readonly Player[]) => {
  const resultKey = useMemo(() => players.map((player) => player.id).join(","), [players]);
  const initialOffset = scroll.start(resultKey);
  const rememberScroll = useCallback(
    (offset: number) => {
      scroll.save(offset);
    },
    [scroll],
  );
  return { initialOffset, rememberScroll };
};
