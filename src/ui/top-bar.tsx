// The green top bar: the logo and title, the update check once a worker is registered, and on a wide
// screen the navigation.
import type { JSX } from "react";
import { canCheck, UPDATE_CHECK_ID } from "./app-update.ts";
import type { useAppUpdate } from "./app-update.ts";
import { Icon } from "./icon.tsx";
import { Logo } from "./logo.tsx";
import { TEXT } from "./text.ts";
import { UPDATE_TEXT } from "./text-update.ts";

/**
 * The title, a check for a new version once a worker is registered, and on a wide screen the navigation
 * once the players are loaded.
 */
export const TopBar = (props: {
  update: ReturnType<typeof useAppUpdate>;
  navigation: JSX.Element | null;
}): JSX.Element => {
  const { update, navigation } = props;
  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        <h1>
          <small>{TEXT.appTitleSmall}</small> <b>{TEXT.appTitleLarge}</b>
        </h1>
      </div>
      {update.registered ? (
        <button
          type="button"
          className="button"
          id={UPDATE_CHECK_ID}
          aria-label={UPDATE_TEXT.check}
          title={UPDATE_TEXT.check}
          disabled={!canCheck(update.status)}
          onClick={update.check}
        >
          <Icon name="undo" size={20} />
        </button>
      ) : null}
      {navigation}
    </header>
  );
};
