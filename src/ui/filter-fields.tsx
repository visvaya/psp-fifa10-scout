// The filter controls: a collapsible section, a range, a multiple choice (searchable when long) and a
// yes / no / any choice. Each takes its value and reports a new one; the form maps them to filters.
import { useId, useLayoutEffect, useReducer, useRef, useState } from "react";
import type { JSX } from "react";
import { boundedValue } from "../logic/field-bounds.ts";
import type { FieldBounds } from "../logic/field-bounds.ts";
import { bounded } from "../logic/filter-players.ts";
import type { Range } from "../logic/filter-players.ts";
import { searchKey } from "../logic/player-names.ts";
import { ColumnEye } from "./column-eye.tsx";
import { FieldHelp, OptionalHelp } from "./field-help.tsx";
import type { ColumnToggle } from "./column-eye.tsx";
import { caretAfterDigits, editGrouped } from "./grouped-number.ts";
import { decimalText } from "./decimal-text.ts";
import { Segmented } from "./segmented.tsx";
import { decimalSeparator, formatNumber, TEXT } from "./text.ts";

/**
 * A field's name, with its explanation, the eye of its column and a button that clears the field while it
 * filters (owner, 2026-11-05). The group takes its name from the name alone (labelId), so the buttons do
 * not join it.
 */
const LegendContent = (props: {
  labelId: string;
  label: string;
  help: string | undefined;
  filtering: boolean;
  column: ColumnToggle | undefined;
  onClear: () => void;
}) => (
  <>
    <span id={props.labelId}>{props.label}</span>
    <OptionalHelp label={props.label} help={props.help} />
    <ColumnEye label={props.label} column={props.column} />
    {props.filtering ? (
      <button
        type="button"
        className="field-clear"
        aria-label={TEXT.clearFieldLabel(props.label)}
        onClick={(event) => {
          // The button goes with the filter: keep the keyboard in the field, on its search box or its
          // first value, which stay (a chosen value outside the search would go with the clear).
          event.currentTarget
            .closest("fieldset, [role='group']")
            ?.querySelector<HTMLInputElement>(
              "input[type='search'], .chips button, .range-bounds input",
            )
            ?.focus();
          props.onClear();
        }}
      >
        {TEXT.clearField}
      </button>
    ) : null}
  </>
);

const FieldLegend = (props: {
  labelId: string;
  label: string;
  help: string | undefined;
  filtering: boolean;
  column: ColumnToggle | undefined;
  onClear: () => void;
}) => (
  <legend className="field-legend">
    <LegendContent {...props} />
  </legend>
);

/** Longer choice lists get a search box. */
const SEARCH_FROM_CHOICES = 12;

export const numberOrUndefined = (text: string): number | undefined =>
  text.trim() === "" || Number.isNaN(Number(text)) ? undefined : Number(text);

/**
 * A whole number shown with its digits grouped ("1 000 000") while it is typed; the caret stays after the
 * same digit when the field regroups them.
 */
const GroupedInput = (props: {
  value: number | undefined;
  ariaLabel: string;
  placeholder: string;
  className: string;
  onChange: (value: number | undefined) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  // Digits before the caret at the last keystroke, null when the field changed otherwise.
  const caret = useRef<number | null>(null);
  // Each keystroke renders, so an edit that changes no digit (a letter typed) still puts the caret back;
  // React then restores the grouped text.
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const text = props.value === undefined ? "" : formatNumber(props.value);
  useLayoutEffect(() => {
    const element = input.current;
    if (element === null || caret.current === null) return;
    const position = caretAfterDigits(text, caret.current);
    element.setSelectionRange(position, position);
    caret.current = null;
  });
  return (
    <input
      ref={input}
      className={props.className}
      type="text"
      inputMode="numeric"
      aria-label={props.ariaLabel}
      placeholder={props.placeholder}
      value={text}
      onChange={(event) => {
        const { value, selectionStart } = event.currentTarget;
        const { nativeEvent } = event;
        const typed = editGrouped({
          shown: text,
          typed: value,
          caret: selectionStart ?? value.length,
          inputType: nativeEvent instanceof InputEvent ? nativeEvent.inputType : "",
        });
        caret.current = typed.digitsBeforeCaret;
        rerender();
        props.onChange(typed.value);
      }}
    />
  );
};

const decimalShown = (value: number | undefined): string =>
  value === undefined ? "" : String(value).replace(".", decimalSeparator());

/**
 * A decimal typed with the interface language's separator, which replaces a typed dot or comma at once
 * (decimal-text.ts). A value set from outside (a clear, a loaded set) replaces what was typed.
 */
const DecimalInput = (props: {
  value: number | undefined;
  ariaLabel: string;
  placeholder: string;
  className: string;
  onChange: (value: number | undefined) => void;
  onBlur: () => void;
}) => {
  const [text, setText] = useState(decimalShown(props.value));
  const [seen, setSeen] = useState(props.value);
  const input = useRef<HTMLInputElement>(null);
  // Where the caret goes once the typed text is normalized, null when nothing was typed.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  if (props.value !== seen) {
    setSeen(props.value);
    if (decimalText(text, decimalSeparator()).value !== props.value)
      setText(decimalShown(props.value));
  }
  return (
    <input
      ref={input}
      className={props.className}
      type="text"
      inputMode="decimal"
      aria-label={props.ariaLabel}
      placeholder={props.placeholder}
      value={text}
      onBlur={props.onBlur}
      onChange={(event) => {
        const { value, selectionStart } = event.currentTarget;
        const typed = decimalText(value, decimalSeparator());
        // The text before the caret, normalized alone, ends where the caret belongs.
        caret.current = decimalText(
          value.slice(0, selectionStart ?? value.length),
          decimalSeparator(),
        ).text.length;
        setText(typed.text);
        props.onChange(typed.value);
      }}
    />
  );
};

/**
 * One bound of a range: grouped digits, a decimal or a whole number. A value past the field's bounds moves
 * onto them when the field is left, not while it is typed ("2" on the way to "25" stays).
 */
const BoundInput = (props: {
  kind: "grouped" | "decimal" | "whole";
  allowNegative: boolean;
  bounds: FieldBounds | undefined;
  value: number | undefined;
  ariaLabel: string;
  placeholder: string;
  className: string;
  onChange: (value: number | undefined) => void;
}) => {
  const { bounds } = props;
  const onBlur = () => {
    const moved = bounds === undefined ? props.value : boundedValue(bounds, props.value);
    if (moved !== props.value) props.onChange(moved);
  };
  const shared = {
    ariaLabel: props.ariaLabel,
    placeholder: props.placeholder,
    className: props.className,
    value: props.value,
    onChange: props.onChange,
  };
  if (props.kind === "grouped") return <GroupedInput {...shared} />;
  if (props.kind === "decimal") return <DecimalInput {...shared} onBlur={onBlur} />;
  // A phone's numeric keypad has no minus sign; without the hint a number field opens the keyboard's digits
  // and symbols, minus included.
  return (
    <input
      type="number"
      className={props.className}
      aria-label={props.ariaLabel}
      placeholder={props.placeholder}
      inputMode={props.allowNegative ? undefined : "numeric"}
      min={bounds?.min ?? (props.allowNegative ? undefined : 0)}
      max={bounds?.max}
      step={bounds?.step}
      value={props.value ?? ""}
      onBlur={onBlur}
      onChange={(event) => {
        props.onChange(numberOrUndefined(event.currentTarget.value));
      }}
    />
  );
};

export const RangeField = (props: {
  label: string;
  range: Range | undefined;
  /** Accepts values below zero, as a difference does. */
  allowNegative?: boolean;
  /** Large amounts (price, wage): digits grouped while typed, in wider fields. */
  grouped?: boolean;
  /** A decimal (a match rating), typed with the interface language's separator. */
  decimal?: boolean;
  /** The values the game allows (field-bounds.ts); unset for a field without them. */
  bounds?: FieldBounds | undefined;
  help?: string | undefined;
  /** The eye of the field's column; unset where it has none. */
  column?: ColumnToggle | undefined;
  onChange: (range: Range) => void;
}): JSX.Element => {
  const range = props.range ?? {};
  const grouped = props.grouped === true;
  const labelId = useId();
  return (
    <fieldset className={grouped ? "range-field grouped" : "range-field"} aria-labelledby={labelId}>
      <div className="field-legend">
        <LegendContent
          labelId={labelId}
          label={props.label}
          help={props.help}
          filtering={bounded(range)}
          column={props.column}
          onClear={() => {
            props.onChange({});
          }}
        />
      </div>
      <div className="range-bounds">
        {(["min", "max"] as const).map((bound) => (
          <BoundInput
            key={bound}
            kind={grouped ? "grouped" : props.decimal === true ? "decimal" : "whole"}
            allowNegative={props.allowNegative === true}
            bounds={props.bounds}
            value={range[bound]}
            ariaLabel={TEXT[bound]}
            placeholder={TEXT[bound]}
            className={range[bound] === undefined ? "range-input" : "range-input on"}
            onChange={(value) => {
              props.onChange({ ...range, [bound]: value });
            }}
          />
        ))}
      </div>
    </fieldset>
  );
};

export interface Choice<T> {
  readonly value: T;
  readonly label: string;
  /** Shown after the label, such as a style's curve. */
  readonly mark?: JSX.Element | null;
}

/** One checkbox with its explanation behind a "?" after it. */
export const CheckField = (props: {
  label: string;
  checked: boolean;
  help: string;
  onChange: (checked: boolean) => void;
}): JSX.Element => {
  return (
    <div className="check-help">
      <label className="check">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={(event) => {
            props.onChange(event.currentTarget.checked);
          }}
        />
        {props.label}
      </label>
      <FieldHelp label={props.label} text={props.help} />
    </div>
  );
};

/** Turns a list round to everyone but its chosen values; shown once a value is chosen. */
const ExcludeToggle = (props: { excluded: boolean; onChange: (excluded: boolean) => void }) => (
  <label className="check">
    <input
      type="checkbox"
      checked={props.excluded}
      onChange={(event) => {
        props.onChange(event.currentTarget.checked);
      }}
    />
    {TEXT.excludeChosen}
  </label>
);

/** The pressed chips of a choice field, a scrolling box when the list is long. */
const ChoiceList = <T extends string | number>(props: {
  shown: readonly Choice<T>[];
  chosen: readonly T[];
  long: boolean;
  onChange: (chosen: readonly T[]) => void;
}) => (
  <div className={props.long ? "chips long" : "chips"}>
    {props.shown.map((choice) => {
      const on = props.chosen.includes(choice.value);
      return (
        <button
          key={choice.value}
          type="button"
          className="chip"
          aria-pressed={on}
          onClick={() => {
            props.onChange(
              on
                ? props.chosen.filter((value) => value !== choice.value)
                : [...props.chosen, choice.value],
            );
          }}
        >
          {choice.label}
          {choice.mark}
        </button>
      );
    })}
  </div>
);

export const ChoiceField = <T extends string | number>(props: {
  label: string;
  choices: readonly Choice<T>[];
  chosen: readonly T[] | undefined;
  onChange: (chosen: readonly T[]) => void;
  excluded: boolean;
  onExcludedChange: (excluded: boolean) => void;
  help?: string | undefined;
  /** The eye of the field's column; unset where it has none. */
  column?: ColumnToggle | undefined;
}): JSX.Element => {
  const { label, choices, onChange } = props;
  const chosen = props.chosen ?? [];
  const [query, setQuery] = useState("");
  const labelId = useId();
  const wanted = searchKey(query.trim());
  const searchable = choices.length > SEARCH_FROM_CHOICES;
  const shown =
    wanted === ""
      ? choices
      : choices.filter(
          (choice) => chosen.includes(choice.value) || searchKey(choice.label).includes(wanted),
        );
  return (
    <fieldset className="field" aria-labelledby={labelId}>
      <FieldLegend
        labelId={labelId}
        label={label}
        help={props.help}
        filtering={chosen.length > 0}
        column={props.column}
        onClear={() => {
          onChange([]);
        }}
      />
      {searchable ? (
        <input
          type="search"
          aria-label={TEXT.searchIn(label)}
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
        />
      ) : null}
      {chosen.length === 0 ? null : (
        <ExcludeToggle excluded={props.excluded} onChange={props.onExcludedChange} />
      )}
      <ChoiceList shown={shown} chosen={chosen} long={searchable} onChange={onChange} />
    </fieldset>
  );
};

/** A yes / no / any choice as a segmented switch; its name in a label of its own, so the "?" stays outside it. */
export const FlagField = (props: {
  label: string;
  help: string | undefined;
  wanted: boolean | undefined;
  onChange: (wanted: boolean | undefined) => void;
  /** The eye of the field's column; unset where it has none. */
  column?: ColumnToggle | undefined;
}): JSX.Element => {
  const id = useId();
  const value = props.wanted === undefined ? "any" : props.wanted ? "yes" : "no";
  return (
    <div className="tri">
      <div className="field-legend">
        <span id={id}>{props.label}</span>
        <OptionalHelp label={props.label} help={props.help} />
        <ColumnEye label={props.label} column={props.column} />
      </div>
      <Segmented
        label={props.label}
        options={["any", "yes", "no"] as const}
        labels={TEXT.flagValues}
        value={value}
        onChange={(next) => {
          props.onChange(next === "any" ? undefined : next === "yes");
        }}
      />
    </div>
  );
};
