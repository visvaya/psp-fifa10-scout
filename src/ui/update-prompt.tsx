import type { JSX } from "react";
import { isDismissible } from "./app-update.ts";
import type { UpdateStatus } from "./app-update.ts";
import { MessageBox } from "./message-box.tsx";
import type { MessageKind } from "./message-box.tsx";
import { UPDATE_TEXT } from "./text-update.ts";

const kindOf = (status: Exclude<UpdateStatus, "idle">): MessageKind =>
  status === "current"
    ? "good"
    : status === "unregistered"
      ? "warn"
      : status === "failed" || status === "unreachable"
        ? "bad"
        : "neutral";

/**
 * The update prompt under the top bar. The output is a status region that is always there, so a screen
 * reader hears each change; it stays empty and takes no room until a check runs, a release waits, is
 * being installed or could not be stored. A result with no action of its own has a close button.
 */
export const UpdatePrompt = (props: {
  status: UpdateStatus;
  install: () => void;
  dismiss: () => void;
}): JSX.Element => {
  const { status, install, dismiss } = props;
  const canReload = status === "waiting" || status === "outdated";
  return (
    <output className="update-prompt">
      {status === "idle" ? null : (
        <MessageBox kind={kindOf(status)} inline>
          <span>{UPDATE_TEXT[status]}</span>
          {isDismissible(status) ? (
            <button
              type="button"
              className="button"
              aria-label={UPDATE_TEXT.dismiss}
              onClick={dismiss}
            >
              <span aria-hidden="true">{UPDATE_TEXT.dismissMark}</span>
            </button>
          ) : null}
          {canReload ? (
            <button type="button" className="button primary" onClick={install}>
              {UPDATE_TEXT.reload}
            </button>
          ) : null}
        </MessageBox>
      )}
    </output>
  );
};
