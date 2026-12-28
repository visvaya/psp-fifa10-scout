// The card's folded sections in their order, with the open ones kept while moving between players.
import type { JSX } from "react";
import type { CurrencyCode } from "../data/career-save.ts";
import type { OfferContext } from "../logic/offer.ts";
import type { Player } from "../logic/players.ts";
import { CareerFacts } from "./card-career.tsx";
import { ChoiceRatings } from "./card-folds.tsx";
import { AttributeGroups, ContractFacts, ProfileFacts } from "./card-sections.tsx";
import type { CardSectionId } from "./card-sections.tsx";
import { FoldSection } from "./fold-section.tsx";
import { OfferFacts } from "./offer-facts.tsx";
import type { PositionNames } from "./position-name.tsx";
import { FILTER_SECTION_LABELS, TEXT } from "./text.ts";
import { HELP_TEXT } from "./text-help.ts";
import { OFFER_TEXT } from "./text-offer.ts";

const foldsFor =
  (
    openSections: ReadonlySet<CardSectionId>,
    onToggle: (id: CardSectionId, open: boolean) => void,
  ) =>
  (id: CardSectionId) => ({
    open: openSections.has(id),
    onToggle: (open: boolean) => {
      onToggle(id, open);
    },
  });

export const CardSections = (props: {
  readonly player: Player;
  readonly career: boolean;
  readonly currency: CurrencyCode | null;
  readonly offer: { readonly context: OfferContext; readonly currency: CurrencyCode } | null;
  readonly offerPlayer: Player;
  readonly showPotential: boolean;
  readonly names: PositionNames;
  readonly openSections: ReadonlySet<CardSectionId>;
  readonly onToggle: (id: CardSectionId, open: boolean) => void;
}): JSX.Element => {
  const { player, offerPlayer, currency, names, showPotential, offer } = props;
  const fold = foldsFor(props.openSections, props.onToggle);
  return (
    <div className="card-sections">
      <FoldSection id="contract" title={TEXT.card.contractSection} {...fold("contract")}>
        <ContractFacts player={player} currency={currency} />
      </FoldSection>
      {offer === null ? null : (
        <FoldSection
          id="offer-title"
          title={OFFER_TEXT.title}
          help={HELP_TEXT.offer}
          {...fold("offer")}
        >
          <OfferFacts
            key={player.id}
            player={offerPlayer}
            context={offer.context}
            currency={offer.currency}
          />
        </FoldSection>
      )}
      <FoldSection id="attributes" title={FILTER_SECTION_LABELS.attributes} {...fold("attributes")}>
        <AttributeGroups player={player} />
      </FoldSection>
      {props.career ? (
        <FoldSection
          id="season"
          title={TEXT.card.career}
          help={HELP_TEXT.career}
          {...fold("season")}
        >
          <CareerFacts player={player} today={offerPlayer} showPotential={showPotential} />
        </FoldSection>
      ) : null}
      <FoldSection id="profile" title={TEXT.card.profile} {...fold("profile")}>
        <ProfileFacts player={player} showPotential={showPotential} />
      </FoldSection>
      <FoldSection id="positions" title={TEXT.card.overallByGroup} {...fold("positions")}>
        <ChoiceRatings
          key={player.id}
          player={player}
          names={names}
          showPotential={showPotential}
        />
      </FoldSection>
    </div>
  );
};
