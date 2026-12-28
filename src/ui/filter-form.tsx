import { useMemo } from "react";
import type { Dispatch, JSX } from "react";
import type { CurrencyCode } from "../data/career-save.ts";
import { LIST_COLUMNS } from "../logic/columns.ts";
import { boundsOf } from "../logic/field-bounds.ts";

import type { FlagKey, ListKey, RangeKey } from "../logic/filter-players.ts";
import { activeFilters } from "../logic/filter-changes.ts";
import { SEASON_STAT_KEYS } from "../logic/season-stats.ts";
import type { Player } from "../logic/players.ts";
import { POSITION_GROUPS } from "../logic/positions.ts";
import type { SortKey } from "../logic/sort-players.ts";
import type { TieRule } from "../logic/best-peak.ts";
import { curveSparklines } from "../logic/curve-sparkline.ts";
import { facetOptions } from "../logic/facets.ts";
import type { FacetOption } from "../logic/facets.ts";
import type { Curves } from "../logic/overall-rating.ts";
import type { FilterId, ScoutAction, ScoutFilters } from "../logic/scout-state.ts";
import { styleChoices } from "./curve-sparkline.tsx";
import { CheckField, ChoiceField, FlagField, RangeField } from "./filter-fields.tsx";
import { CareerClubFields, OnListField } from "./filter-radio.tsx";
import type { Change } from "./filter-radio.tsx";
import { Section } from "./filter-section.tsx";
import { AttributeRanges } from "./filter-field-groups.tsx";
import { transferSection } from "./filter-transfer.tsx";
import { columnEye } from "./column-eye.tsx";
import type { Eye } from "./column-eye.tsx";
import { codeName } from "./text-code-names.ts";
import type { CodedKey } from "./text-code-names.ts";
import type { Choice } from "./filter-fields.tsx";
import { PortraitSwitches, PotentialSwitch, SigningSwitch } from "./filter-panel-controls.tsx";
import type { SigningState } from "../logic/signed-list.ts";
import type { Settings } from "./settings-actions.tsx";
import type { FilterSet } from "../logic/saved-filters.ts";
import { FilterSets } from "./filter-sets.tsx";
import { FIELD_HELP, HELP_TEXT } from "./text-help.ts";
import { PositionRatingField } from "./position-rating-field.tsx";
import { RoleFields } from "./role-fields.tsx";
import { TieOrderField } from "./tie-order-field.tsx";
import {
  FILTER_SECTION_LABELS,
  FLAG_LABELS,
  LIST_LABELS,
  POSITION_GROUP_LABELS,
  rangeLabel,
  TEXT,
} from "./text.ts";
import { CHARACTER_TRAITS, countIn, PLAY_TRAITS, SECTION_IDS } from "./filter-section-counts.ts";

interface FilterFormProps {
  readonly players: readonly Player[];
  readonly collator: Intl.Collator;
  /** A position's name to choose it by, in the chosen language (positionNameIn). */
  readonly positionName: (code: number) => string;
  readonly filters: ScoutFilters;
  readonly myTeamId: number | null;
  /** The loaded game's development curves, drawn beside the styles. */
  readonly curves: Curves;
  readonly showPotential: boolean;
  /** The settings "Cofnij" and "Resetuj" act on. */
  readonly settings: Settings;
  /** The currency money shows in, named with the price and the wage; null without a career. */
  readonly currency: CurrencyCode | null;
  /** The columns the list shows: each filter's eye is open while its column is among them. */
  readonly columns: readonly SortKey[];
  /** The columns shown without the user's choice, which an eye's change that agrees with it undoes. */
  readonly automaticColumns: readonly SortKey[];
  /** The order of the rules that break a best peak tie. */
  readonly tieOrder: readonly TieRule[];
  /** The switch to values after signing and the state of its list; shown with a career only. */
  readonly signing: SigningState;
  /** The named filter sets shown under the panel's switches. */
  readonly sets: readonly FilterSet[];
  readonly dispatch: Dispatch<ScoutAction>;
}

const facetChoices = (options: readonly FacetOption[]): readonly Choice<number>[] =>
  options.map((option) => ({ value: option.id, label: option.name }));

const codeChoices = (codes: readonly number[], key: CodedKey): readonly Choice<number>[] =>
  codes.map((code) => ({ value: code, label: codeName(key, code) }));

/** Ranges of large amounts, typed with grouped digits. */
const GROUPED_RANGES: ReadonlySet<RangeKey> = new Set(["price", "wage", "transferWage"]);

/** Builders for one control of each kind, bound to the current filters. */
export const controls = (
  filters: ScoutFilters,
  change: Change,
  currency: CurrencyCode | null,
  eye: Eye,
) => ({
  range: (key: RangeKey) => (
    <RangeField
      key={key}
      label={TEXT.withCurrency(key, rangeLabel(key), currency)}
      range={filters.ranges?.[key]}
      grouped={GROUPED_RANGES.has(key)}
      decimal={key === "form" || key === "clubStars"}
      bounds={boundsOf(key)}
      help={FIELD_HELP[key]}
      column={eye(key)}
      onChange={(range) => {
        change({ ranges: { ...filters.ranges, [key]: range } });
      }}
    />
  ),
  list: <K extends ListKey>(key: K, choices: readonly Choice<NonNullable<Player[K]>>[]) => (
    <ChoiceField
      label={LIST_LABELS[key]}
      choices={choices}
      chosen={filters.lists?.[key]}
      onChange={(chosen) => {
        change({ lists: { ...filters.lists, [key]: chosen } });
      }}
      help={FIELD_HELP[key]}
      column={eye(LIST_COLUMNS[key])}
      excluded={filters.excludedLists?.[key] === true}
      onExcludedChange={(excluded) => {
        change({ excludedLists: { ...filters.excludedLists, [key]: excluded } });
      }}
    />
  ),
  flag: (key: FlagKey) => (
    <FlagField
      key={key}
      label={FLAG_LABELS[key]}
      help={FIELD_HELP[key]}
      wanted={filters.flags?.[key]}
      onChange={(wanted) => {
        change({ flags: { ...filters.flags, [key]: wanted } });
      }}
      column={eye(key)}
    />
  ),
});

export type Kit = ReturnType<typeof controls> & {
  readonly filters: ScoutFilters;
  readonly change: Change;
  readonly facets: ReturnType<typeof facetOptions>;
  readonly eye: Eye;
  readonly positionName: (code: number) => string;
  readonly sparkline: ReturnType<typeof curveSparklines>;
  readonly tieOrder: readonly TieRule[];
  readonly dispatch: Dispatch<ScoutAction>;
};

/**
 * The peak OVR, with the choice of counting it at the best position and the order of the rules that
 * break a tie there, and the growth left to it.
 */
const peakFields = ({ filters, change, range, tieOrder, dispatch }: Kit) => [
  range("peak"),
  <CheckField
    key="peakAtBest"
    label={TEXT.peakAtBest}
    checked={filters.peakAtBest === true}
    help={HELP_TEXT.peakAtBest}
    onChange={(peakAtBest) => {
      change({ peakAtBest });
    }}
  />,
  <TieOrderField key="tieOrder" order={tieOrder} dispatch={dispatch} />,
  range("peakGain"),
];

/** career: without a career there is no game shortlist. */
const basicSection = (kit: Kit, career: boolean, count: number) => {
  const { filters, change, facets, range, list, positionName } = kit;
  return (
    <Section title={FILTER_SECTION_LABELS.basic} initiallyOpen count={count}>
      <label className="field">
        <span>{TEXT.text}</span>
        <input
          type="search"
          value={filters.text ?? ""}
          onChange={(event) => {
            change({ text: event.currentTarget.value });
          }}
        />
      </label>
      {list(
        "positionGroup",
        POSITION_GROUPS.map((group) => ({ value: group, label: POSITION_GROUP_LABELS[group] })),
      )}
      {list(
        "positionCode",
        facets.codes.positionCode.map((code) => ({ value: code, label: positionName(code) })),
      )}
      {list("preferredFoot", [
        { value: "left", label: TEXT.card.left },
        { value: "right", label: TEXT.card.right },
      ])}
      {range("weakFoot")}
      {range("age")}
      {range("overall")}
      <OnListField filters={filters} change={change} career={career} />
    </Section>
  );
};

/**
 * What the forecast is about, in one place (owner, 2026-11-14): the rating at a position, the potential
 * and the peak, and what drives the development. career: the peak OVR exists only with a career save.
 */
const developmentSection = (kit: Kit, showPotential: boolean, career: boolean, count: number) => {
  const { filters, change, facets, range, list, positionName, eye, sparkline } = kit;
  return (
    <Section title={FILTER_SECTION_LABELS.development} initiallyOpen count={count}>
      <PositionRatingField
        rating={filters.positionRating}
        positionName={positionName}
        peakShown={showPotential && career}
        eye={eye}
        change={change}
      />
      {showPotential
        ? [range("potential"), range("growth"), ...(career ? peakFields(kit) : [])]
        : null}
      {list("developmentType", codeChoices(facets.codes.developmentType, "developmentType"))}
      {list("developmentStyle", styleChoices(facets.codes.developmentStyle, sparkline))}
      {range("learningSpeed")}
    </Section>
  );
};

const physiqueSection = ({ facets, range, list }: Kit, count: number) => (
  <Section title={FILTER_SECTION_LABELS.physique} count={count}>
    {range("height")}
    {range("weight")}
    {list("bodyType", codeChoices(facets.codes.bodyType, "bodyType"))}
  </Section>
);

const characterSection = ({ range, flag }: Kit, count: number) => (
  <Section title={FILTER_SECTION_LABELS.character} count={count}>
    {CHARACTER_TRAITS.map(flag)}
    {range("internationalReputation")}
    {range("retirementAge")}
    {flag("retiring")}
  </Section>
);

const clubSection = (
  { filters, change, facets, range, list, flag }: Kit,
  career: boolean,
  count: number,
) => (
  <Section title={FILTER_SECTION_LABELS.club} count={count}>
    {list("leagueId", facetChoices(facets.leagues))}
    {list("clubId", facetChoices(facets.clubs))}
    {list("nationalityId", facetChoices(facets.nationalities))}
    {(["clubRating", "clubStars", "leaguePrestige", "clubPrestige"] as const).map(range)}
    {flag("nationalTeam")}
    {career ? <CareerClubFields filters={filters} change={change} /> : null}
  </Section>
);

const seasonSection = ({ range, ...kit }: Kit, showPotential: boolean, count: number) => (
  <Section title={FILTER_SECTION_LABELS.season} count={count}>
    <RoleFields {...kit} showPotential={showPotential} />
    {range("form")}
    {range("morale")}
    {SEASON_STAT_KEYS.map((key) => range(key))}
    {range("injuryDays")}
    {range("levelUpXp")}
    {range("levelUpPoints")}
  </Section>
);

const attributeSection = ({ filters, change, eye }: Kit, count: number) => (
  <Section title={FILTER_SECTION_LABELS.attributes} count={count}>
    <AttributeRanges
      ranges={filters.ranges}
      eye={eye}
      onChange={(name, next) => {
        change({ ranges: { ...filters.ranges, [name]: next } });
      }}
    />
  </Section>
);

const FormSections = (props: {
  readonly kit: Kit;
  readonly showPotential: boolean;
  readonly career: boolean;
  readonly afterSigning: boolean;
  readonly active: readonly FilterId[];
}): JSX.Element => {
  const { kit, showPotential, career, afterSigning, active } = props;
  return (
    <>
      {basicSection(kit, career, countIn(active, SECTION_IDS.basic))}
      {developmentSection(kit, showPotential, career, countIn(active, SECTION_IDS.development))}
      {physiqueSection(kit, countIn(active, SECTION_IDS.physique))}
      {attributeSection(kit, countIn(active, SECTION_IDS.attributes))}
      <Section
        title={FILTER_SECTION_LABELS.traits}
        help={TEXT.traitsNote}
        count={countIn(active, SECTION_IDS.traits)}
      >
        {PLAY_TRAITS.map(kit.flag)}
      </Section>
      {characterSection(kit, countIn(active, SECTION_IDS.character))}
      {clubSection(kit, career, countIn(active, SECTION_IDS.club))}
      {transferSection(kit, career, afterSigning, countIn(active, SECTION_IDS.transfer))}
      {career ? seasonSection(kit, showPotential, countIn(active, SECTION_IDS.season)) : null}
    </>
  );
};

export const FilterForm = ({
  players,
  collator,
  positionName,
  filters,
  myTeamId,
  curves,
  showPotential,
  settings,
  currency,
  columns,
  automaticColumns,
  tieOrder,
  signing,
  sets,
  dispatch,
}: FilterFormProps): JSX.Element => {
  const facets = useMemo(
    () => facetOptions(players, filters, collator),
    [players, filters, collator],
  );
  const sparkline = useMemo(() => curveSparklines(curves), [curves]);
  const change: Change = (next) => {
    dispatch({ type: "filters-changed", filters: next });
  };
  const eye = columnEye(columns, automaticColumns, dispatch);
  const kit: Kit = {
    ...controls(filters, change, currency, eye),
    filters,
    change,
    facets,
    eye,
    positionName,
    sparkline,
    tieOrder,
    dispatch,
  };
  const career = myTeamId !== null;
  return (
    <form className="filter-form" onSubmit={(event) => event.preventDefault()}>
      <PotentialSwitch shown={showPotential} dispatch={dispatch} />
      <PortraitSwitches settings={settings} dispatch={dispatch} />
      {career ? (
        <SigningSwitch signing={signing} showPotential={showPotential} dispatch={dispatch} />
      ) : null}
      <FilterSets sets={sets} dispatch={dispatch} />
      <FormSections
        kit={kit}
        showPotential={showPotential}
        career={career}
        afterSigning={signing.afterSigning === true}
        active={activeFilters(filters, myTeamId !== null)}
      />
    </form>
  );
};
