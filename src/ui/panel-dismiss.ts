// Closing the layers over and beside the list: one Escape closes one of them, the topmost.
import { useEffect } from "react";
import type { RefObject } from "react";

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
