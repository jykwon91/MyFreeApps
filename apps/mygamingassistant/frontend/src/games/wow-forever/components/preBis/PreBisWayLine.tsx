import PreBisCrafted from "@/games/wow-forever/components/preBis/PreBisCrafted";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import PreBisQuestSteps from "@/games/wow-forever/components/preBis/PreBisQuestSteps";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { chanceText } from "@mygamingassistant/api-client/wow/lib/preBis/chanceText";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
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
        {way.raid ? "Raid drop: " : "Drops from "}
        {way.mob} in {way.instance.name}, {chanceText(way.chance)} per kill. <PreBisMapLink spot={way.instance.entrance} /> <ProvenanceBadge {...PRE_BIS_PROOF.bossDrop} />
      </p>
    );
  }
  if (way.kind === "quest") {
    const steps = plan.chains.get(way.questId);
    return (
      <div className="space-y-1">
        <p>
          Quest reward{way.raid ? " (needs a raid)" : ""}: {way.title} (level {way.minLevel} to pick up)
          {steps && steps.length > 1 ? `, ${steps.length} quests in the chain` : ""} <ProvenanceBadge {...way.reward} />
        </p>
        {steps ? <PreBisQuestSteps steps={steps} /> : null}
        {!way.hasPage ? <p>The Forever client doesn&apos;t list this quest, so don&apos;t count on it.</p> : null}
        {way.hasPage && !steps ? <p>No steps for this quest in the data.</p> : null}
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
              <p>Getting the recipe:</p>
              {pattern.ways.length === 0 ? <p>Where it comes from isn&apos;t known yet.</p> : null}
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
        Sold by {way.vendor}. <PreBisMapLink spot={way.spot} /> <ProvenanceBadge {...PRE_BIS_PROOF.vendor} />
      </p>
    );
  }
  if (way.kind === "reputation") {
    return (
      <p>
        Reputation: {way.rank} with {way.faction}
        {way.price !== null ? `, ${formatCost(way.price)}` : ""}. <ProvenanceBadge {...PRE_BIS_PROOF.standing} /> {way.vendors.length === 0 ? "Vendor not in the data yet." : null}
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
    let from = way.zones.length ? `: ${way.zones.join(", ")}` : "";
    if (way.mob) from = `: best from ${way.mob} (${chanceText(way.chance ?? 0)} per kill)`;
    return (
      <p>
        {way.raid ? "World boss drop (needs a raid)" : "Open-world drop"}, levels {way.levels[0]}-{way.levels[1]}
        {from}. {way.spot ? <PreBisMapLink spot={way.spot} /> : null} <ProvenanceBadge {...PRE_BIS_PROOF.worldDrop} />
      </p>
    );
  }
  return (
    <p>
      Found in {way.names.join(", ")}. <ProvenanceBadge {...PRE_BIS_PROOF.container} />
    </p>
  );
}
