// One notice in the design's look: warning, error, good or neutral, each with its icon (Phosphor,
// icon.tsx). An inline box is a span for phrasing content only, such as inside an output status region.
import type { JSX, ReactNode } from "react";
import { Icon } from "./icon.tsx";
import type { IconName } from "./icon.tsx";

export type MessageKind = "warn" | "bad" | "good" | "neutral";

const ICONS: Readonly<Record<MessageKind, IconName>> = {
  warn: "warn",
  bad: "warn",
  good: "done",
  neutral: "undo",
};

export const MessageBox = (props: {
  readonly kind: MessageKind;
  readonly children: ReactNode;
  /** Overrides the kind's icon, as a neutral notice may show one of its own. */
  readonly icon?: IconName;
  readonly role?: "alert" | "status";
  readonly id?: string;
  /** A span for phrasing content only, valid inside an output; the caller makes it live. */
  readonly inline?: boolean;
}): JSX.Element => {
  const className = props.kind === "neutral" ? "msg" : `msg ${props.kind}`;
  const icon = <Icon name={props.icon ?? ICONS[props.kind]} size={22} />;
  if (props.inline === true)
    return (
      <span className={className} id={props.id}>
        {icon}
        <span className="msg-body">{props.children}</span>
      </span>
    );
  return (
    <div className={className} id={props.id} role={props.role}>
      {icon}
      <div className="msg-body">{props.children}</div>
    </div>
  );
};
