// The single choices of the filters (club status, my club, on the list), as radio buttons in their groups.
import { useId } from "react";
import { CLUB_STATUSES, LIST_MEMBERSHIPS, needsShortlist } from "../logic/filter-players.ts";
import type { ListMembership } from "../logic/filter-players.ts";
import type { FilterChange, MyClub, ScoutFilters } from "../logic/scout-state.ts";
import { OptionalHelp } from "./field-help.tsx";
import { CLUB_STATUS_LABELS, LIST_MEMBERSHIP_LABELS, MY_CLUB_LABELS } from "./text-choices.ts";
import { HELP_TEXT } from "./text-help.ts";
import { TEXT } from "./text.ts";

export type Change = (filters: FilterChange) => void;

/** "Any" stands for an unset list choice. */
const LIST_OPTIONS: readonly ("any" | ListMembership)[] = ["any", ...LIST_MEMBERSHIPS];

/** "All" stands for an unset my-club filter. */
const MY_CLUB_OPTIONS: readonly ("all" | MyClub)[] = ["all", "hide", "only"];

/** One choice of a few, as radio buttons; the group takes its name from the legend's text alone. */
const RadioField = <T extends string>(props: {
  readonly legend: string;
  readonly help?: string;
  readonly name: string;
  readonly options: readonly T[];
  readonly labels: Readonly<Record<T, string>>;
  readonly value: T;
  readonly onChange: (value: T) => void;
}) => {
  const legendId = useId();
  return (
    <fieldset className="field" aria-labelledby={legendId}>
      <legend className="field-legend">
        <span id={legendId}>{props.legend}</span>
        <OptionalHelp label={props.legend} help={props.help} />
      </legend>
      {props.options.map((option) => (
        <label key={option} className="check">
          <input
            type="radio"
            name={props.name}
            checked={props.value === option}
            onChange={() => {
              props.onChange(option);
            }}
          />
          {props.labels[option]}
        </label>
      ))}
    </fieldset>
  );
};

/** Shown with a career: fifa.db has no free agents and no club of the user's. */
export const CareerClubFields = ({
  filters,
  change,
}: {
  filters: ScoutFilters;
  change: Change;
}) => (
  <>
    <RadioField
      legend={TEXT.clubStatus}
      help={HELP_TEXT.clubStatus}
      name="club-status"
      options={CLUB_STATUSES}
      labels={CLUB_STATUS_LABELS}
      value={filters.clubStatus ?? "available"}
      onChange={(clubStatus) => {
        change({ clubStatus });
      }}
    />
    <RadioField
      legend={TEXT.myClub}
      name="my-club"
      options={MY_CLUB_OPTIONS}
      labels={MY_CLUB_LABELS}
      value={filters.myClub ?? "all"}
      onChange={(option) => {
        change({ myClub: option === "all" ? undefined : option });
      }}
    />
  </>
);

/** The list choice; without a career there is no game shortlist, so only the own list's options. */
export const OnListField = (props: { filters: ScoutFilters; change: Change; career: boolean }) => (
  <RadioField
    legend={TEXT.onList}
    help={HELP_TEXT.onList}
    name="on-list"
    options={props.career ? LIST_OPTIONS : LIST_OPTIONS.filter((option) => !needsShortlist(option))}
    labels={LIST_MEMBERSHIP_LABELS}
    value={props.filters.onList ?? "any"}
    onChange={(option) => {
      props.change({ onList: option === "any" ? undefined : option });
    }}
  />
);
