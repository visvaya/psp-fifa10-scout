// One notice in the design's look: warning, error, good or neutral, each with its icon (Phosphor,
// icon.tsx), though a neutral box has none unless given one. An inline box is a span for phrasing
// content only, such as inside an output status region.
import type { JSX, ReactNode } from "react";
import { Icon } from "./icon.tsx";
import type { IconName } from "./icon.tsx";

export type MessageKind = "warn" | "bad" | "good" | "neutral";

const ICONS: Readonly<Record<Exclude<MessageKind, "neutral">, IconName>> = {
  warn: "warn",
  bad: "warn",
  good: "done",
};

export const MessageBox = (props: {
  readonly kind: MessageKind;
  readonly children: ReactNode;
  /** Overrides the kind's icon, as a neutral notice may show one of its own. */
  readonly icon?: IconName;
  readonly role?: "alert";
  readonly id?: string;
  readonly tabIndex?: number;
  /** A span for phrasing content only, valid inside an output; the caller makes it live. */
  readonly inline?: boolean;
}): JSX.Element => {
  const className = props.kind === "neutral" ? "msg" : `msg ${props.kind}`;
  const iconName = props.icon ?? (props.kind === "neutral" ? null : ICONS[props.kind]);
  const icon = iconName === null ? null : <Icon name={iconName} size={22} />;
  if (props.inline === true)
    return (
      <span className={className} id={props.id}>
        {icon}
        <span className="msg-body">{props.children}</span>
      </span>
    );
  return (
    <div className={className} id={props.id} role={props.role} tabIndex={props.tabIndex}>
      {icon}
      <div className="msg-body">{props.children}</div>
    </div>
  );
};
