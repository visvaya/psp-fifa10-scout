// Closing the layers over and beside the list: one Escape closes one of them, the topmost, and placing
// the small panels so they stay whole inside the screen.
import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { helpPanelPlace } from "./help-place.ts";
import { rootFontPx } from "./rem.ts";

/** An open explanation or dialog takes Escape first. */
const escapeTaken = (event: KeyboardEvent): boolean =>
  event.key !== "Escape" ||
  event.defaultPrevented ||
  document.querySelector("dialog[open], :popover-open") !== null;

/** Escape closes the card or the filter panel. */
export const useEscapeClose = (close: () => void): void => {
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (!escapeTaken(event)) close();
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
    };
  }, [close]);
};

/** Leaves a field of a closing panel first, so that the field settles its value. */
export const blurInside = (panel: HTMLElement | null): void => {
  const active = document.activeElement;
  if (active instanceof HTMLElement && panel?.contains(active) === true) active.blur();
};

/**
 * Closes a small panel on a press outside it, when the focus moves out, or on Escape, which gives the
 * keyboard back to its button. It takes Escape while capturing, before the layer beside it hears it.
 */
export const usePanelDismiss = (
  open: boolean,
  root: RefObject<HTMLElement | null>,
  button: RefObject<HTMLElement | null>,
  close: () => void,
): void => {
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: Event) => {
      const panel = root.current;
      if (panel === null || !(event.target instanceof Node) || panel.contains(event.target)) return;
      blurInside(panel);
      close();
    };
    const escape = (event: KeyboardEvent) => {
      if (escapeTaken(event)) return;
      event.preventDefault();
      button.current?.focus();
      close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open, root, button, close]);
};

/**
 * Places a small panel under its button, or above it when only there it fits, within the viewport:
 * sideways at least `rem` from its edges, and no taller than the free room on the chosen side (it
 * scrolls inside). Re-placed on resize, on scroll and when its button changes size; the panel ref is
 * for the element it places.
 */
export const usePanelPlace = <T extends HTMLElement>(
  open: boolean,
  button: RefObject<HTMLElement | null>,
): RefObject<T | null> => {
  const panel = useRef<T>(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const anchor = button.current;
      const shown = panel.current;
      if (anchor === null || shown === null) return;
      const rem = rootFontPx();
      const height = shown.scrollHeight + shown.offsetHeight - shown.clientHeight;
      const { left, top, maxHeight } = helpPanelPlace({
        button: anchor.getBoundingClientRect(),
        panel: { width: shown.getBoundingClientRect().width, height },
        viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
        edge: rem,
        gap: rem / 4,
      });
      shown.style.left = `${String(left)}px`;
      shown.style.top = `${String(top)}px`;
      shown.style.maxHeight = `${String(maxHeight)}px`;
    };
    place();
    // A choice in the panel can lengthen its button and wrap the row.
    const resized = new ResizeObserver(place);
    if (button.current !== null) resized.observe(button.current);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
    };
  }, [open, button, panel]);
  return panel;
};
