import { Fragment } from "react";
import type { ChangeEvent, Dispatch, JSX, ReactNode } from "react";
import { isCurrencyCode } from "../data/career-save.ts";
import { languageLabel } from "../logic/game-names.ts";
import type { LoadStage } from "../logic/load-scout.ts";
import { listedCount } from "../logic/effective-filters.ts";
import { isRestoring } from "../logic/scout-state.ts";
import type { ScoutAction, ScoutState } from "../logic/scout-state.ts";
import { About } from "./about.tsx";
import type { SaveFileName } from "./download-save.ts";
import { FieldHelp } from "./field-help.tsx";
import { Icon } from "./icon.tsx";
import { MessageBox } from "./message-box.tsx";
import { SaveActions } from "./save-actions.tsx";
import { SaveRepair } from "./save-repair.tsx";
import { StepSelect } from "./step-select.tsx";
import { TEXT } from "./text.ts";
import { LOAD_TEXT } from "./text-loading.ts";

interface StartScreenProps {
  readonly state: ScoutState;
  /** The store and worker are open; picks before that would be lost. */
  readonly ready: boolean;
  /** The game language whose names show, null for the fifa.db names. */
  readonly language: string | null;
  readonly onGame: (file: File) => void;
  readonly onSave: (files: readonly File[]) => void;
  readonly onForgetSave: () => void;
  readonly onDownloadSave: (name: SaveFileName) => void;
  readonly onRepair: (playerId: number | null) => void;
  readonly onLocale: (files: readonly File[]) => void;
  readonly dispatch: Dispatch<ScoutAction>;
  /** The app is stored for offline use, or will be: false after a failed registration. */
  readonly offline: boolean;
}

/** A card's title, with its optional note and the details behind a "?" when it has any. */
const StepHeading = (props: {
  readonly title: string;
  readonly note?: string;
  readonly details?: string;
}): JSX.Element => (
  <div className="heading-help">
    <h3>
      {props.title}
      {props.note === undefined ? null : (
        <>
          {" "}
          <span className="muted">{props.note}</span>
        </>
      )}
    </h3>
    {props.details === undefined ? null : <FieldHelp label={props.title} text={props.details} />}
  </div>
);

interface FilePickerProps {
  readonly stage: LoadStage;
  readonly label: string;
  readonly state: ScoutState;
  readonly ready: boolean;
  readonly multiple: boolean;
  readonly accept?: string;
  /** The main action of the view, on a first run. */
  readonly primary?: boolean;
  readonly after?: ReactNode;
  readonly onFiles: (files: readonly File[]) => void;
  /** What to pick and where it is: in sight, under the input. */
  readonly help: ReactNode;
}

/** The file input of a card: hidden and focusable, its label is the button; errors sit right under it. */
const FilePicker = (props: FilePickerProps): JSX.Element => {
  const { stage, state } = props;
  const failed = state.error?.stage === stage ? state.error : null;
  const describedBy = failed === null ? `${stage}-help` : `${stage}-help ${stage}-error`;
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    // Picking the same file again must fire change again.
    input.value = "";
    props.onFiles(files);
  };
  return (
    <>
      <input
        className="visually-hidden"
        id={`${stage}-file`}
        type="file"
        multiple={props.multiple}
        accept={props.accept}
        disabled={!props.ready}
        aria-describedby={describedBy}
        aria-invalid={failed !== null}
        onChange={onChange}
      />
      <label
        className={`button file-label${props.primary === true ? " primary" : ""}`}
        htmlFor={`${stage}-file`}
      >
        {props.label}
      </label>
      {failed === null ? null : (
        <MessageBox
          id={`${stage}-error`}
          kind={failed.kind === "save-mismatch" ? "warn" : "bad"}
          role="alert"
        >
          <p>{LOAD_TEXT.error(failed)}</p>
        </MessageBox>
      )}
      {props.after}
      <div id={`${stage}-help`} className="help">
        {props.help}
      </div>
    </>
  );
};

const GameStep = (props: Pick<StartScreenProps, "state" | "ready" | "onGame">): JSX.Element => {
  const { state } = props;
  const { players } = state;
  return (
    <div className="step">
      <StepHeading title={TEXT.gameStep} />
      {players === null ? (
        <p className="muted">{TEXT.noData}</p>
      ) : (
        <p className="state">
          <Icon name="done" size={20} />
          {TEXT.gameLoaded(state.gameName)}
        </p>
      )}
      <FilePicker
        stage="game"
        state={state}
        ready={props.ready}
        multiple={false}
        accept=".iso,.db"
        primary={players === null}
        label={TEXT.gameInput}
        onFiles={([file]) => {
          if (file !== undefined) props.onGame(file);
        }}
        help={
          <>
            {players === null ? null : <p>{TEXT.gameStored}</p>}
            <p>{TEXT.gameHelpPhone}</p>
            <p>{TEXT.gameHelpPc}</p>
          </>
        }
      />
    </div>
  );
};

/** The career save: what it holds once loaded, its downloads and how to forget it, also one no game uses. */
const SaveStep = (
  props: Pick<
    StartScreenProps,
    "state" | "ready" | "onSave" | "onForgetSave" | "onDownloadSave" | "onRepair"
  >,
): JSX.Element => {
  const { state } = props;
  const { career, players, loading, unusedSave } = state;
  const actions = career !== null || (unusedSave && loading === null);
  return (
    <div className="step">
      <StepHeading title={TEXT.saveStep} note={TEXT.saveOptional} details={TEXT.saveFolders} />
      {unusedSave && players === null ? (
        <span aria-hidden="true">
          <MessageBox kind="neutral" icon="files" inline>
            <span>{TEXT.saveWaits}</span>
          </MessageBox>
        </span>
      ) : null}
      {career === null ? null : (
        <p className="state">
          <Icon name="done" size={20} />
          {TEXT.careerLoaded(career)}
        </p>
      )}
      <FilePicker
        stage="save"
        state={state}
        ready={props.ready}
        multiple
        label={TEXT.saveInput}
        onFiles={props.onSave}
        after={
          actions ? (
            <SaveActions
              state={state}
              onForgetSave={props.onForgetSave}
              onDownloadSave={props.onDownloadSave}
            />
          ) : null
        }
        help={<p>{TEXT.saveHelp}</p>}
      />
      <SaveRepair state={state} onRepair={props.onRepair} />
    </div>
  );
};

const LanguageField = (
  props: Pick<StartScreenProps, "state" | "language" | "dispatch">,
): JSX.Element => (
  <StepSelect
    id="game-language"
    label={TEXT.languageSelect}
    help={TEXT.languageHelp}
    describedBy="locale-help"
    value={props.language ?? ""}
    options={[
      ["", TEXT.languageFromDb],
      ...Object.keys(props.state.languages)
        .sort()
        .map((code) => [code, languageLabel(code)] as const),
    ]}
    onChoice={(chosen) => {
      props.dispatch({ type: "language-chosen", language: chosen === "" ? null : chosen });
    }}
  />
);

const CurrencyField = (props: Pick<StartScreenProps, "state" | "dispatch">): JSX.Element | null => {
  const { career } = props.state;
  if (career === null) return null;
  return (
    <StepSelect
      id="currency"
      label={TEXT.currencySelect}
      help={TEXT.currencyHelp}
      value={props.state.currency === undefined ? "" : String(props.state.currency)}
      options={[
        ["", TEXT.currencyFromCareer(career.currency)],
        ...TEXT.currencies.map(([code, label]) => [String(code), label] as const),
      ]}
      onChoice={(chosen) => {
        const code = Number(chosen);
        const currency = chosen === "" ? null : code;
        if (currency === null || isCurrencyCode(currency))
          props.dispatch({ type: "currency-chosen", currency });
      }}
    />
  );
};

/** The language and the currency, the latter only with a career; the locale files sit with their language. */
const LanguageStep = (
  props: Pick<StartScreenProps, "state" | "ready" | "language" | "onLocale" | "dispatch">,
): JSX.Element => (
  <div className="step">
    <h3>{TEXT.languageStep}</h3>
    <LanguageField state={props.state} language={props.language} dispatch={props.dispatch} />
    <FilePicker
      stage="locale"
      state={props.state}
      ready={props.ready}
      multiple
      accept=".loc,.idx"
      label={TEXT.localeInput}
      onFiles={props.onLocale}
      help={<p>{TEXT.localeHelp}</p>}
    />
    <CurrencyField state={props.state} dispatch={props.dispatch} />
  </div>
);

/** Stands in for the list while the stored game loads: rows shaped like the player rows. */
const ListSkeleton = (): JSX.Element => (
  <ol className="player-rows" aria-hidden="true">
    {Array.from({ length: SKELETON_ROWS }, (_, row) => (
      <li key={row} className="player-row">
        <span className="skeleton skeleton-line" />
        <span className="skeleton skeleton-rating" />
      </li>
    ))}
  </ol>
);

const SKELETON_ROWS = 6;

/** A picked game stays on the start screen, so a save or a language can follow; this opens the list. */
const ShowPlayers = ({
  count,
  dispatch,
}: {
  readonly count: number;
  readonly dispatch: Dispatch<ScoutAction>;
}): JSX.Element => (
  <button
    type="button"
    className="button primary"
    onClick={() => {
      dispatch({ type: "view-changed", view: "list" });
    }}
  >
    {TEXT.showPlayers(count)}
  </button>
);

/** The one status output of the view, always mounted: preparing, a load's phase or a waiting save. */
const StartStatus = ({ state, ready }: Pick<StartScreenProps, "state" | "ready">): JSX.Element => {
  const { loading, players, unusedSave } = state;
  const phase = loading === null ? null : LOAD_TEXT.phase(loading.phase);
  if (phase !== null)
    return (
      <output className="status step">
        {phase}
        <progress className="progress" aria-hidden="true" aria-label={phase} />
      </output>
    );
  if (!ready) return <output className="status">{TEXT.preparing}</output>;
  const waiting = unusedSave && players === null;
  return (
    <output className={waiting ? "status visually-hidden" : "status"}>
      {waiting ? TEXT.saveWaits : null}
    </output>
  );
};

export const StartScreen = (props: StartScreenProps): JSX.Element => {
  const { state, ready, dispatch } = props;
  const { players, loading } = state;
  const restoring = isRestoring(state) && loading !== null;
  return (
    <div className="start">
      {restoring ? null : (
        <div key="head" className="files-head">
          <div>
            <h2 id="start-title" className="view-heading" tabIndex={-1}>
              {players === null ? TEXT.startHeading : TEXT.showFiles}
            </h2>
            <p className="muted">{TEXT.startIntro}</p>
          </div>
          {/* Hidden while another game loads: the count and the list would be the previous game's. */}
          {players === null || loading !== null ? null : (
            <ShowPlayers count={listedCount(state)} dispatch={dispatch} />
          )}
        </div>
      )}
      <StartStatus key="status" state={state} ready={ready} />
      {restoring ? (
        <ListSkeleton key="skeleton" />
      ) : (
        <Fragment key="files">
          <div className="files-grid">
            <GameStep state={state} ready={ready} onGame={props.onGame} />
            <SaveStep {...props} />
            {players === null ? null : <LanguageStep {...props} />}
            <section className="step install-help" aria-labelledby="app-title">
              <h3 id="app-title">{TEXT.appStep}</h3>
              <h4>{TEXT.installHeading}</h4>
              <p className="help">
                {props.offline ? `${TEXT.installOffline} ${TEXT.installSteps}` : TEXT.installSteps}
              </p>
            </section>
          </div>
          <About />
        </Fragment>
      )}
    </div>
  );
};
