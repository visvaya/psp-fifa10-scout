// The app's navigation: named buttons for the player list, the notes, the wish lists, the club with a
// career and the files. On a wide screen it sits in the green bar; on a phone it is the bottom tab bar.
import type { Dispatch, JSX } from "react";
import type { ScoutAction, ScoutView } from "../logic/scout-state.ts";
import { Icon } from "./icon.tsx";
import type { IconName } from "./icon.tsx";
import { NAV_TEXT } from "./text-navigation.ts";

interface NavItem {
  readonly view: ScoutView;
  readonly label: string;
  readonly icon: IconName;
}

const navItems = (career: boolean): readonly NavItem[] => [
  { view: "list", label: NAV_TEXT.players, icon: "players" },
  { view: "notes", label: NAV_TEXT.notes, icon: "notes" },
  { view: "watchlist", label: NAV_TEXT.watchlist, icon: "starline" },
  ...(career ? [{ view: "club" as const, label: NAV_TEXT.club, icon: "shield" as const }] : []),
  { view: "start", label: NAV_TEXT.files, icon: "files" },
];

/** The navigation's one button per view; the current view carries aria-current. */
export const Navigation = (props: {
  readonly view: ScoutView;
  readonly career: boolean;
  readonly wide: boolean;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <nav aria-label={NAV_TEXT.label} className={props.wide ? "nav" : "tabs"}>
    {navItems(props.career).map((item) => (
      <button
        key={item.view}
        type="button"
        aria-current={props.view === item.view ? "page" : undefined}
        onClick={() => {
          props.dispatch({ type: "view-changed", view: item.view });
        }}
      >
        {props.wide ? null : <Icon name={item.icon} size={21} />}
        <span>{item.label}</span>
      </button>
    ))}
  </nav>
);
