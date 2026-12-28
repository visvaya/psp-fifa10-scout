import { useLayoutEffect, useState } from "react";

/** The list of players: the wide table's scroller or the phone's frame. */
const LIST = ".table-scroll, .phone-list";

/**
 * How many times web fonts finished loading since the first render. As a key it builds a list again whose
 * widths were measured in the fallback font. Building it again would drop the keyboard's place in it, so
 * with the focus in the list the count waits until the focus is somewhere else.
 */
export const useFontLoads = (): number => {
  const [loads, setLoads] = useState(0);
  useLayoutEffect(() => {
    let waiting = false;
    const count = () => {
      waiting = Boolean(document.activeElement?.closest(LIST));
      if (!waiting) setLoads((before) => before + 1);
    };
    const countWaiting = () => {
      if (waiting) count();
    };
    document.fonts.addEventListener("loadingdone", count);
    document.addEventListener("focusin", countWaiting);
    return () => {
      document.removeEventListener("focusin", countWaiting);
      document.fonts.removeEventListener("loadingdone", count);
    };
  }, []);
  return loads;
};
