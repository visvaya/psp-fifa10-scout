// A folded section, on the card and in the filter panel: its name, "?", counter and chevron.
import type { JSX, ReactNode } from "react";
import { FieldHelp } from "./field-help.tsx";
import { Icon } from "./icon.tsx";

export const FoldSection = (props: {
  readonly id?: string;
  readonly title: string;
  readonly help?: string | undefined;
  /** A mark before the chevron, such as the number of set filters. */
  readonly mark?: ReactNode;
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  readonly children: ReactNode;
}): JSX.Element => (
  <div className="fold">
    <details
      id={props.id}
      open={props.open}
      onToggle={(event) => {
        props.onToggle(event.currentTarget.open);
      }}
    >
      <summary>
        <span>{props.title}</span>
        {props.mark}
        <Icon name="down" size={16} className="fold-arrow" />
      </summary>
      <div className="fold-body">{props.children}</div>
    </details>
    {/* An unseen copy of the name (CSS content, so no second text) puts the "?" after it. */}
    {props.help === undefined ? null : (
      <span className="fold-help">
        <span className="fold-spacer" data-title={props.title} />
        <FieldHelp label={props.title} text={props.help} />
      </span>
    )}
  </div>
);
