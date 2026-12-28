// The repair of a career save whose season end loops: pick a squad player to have his contract shortened
// to the season's end, then download the repaired DATA.BIN and PARAM.SFO and read how to put them back.
import type { JSX } from "react";
import type { SaveFiles } from "../logic/load-scout.ts";
import { nameCollator } from "../logic/player-names.ts";
import type { Player } from "../logic/players.ts";
import type { ScoutState } from "../logic/scout-state.ts";
import { blobs, downloadSaveFile, SAVE_FILE_NAMES } from "./download-save.ts";
import { Icon } from "./icon.tsx";
import { MessageBox } from "./message-box.tsx";
import { StepSelect } from "./step-select.tsx";
import { REPAIR_TEXT } from "./text-repair.ts";

interface SaveRepairProps {
  readonly state: ScoutState;
  readonly onRepair: (playerId: number | null) => void;
}

const candidatesOf = (
  players: readonly Player[] | null,
  ids: readonly number[],
): readonly Player[] => {
  const byId = new Map((players ?? []).map((player) => [player.id, player] as const));
  const collator = nameCollator();
  return ids
    .flatMap((id) => {
      const player = byId.get(id);
      return player === undefined ? [] : [player];
    })
    .sort((one, other) => one.overall - other.overall || collator.compare(one.name, other.name));
};

/** The repair's state as an always-present status, announced; a failure is an alert instead. */
const RepairStatus = ({
  repair,
  players,
  seasonEndYear,
}: {
  readonly repair: ScoutState["repair"];
  readonly players: readonly Player[] | null;
  readonly seasonEndYear: number;
}): JSX.Element => {
  const ready = repair?.status === "ready" ? repair : null;
  const player = ready === null ? undefined : players?.find((each) => each.id === ready.playerId);
  return (
    <>
      {repair?.status === "failed" ? (
        <MessageBox kind="bad" role="alert">
          <p>{REPAIR_TEXT.failed}</p>
        </MessageBox>
      ) : null}
      <output className={ready === null ? "status" : "status state"}>
        {repair?.status === "building" ? REPAIR_TEXT.building : null}
        {ready === null ? null : (
          <>
            <Icon name="done" size={20} />
            {REPAIR_TEXT.ready(player?.name ?? "", seasonEndYear)}
          </>
        )}
      </output>
    </>
  );
};

/** The ready save's downloads, instructions and questions. */
const RepairReady = ({ save }: { readonly save: SaveFiles<Uint8Array> }): JSX.Element => (
  <>
    {SAVE_FILE_NAMES.map((name) => (
      <button
        key={name}
        type="button"
        className="button primary"
        onClick={() => {
          downloadSaveFile(blobs(save), name);
        }}
      >
        {REPAIR_TEXT.download(name)}
      </button>
    ))}
    <h5>{REPAIR_TEXT.howTitle}</h5>
    <ol>
      {REPAIR_TEXT.steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
    <details>
      <summary>{REPAIR_TEXT.questionsTitle}</summary>
      <dl>
        {REPAIR_TEXT.questions.map(({ question, answer }) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
    </details>
  </>
);

export const SaveRepair = ({ state, onRepair }: SaveRepairProps): JSX.Element | null => {
  const { career, loading, players, repair } = state;
  if (career === null || career.stuckSeason === null || loading !== null) return null;
  const { playerIds } = career.stuckSeason;
  const ready = repair?.status === "ready" ? repair.save : null;
  return (
    <section className="save-repair" aria-labelledby="repair-title">
      <MessageBox kind="warn">
        <h4 id="repair-title">{REPAIR_TEXT.heading}</h4>
        <p>{REPAIR_TEXT.explanation}</p>
        {playerIds.length === 0 ? (
          <p>{REPAIR_TEXT.noCandidate}</p>
        ) : (
          <StepSelect
            id="repair-player"
            label={REPAIR_TEXT.selectLabel}
            value={repair === null ? "" : String(repair.playerId)}
            options={[
              ["", REPAIR_TEXT.choosePlayer],
              ...candidatesOf(players, playerIds).map(
                (player) => [String(player.id), REPAIR_TEXT.option(player)] as const,
              ),
            ]}
            onChoice={(chosen) => {
              onRepair(chosen === "" ? null : Number(chosen));
            }}
          />
        )}
        <RepairStatus
          repair={repair}
          players={players}
          seasonEndYear={career.offer.seasonEndYear}
        />
        {ready === null ? null : <RepairReady save={ready} />}
      </MessageBox>
    </section>
  );
};
