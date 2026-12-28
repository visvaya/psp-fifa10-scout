// The delete link of the career save, which asks first, and the downloads beside it.
import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";
import type { ScoutState } from "../logic/scout-state.ts";
import { ConfirmQuestion } from "./confirm-question.tsx";
import { SAVE_FILE_NAMES } from "./download-save.ts";
import type { SaveFileName } from "./download-save.ts";
import { TEXT } from "./text.ts";

/**
 * The delete link, which asks first; cancelling gives the focus back to it. The question is about the save
 * it was asked for: another one loaded meanwhile takes it away.
 */
const ForgetSave = (props: {
  readonly career: ScoutState["career"];
  readonly onForget: () => void;
}): JSX.Element => {
  const [asked, setAsked] = useState<{ readonly career: ScoutState["career"] } | null>(null);
  const asking = asked !== null && asked.career === props.career;
  const button = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    // Another save took the question away, and the focus with it.
    const dropped = asked !== null && document.activeElement === document.body;
    if (!asking && (cancelled.current || dropped)) button.current?.focus();
    cancelled.current = false;
  }, [asking, asked]);
  if (!asking)
    return (
      <button
        ref={button}
        type="button"
        className="link-button danger-link"
        onClick={() => {
          setAsked({ career: props.career });
        }}
      >
        {TEXT.forgetSave}
      </button>
    );
  return (
    <ConfirmQuestion
      question={TEXT.forgetQuestion}
      confirmLabel={TEXT.forgetConfirm}
      questionClassName="settings-question"
      confirmClassName="button danger"
      onAnswer={(confirmed) => {
        if (confirmed) {
          // Removing the save takes the confirm button away; the view's heading stays.
          document.querySelector<HTMLElement>("main .view-heading")?.focus();
          props.onForget();
        } else cancelled.current = true;
        setAsked(null);
      }}
    />
  );
};

export const SaveActions = (props: {
  readonly state: ScoutState;
  readonly onForgetSave: () => void;
  readonly onDownloadSave: (name: SaveFileName) => void;
}): JSX.Element => (
  <div className="chips">
    {props.state.career === null
      ? null
      : SAVE_FILE_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            className="link-button"
            onClick={() => {
              props.onDownloadSave(name);
            }}
          >
            {TEXT.downloadSaveFile(name)}
          </button>
        ))}
    <ForgetSave career={props.state.career} onForget={props.onForgetSave} />
  </div>
);
