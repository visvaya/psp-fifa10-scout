// The "Kolumny" panel above the table: a non-modal panel with a checkbox per column, and on a phone a
// pin beside each column to keep it right after the name while the other columns scroll.
import { useEffect, useId, useRef, useState } from "react";
import type { Dispatch, JSX, RefObject, SetStateAction } from "react";
import type { ScoutAction } from "../logic/scout-state.ts";
import type { SortKey } from "../logic/sort-players.ts";
import { Icon } from "./icon.tsx";
import { COLUMN_TEXT } from "./text-columns.ts";

/** The table-like icon of the "Kolumny" button, as the boards draw it. */
const ColumnsIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 256 256"
    aria-hidden="true"
    focusable="false"
    fill="currentColor"
  >
    <path d="M48 44h160a16 16 0 0 1 16 16v36H32V60a16 16 0 0 1 16-16z" />
    <g fill="none" stroke="currentColor" strokeWidth="20" strokeLinejoin="round">
      <rect x="32" y="44" width="192" height="168" rx="16" />
      <path d="M96 96v116M160 96v116" />
    </g>
  </svg>
);

/** One column's checkbox, and on a phone its pin: a hidden column cannot be pinned. */
const ColumnOption = (props: {
  readonly keyName: SortKey;
  readonly label: string;
  readonly visible: boolean;
  readonly pinned: boolean;
  readonly automatic: boolean;
  readonly wide: boolean;
  readonly dispatch: Dispatch<ScoutAction>;
}) => {
  const { keyName, label, visible, pinned, automatic, wide, dispatch } = props;
  const pinText = pinned ? COLUMN_TEXT.unpinColumn(label) : COLUMN_TEXT.pinColumn(label);
  return (
    <div className="column-option">
      <label className="column-check">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => {
            dispatch({
              type: "column-shown",
              key: keyName,
              shown: event.currentTarget.checked,
              automatic,
            });
          }}
        />
        <span>{label}</span>
      </label>
      {wide ? null : (
        <button
          type="button"
          className="button pin-button"
          disabled={!visible}
          aria-pressed={pinned}
          aria-label={pinText}
          title={pinText}
          onClick={() => {
            dispatch({ type: "column-pinned", key: keyName, pin: !pinned });
          }}
        >
          <Icon name="pin" size={18} />
        </button>
      )}
    </div>
  );
};

/** Closes the panel on a press outside or Escape, keeping the keyboard on its button. */
const usePanelDismiss = (
  open: boolean,
  root: RefObject<HTMLDivElement | null>,
  button: RefObject<HTMLButtonElement | null>,
  setOpen: Dispatch<SetStateAction<boolean>>,
): void => {
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => {
      if (
        root.current !== null &&
        event.target instanceof Node &&
        !root.current.contains(event.target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, root, button, setOpen]);
};

interface ColumnPickerProps {
  /** Every column the panel offers, in the order of the picker. */
  readonly keys: readonly SortKey[];
  /** The columns the list shows now. */
  readonly shown: readonly SortKey[];
  /** The automatic columns: a change that agrees with them stores no choice. */
  readonly automatic: readonly SortKey[];
  readonly pinned: readonly SortKey[];
  readonly label: (column: SortKey) => string;
  /** A phone offers the pin beside each column. */
  readonly wide: boolean;
  readonly dispatch: Dispatch<ScoutAction>;
}

export const ColumnPicker = (props: ColumnPickerProps): JSX.Element => {
  const { keys, shown, automatic, pinned, label, wide, dispatch } = props;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  usePanelDismiss(open, root, button, setOpen);
  return (
    <div ref={root}>
      <button
        ref={button}
        type="button"
        className="button columns-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <ColumnsIcon />
        {COLUMN_TEXT.columnPicker}
      </button>
      {open ? (
        <fieldset id={panelId} className="columns-panel" aria-label={COLUMN_TEXT.columnPicker}>
          {keys.map((key) => (
            <ColumnOption
              key={key}
              keyName={key}
              label={label(key)}
              visible={shown.includes(key)}
              pinned={shown.includes(key) && pinned.includes(key)}
              automatic={automatic.includes(key)}
              wide={wide}
              dispatch={dispatch}
            />
          ))}
        </fieldset>
      ) : null}
    </div>
  );
};
