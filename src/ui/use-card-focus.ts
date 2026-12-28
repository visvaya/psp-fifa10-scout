// Opening the player card moves the keyboard to its heading only from the keyboard or on a phone;
// closing returns the keyboard to the row, when focus was not moved elsewhere meanwhile.
import { useEffect, useRef } from "react";

/** Where focus returns on close: the player's button in the view, else that view's heading. */
const cardOpener = (playerId: number): HTMLElement | null => {
  const button = `[data-player-id="${String(playerId)}"]`;
  return (
    document.querySelector<HTMLElement>(button) ??
    document.querySelector<HTMLElement>("main .view-heading")
  );
};

/** Escape closes the card, unless a dialog or an explanation above it is open. */
export const useEscapeClose = (close: () => void): void => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (
        document.querySelector("dialog[open]") !== null ||
        document.querySelector(":popover-open") !== null
      )
        return;
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [close]);
};

export const useCardFocus = (openPlayerId: number | null, wide: boolean): void => {
  const keyboard = useRef(false);
  const previousOpen = useRef<number | null>(null);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      keyboard.current = event.detail === 0;
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  useEffect(() => {
    const id = openPlayerId;
    const previous = previousOpen.current;
    previousOpen.current = id;
    if (id !== null && id !== previous) {
      if (!wide || keyboard.current) document.getElementById("card-title")?.focus();
    } else if (id === null && previous !== null) {
      const active = document.activeElement;
      if (active === null || active === document.body) cardOpener(previous)?.focus();
    }
  });
};
