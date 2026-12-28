// A minimal copy of the shared browser-back contract: while open, the history entry pushed here
// closes it on the browser's back. The parallel step owns and replaces this file.
import { useEffect, useId, useRef } from "react";

const KEY = "scoutBackClose";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The popstate of a cleanup back: dropped, and restoring the card's entry if it was reopened. */
const endDrop = (
  event: PopStateEvent,
  dropped: WeakSet<Event>,
  live: RefLike,
  token: string,
): void => {
  dropped.add(event);
  if (live.current) history.pushState({ [KEY]: token }, "");
};

interface RefLike {
  current: boolean;
}

export const useBackClose = (open: boolean, close: () => void): void => {
  const token = useId();
  // Mutable state kept across effect runs: whether the card is open now, and the popstate of a
  // cleanup back already dropped (only if the card has been reopened meanwhile).
  const live = useRef(false);
  const dropped = useRef(new WeakSet<Event>());
  useEffect(() => {
    live.current = open;
    if (!open) return undefined;
    const state: unknown = history.state;
    if (!isRecord(state) || state[KEY] !== token) {
      history.pushState({ ...(isRecord(state) ? state : {}), [KEY]: token }, "");
    }
    const droppedEvents = dropped.current;
    const onPop = (event: PopStateEvent) => {
      if (droppedEvents.has(event)) {
        droppedEvents.delete(event);
        return;
      }
      close();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      live.current = false;
      const now: unknown = history.state;
      if (isRecord(now) && now[KEY] === token) {
        const drop = (event: PopStateEvent) => {
          endDrop(event, droppedEvents, live, token);
        };
        window.addEventListener("popstate", drop, { once: true });
        history.back();
      }
    };
  }, [open, token, close]);
};
