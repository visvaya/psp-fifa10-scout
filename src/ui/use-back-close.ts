// A full-screen layer on a phone: the browser's back closes it instead of leaving the page. Opening the
// layer pushes one history entry; closing it any other way removes that entry with history.back().
import { useEffect, useRef } from "react";

/** A reload with a layer open leaves its entry behind, and the next back would do nothing: it goes. */
export const dropStaleLayer = (): void => {
  const state: unknown = history.state;
  if (typeof state === "object" && state !== null && "layerOpen" in state) history.back();
};

const stopHere = (event: Event): void => {
  event.stopImmediatePropagation();
};

/**
 * Gives a closed layer's entry back. The step back arrives later, maybe with another layer open by then:
 * its popstate stops here, before that layer takes it for the user's.
 */
const giveEntryBack = (): void => {
  window.addEventListener("popstate", stopHere, { capture: true, once: true });
  history.back();
};

/**
 * useBackClose(open, close): while `open`, a popstate dispatches `close`; closing by a button or any
 * other change of `open` gives the pushed history entry back.
 */
export const useBackClose = (open: boolean, close: () => void): void => {
  const closeRef = useRef(close);
  // Whether this hook's own entry is still on the history stack.
  const pushed = useRef(false);
  const leaving = useRef<number | undefined>(undefined);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return undefined;
    // Opened again before the entry went back (also a strict-mode rerun): the entry still serves.
    window.clearTimeout(leaving.current);
    if (!pushed.current) history.pushState({ ...history.state, layerOpen: true }, "");
    pushed.current = true;
    const onPop = () => {
      if (!pushed.current) return;
      pushed.current = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      leaving.current = window.setTimeout(() => {
        if (!pushed.current) return;
        pushed.current = false;
        giveEntryBack();
      });
    };
  }, [open]);
};
