// A switch between two or three choices: buttons with aria-pressed in one group, as a segmented control.
import type { JSX } from "react";

export const Segmented = <T extends string>(props: {
  readonly label: string;
  readonly options: readonly T[];
  readonly labels: Readonly<Record<T, string>>;
  readonly value: T;
  readonly onChange: (value: T) => void;
}): JSX.Element => (
  <fieldset className="seg">
    <legend className="visually-hidden">{props.label}</legend>
    {props.options.map((option) => (
      <button
        key={option}
        type="button"
        aria-pressed={props.value === option}
        onClick={() => {
          props.onChange(option);
        }}
      >
        {props.labels[option]}
      </button>
    ))}
  </fieldset>
);
