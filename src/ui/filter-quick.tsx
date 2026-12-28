// The wide layout's row of the most used filters: each button opens a small non-modal panel under it
// with the filter's existing field, and a set filter has the selected background and its value in its name.
import { useCallback, useId, useRef, useState } from "react";
import type { Dispatch, JSX, ReactNode } from "react";
import type { CurrencyCode } from "../data/career-save.ts";
import type { FilterId, ScoutAction, ScoutFilters } from "../logic/scout-state.ts";
import { POSITION_GROUPS } from "../logic/positions.ts";
import type { Eye } from "./column-eye.tsx";
import type { Change } from "./filter-radio.tsx";
import { controls } from "./filter-form.tsx";
import { Icon } from "./icon.tsx";
import { usePanelDismiss, usePanelPlace } from "./panel-dismiss.ts";
import { POSITION_GROUP_LABELS, rangeLabel, TEXT } from "./text.ts";
import { FILTER_TEXT, POSITION_GROUP_SHORT } from "./text-filters.ts";

interface QuickProps {
  readonly filters: ScoutFilters;
  readonly myTeamId: number | null;
  readonly showPotential: boolean;
  readonly currency: CurrencyCode | null;
  readonly eye: Eye;
  readonly dispatch: Dispatch<ScoutAction>;
}

type QuickRangeKey = "age" | "overall" | "peak" | "potential" | "price";

interface QuickRangeDef {
  readonly key: QuickRangeKey;
  readonly label: string;
}

/** The ranges in the row, in their order: the potential or the peak while shown, the price with a career. */
const quickRanges = (props: QuickProps): readonly QuickRangeDef[] => {
  const ranges: QuickRangeDef[] = [
    { key: "age", label: rangeLabel("age") },
    { key: "overall", label: rangeLabel("overall") },
  ];
  if (props.showPotential)
    ranges.push(
      props.myTeamId === null
        ? { key: "potential", label: rangeLabel("potential") }
        : { key: "peak", label: FILTER_TEXT.peakShort },
    );
  if (props.myTeamId !== null) ranges.push({ key: "price", label: rangeLabel("price") });
  return ranges;
};

/** The filter ids whose quick button stands in the row, so their chips are not repeated. */
export const quickFilterIds = (
  myTeamId: number | null,
  showPotential: boolean,
): ReadonlySet<FilterId> => {
  const ids: FilterId[] = ["lists.positionGroup", "ranges.age", "ranges.overall"];
  if (showPotential) ids.push(myTeamId === null ? "ranges.potential" : "ranges.peak");
  if (myTeamId !== null) ids.push("ranges.price", "myClub");
  return new Set(ids);
};

/** One quick filter: its pill button and the panel it opens while open. */
const QuickPop = (props: {
  readonly name: string;
  readonly selected: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onClose: () => void;
  readonly children: ReactNode;
}): JSX.Element => {
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  usePanelDismiss(props.open, root, button, props.onClose);
  const panel = usePanelPlace<HTMLDivElement>(props.open, button);
  return (
    <div ref={root} className="quick">
      <button
        ref={button}
        type="button"
        className={props.selected ? "pill on" : "pill"}
        aria-expanded={props.open}
        aria-controls={panelId}
        onClick={props.onToggle}
      >
        {props.name}
        <Icon name="down" size={12} />
      </button>
      {props.open ? (
        <div ref={panel} id={panelId} className="pop">
          {props.children}
        </div>
      ) : null}
    </div>
  );
};

type QuickControls = ReturnType<typeof controls>;
type QuickChildProps = {
  readonly quick: QuickProps;
  readonly controls: QuickControls;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onClose: () => void;
};

const QuickRange = (
  props: QuickChildProps & { readonly fieldKey: QuickRangeKey; readonly quickLabel: string },
): JSX.Element => {
  const { quick, fieldKey } = props;
  const range = quick.filters.ranges?.[fieldKey];
  const active = range?.min !== undefined || range?.max !== undefined;
  const label = FILTER_TEXT.rangePhrase(props.quickLabel, range);
  return (
    <QuickPop
      name={label}
      selected={active}
      open={props.open}
      onToggle={props.onToggle}
      onClose={props.onClose}
    >
      {props.controls.range(fieldKey)}
    </QuickPop>
  );
};

const QuickPosition = (props: QuickChildProps): JSX.Element => {
  const { quick } = props;
  const chosen = quick.filters.lists?.positionGroup ?? [];
  const short = POSITION_GROUPS.flatMap((group) =>
    chosen.includes(group) ? [POSITION_GROUP_SHORT[group]] : [],
  );
  const names = short.join(", ");
  const excluded = quick.filters.excludedLists?.positionGroup === true;
  const name =
    short.length === 0
      ? FILTER_TEXT.positionFilter
      : TEXT.chip(FILTER_TEXT.positionFilter, excluded ? TEXT.chipExcluded(names) : names);
  return (
    <QuickPop
      name={name}
      selected={chosen.length > 0}
      open={props.open}
      onToggle={props.onToggle}
      onClose={props.onClose}
    >
      {props.controls.list(
        "positionGroup",
        POSITION_GROUPS.map((group) => ({
          value: group,
          label: POSITION_GROUP_LABELS[group],
        })),
      )}
    </QuickPop>
  );
};

const MyClubToggle = ({
  quick,
  change,
}: {
  readonly quick: QuickProps;
  readonly change: Change;
}): JSX.Element => {
  const mine = quick.filters.myClub;
  const pressed = mine !== undefined;
  return (
    <button
      type="button"
      className={pressed ? "pill on" : "pill"}
      aria-pressed={pressed}
      onClick={() => change({ myClub: pressed ? undefined : "hide" })}
    >
      {mine === "only" ? FILTER_TEXT.onlyMyClub : FILTER_TEXT.withoutMyClub}
    </button>
  );
};

export const QuickFilters = (props: QuickProps): JSX.Element => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const close = useCallback(() => {
    setOpenKey(null);
  }, []);
  const toggle = (key: string) => () => {
    setOpenKey((current) => (current === key ? null : key));
  };
  const change: Change = (next) => {
    props.dispatch({ type: "filters-changed", filters: next });
  };
  const built = controls(props.filters, change, props.currency, props.eye);
  const shared = { quick: props, controls: built };
  return (
    <>
      <QuickPosition
        {...shared}
        open={openKey === "position"}
        onToggle={toggle("position")}
        onClose={close}
      />
      {quickRanges(props).map(({ key, label }) => (
        <QuickRange
          {...shared}
          key={key}
          fieldKey={key}
          quickLabel={label}
          open={openKey === key}
          onToggle={toggle(key)}
          onClose={close}
        />
      ))}
      {props.myTeamId === null ? null : <MyClubToggle quick={props} change={change} />}
    </>
  );
};
