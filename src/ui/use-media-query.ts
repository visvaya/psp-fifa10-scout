import { useCallback, useSyncExternalStore } from "react";

/** Wide layout (table and side panel) from this width; matches the stylesheets' 60rem breakpoint. */
export const WIDE_QUERY = "(min-width: 60rem)";

/** The user asks for less motion: scrolls jump instead of gliding. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Whether a CSS media query matches, following changes; subscribed again only when the query changes. */
export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = globalThis.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => {
        list.removeEventListener("change", onChange);
      };
    },
    [query],
  );
  const getSnapshot = useCallback(() => globalThis.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot);
};
