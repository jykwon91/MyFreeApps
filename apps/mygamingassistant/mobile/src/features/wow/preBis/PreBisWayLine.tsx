import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { bossWayText, containerWayText, dropWayText, questWayText, reputationWayText, vendorWayText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PreBisWay } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import PreBisCrafted from "./PreBisCrafted";
import PreBisFact from "./PreBisFact";
import PreBisPlace from "./PreBisPlace";
import PreBisQuestSteps from "./PreBisQuestSteps";

interface PreBisWayLineProps {
  way: PreBisWay;
  plan: PreBisPlan;
  /** The item this gets, and whether another player can sell it to you. */
  itemId: number;
  buyable: boolean;
}

/** One way to get an item, in full. */
export default function PreBisWayLine({ way, plan, itemId, buyable }: PreBisWayLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  if (way.kind === "boss") {
    return (
      <PreBisFact tags={[PRE_BIS_PROOF.bossDrop]} text={bossWayText(way)}>
        <PreBisPlace spot={way.instance.entrance} />
      </PreBisFact>
    );
  }
  if (way.kind === "quest") {
    const steps = plan.chains.get(way.questId);
    return (
      <View style={{ gap: spacing.sm }}>
        <PreBisFact tags={[way.reward]} text={questWayText(way, steps?.length)} />
        {steps ? <PreBisQuestSteps steps={steps} /> : null}
        {!way.hasPage ? <Text style={body}>{PRE_BIS_COPY.questNotListed}</Text> : null}
        {way.hasPage && !steps ? <Text style={body}>{PRE_BIS_COPY.questNoSteps}</Text> : null}
      </View>
    );
  }
  if (way.kind === "crafted") {
    const pattern = plan.patterns.get(itemId) ?? null;
    return (
      <PreBisCrafted
        buyableId={buyable ? itemId : null}
        craft={way.craft}
        pattern={pattern}
        patternSources={
          pattern ? (
            <View style={{ gap: spacing.sm, paddingLeft: spacing.md, borderLeftWidth: 1, borderColor: colors.border }}>
              <Text style={body}>{PRE_BIS_COPY.gettingRecipe}</Text>
              {pattern.ways.length === 0 ? <Text style={body}>{PRE_BIS_COPY.recipeSourceUnknown}</Text> : null}
              {pattern.ways.map((from, index) => (
                <PreBisWayLine buyable itemId={pattern.itemId} key={`${from.kind}-${index}`} plan={plan} way={from} />
              ))}
            </View>
          ) : null
        }
      />
    );
  }
  if (way.kind === "vendor") {
    return (
      <PreBisFact tags={[PRE_BIS_PROOF.vendor]} text={vendorWayText(way)}>
        <PreBisPlace spot={way.spot} />
      </PreBisFact>
    );
  }
  if (way.kind === "reputation") {
    return (
      <PreBisFact tags={[PRE_BIS_PROOF.standing, ...(way.vendors.length > 0 ? [PRE_BIS_PROOF.vendor] : [])]} text={`${reputationWayText(way)}${way.vendors.length === 0 ? ` ${PRE_BIS_COPY.vendorMissing}` : ""}`}>
        {way.vendors.map((vendor) => (
          <View key={vendor.name}>
            <Text style={body}>{vendor.name}</Text>
            <PreBisPlace spot={vendor.spot} />
          </View>
        ))}
      </PreBisFact>
    );
  }
  if (way.kind === "drop") {
    return (
      <PreBisFact tags={[PRE_BIS_PROOF.worldDrop]} text={dropWayText(way)}>
        {way.spot ? <PreBisPlace spot={way.spot} /> : null}
      </PreBisFact>
    );
  }
  return <PreBisFact tags={[PRE_BIS_PROOF.container]} text={containerWayText(way)} />;
}
