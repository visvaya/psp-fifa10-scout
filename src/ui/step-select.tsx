import type { JSX } from "react";

/** A step's choice from a list, as [value, label] pairs. */
export const StepSelect = (props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly (readonly [string, string])[];
  /** The id of the step's help, if it has one in sight. */
  readonly describedBy?: string;
  readonly onChoice: (value: string) => void;
}): JSX.Element => (
  <div className="field">
    <label htmlFor={props.id}>{props.label}</label>
    <select
      id={props.id}
      value={props.value}
      aria-describedby={props.describedBy}
      onChange={(event) => {
        props.onChoice(event.currentTarget.value);
      }}
    >
      {props.options.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  </div>
);
