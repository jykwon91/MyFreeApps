import PreBisCrafted from "@/games/wow-forever/components/preBis/PreBisCrafted";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import PreBisQuestSteps from "@/games/wow-forever/components/preBis/PreBisQuestSteps";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { bossWayText, containerWayText, dropWayText, questWayText, reputationWayText, vendorWayText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PreBisWay } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";

interface PreBisWayLineProps {
  way: PreBisWay;
  plan: PreBisPlan;
  /** The item this gets, and whether another player can sell it to you. */
  itemId: number;
  buyable: boolean;
}

/** One way to get an item, in full. */
export default function PreBisWayLine({ way, plan, itemId, buyable }: PreBisWayLineProps) {
  if (way.kind === "boss") {
    return (
      <p>
        {bossWayText(way)} <PreBisMapLink spot={way.instance.entrance} /> <ProvenanceBadge {...PRE_BIS_PROOF.bossDrop} />
      </p>
    );
  }
  if (way.kind === "quest") {
    const steps = plan.chains.get(way.questId);
    return (
      <div className="space-y-1">
        <p>
          {questWayText(way, steps?.length)} <ProvenanceBadge {...way.reward} />
        </p>
        {steps ? <PreBisQuestSteps steps={steps} /> : null}
        {!way.hasPage ? <p>{PRE_BIS_COPY.questNotListed}</p> : null}
        {way.hasPage && !steps ? <p>{PRE_BIS_COPY.questNoSteps}</p> : null}
      </div>
    );
  }
  if (way.kind === "crafted") {
    const pattern = plan.patterns.get(itemId) ?? null;
    return (
      <PreBisCrafted
        craft={way.craft}
        buyableId={buyable ? itemId : null}
        pattern={pattern}
        patternSources={
          pattern ? (
            <div className="space-y-1 border-l pl-3">
              <p>{PRE_BIS_COPY.gettingRecipe}</p>
              {pattern.ways.length === 0 ? <p>{PRE_BIS_COPY.recipeSourceUnknown}</p> : null}
              {pattern.ways.map((from, index) => (
                <PreBisWayLine key={`${from.kind}-${index}`} way={from} plan={plan} itemId={pattern.itemId} buyable />
              ))}
            </div>
          ) : null
        }
      />
    );
  }
  if (way.kind === "vendor") {
    return (
      <p>
        {vendorWayText(way)} <PreBisMapLink spot={way.spot} /> <ProvenanceBadge {...PRE_BIS_PROOF.vendor} />
      </p>
    );
  }
  if (way.kind === "reputation") {
    return (
      <p>
        {reputationWayText(way)} <ProvenanceBadge {...PRE_BIS_PROOF.standing} /> {way.vendors.length === 0 ? PRE_BIS_COPY.vendorMissing : null}
        {way.vendors.map((v) => (
          <span key={v.name}>
            {v.name} <PreBisMapLink spot={v.spot} />{" "}
          </span>
        ))}
        {way.vendors.length > 0 ? <ProvenanceBadge {...PRE_BIS_PROOF.vendor} /> : null}
      </p>
    );
  }
  if (way.kind === "drop") {
    return (
      <p>
        {dropWayText(way)} {way.spot ? <PreBisMapLink spot={way.spot} /> : null} <ProvenanceBadge {...PRE_BIS_PROOF.worldDrop} />
      </p>
    );
  }
  return (
    <p>
      {containerWayText(way)} <ProvenanceBadge {...PRE_BIS_PROOF.container} />
    </p>
  );
}
