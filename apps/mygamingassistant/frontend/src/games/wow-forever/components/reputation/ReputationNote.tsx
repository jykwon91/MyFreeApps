import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { NO_SOURCE_VENDOR_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/** Where the list comes from, and how the "good for you" tags are decided. */
export default function ReputationNote() {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="reputation-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">Where this list comes from</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          Which items need a standing, which standing, their price and what a recipe teaches come from the WoW Forever game
          files <ProvenanceBadge provenance={PROVENANCE.client} />. Who sells them has no table in those files{" "}
          <ProvenanceBadge {...NO_SOURCE_VENDOR_TAG} />; where they are and how to earn each reputation come from Classic
          data <ProvenanceBadge provenance={PROVENANCE.classic} />. Forever may have moved a vendor or changed a quest. Factions new in Forever have no Classic data, so those parts are marked as not known.
        </p>
        <p>
          The tag says who a reward is for: your class (it can wear it and it has stats your class wants), one of your
          professions (its recipes, or items that need it), anyone (bags, potions, tabards, quest items), or not for
          you. Rewards only the other side can earn are left out.
        </p>
        <p>Prices are the list price in the game files.</p>
      </div>
    </details>
  );
}
