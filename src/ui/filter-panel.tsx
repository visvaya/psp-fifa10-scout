// The full filter panel: beside the table on a wide screen, and as the whole screen above the tab bar on a
// phone. Its header has a close button; its bottom bar keeps Undo, Reset and the way out always in sight.
import { useCallback, useEffect, useId, useRef } from "react";
import type { Dispatch, JSX, RefObject } from "react";
import type { ScoutAction } from "../logic/scout-state.ts";
import { Icon } from "./icon.tsx";
import { blurInside, useEscapeClose } from "./panel-dismiss.ts";
import { SettingsActions } from "./settings-actions.tsx";
import type { Settings } from "./settings-actions.tsx";
import { TEXT } from "./text.ts";
import { FILTER_TEXT } from "./text-filters.ts";
import { useBackClose } from "./use-back-close.ts";

/**
 * Gives the focus to the close button when the panel opens from its button (or fills a phone), and back
 * to the button when it goes: the panel stands after the whole list in the page's order.
 */
const usePanelFocus = (
  wide: boolean,
  panel: RefObject<HTMLElement | null>,
  close: RefObject<HTMLButtonElement | null>,
  opener: RefObject<HTMLElement | null>,
): void => {
  useEffect(() => {
    if (!wide || document.activeElement === opener.current) close.current?.focus();
    const root = panel.current;
    return () => {
      const active = document.activeElement;
      const lost =
        active === null || active === document.body || (root !== null && root.contains(active));
      // Read when the panel goes: the button is another element after a change of the layout.
      // oxlint-disable-next-line react-hooks/exhaustive-deps -- the button of that moment is the one wanted
      if (lost) opener.current?.focus();
    };
  }, [wide, panel, close, opener]);
};

export const FilterPanel = (props: {
  readonly wide: boolean;
  readonly count: number;
  readonly settings: Settings;
  readonly dispatch: Dispatch<ScoutAction>;
  readonly form: JSX.Element;
  readonly onClose: () => void;
  readonly opener: RefObject<HTMLElement | null>;
}): JSX.Element => {
  const { wide, count, settings, dispatch, form, onClose, opener } = props;
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const leave = useCallback(() => {
    blurInside(panel.current);
    onClose();
  }, [onClose]);
  useBackClose(!wide, leave);
  usePanelFocus(wide, panel, closeButton, opener);
  useEscapeClose(leave);
  return (
    <section
      ref={panel}
      className="filter-panel"
      role={wide ? undefined : "dialog"}
      aria-modal={wide ? undefined : true}
      aria-labelledby={titleId}
    >
      <div className="filter-panel-head">
        <h2 id={titleId}>{TEXT.filters}</h2>
        <button
          ref={closeButton}
          type="button"
          className="button panel-close"
          aria-label={TEXT.close}
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="filter-panel-body">{form}</div>
      <div className="dock">
        <SettingsActions settings={settings} dispatch={dispatch} />
        <button type="button" className="button primary" onClick={onClose}>
          {wide ? FILTER_TEXT.done : FILTER_TEXT.showResults(count)}
        </button>
      </div>
    </section>
  );
};
