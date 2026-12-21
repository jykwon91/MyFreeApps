import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { questStepLevelText, questStepTask } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { PreBisQuestStep } from "@mygamingassistant/api-client/wow/types/preBis/preBisQuestStep";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_MESSAGES, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import PreBisFact from "./PreBisFact";
import PreBisPlace from "./PreBisPlace";

/** A quest chain, step by step: who gives it, what to do, where to turn it in. The badge on a step says whether Forever has the quest; the rest is Classic data. */
export default function PreBisQuestSteps({ steps }: { steps: readonly PreBisQuestStep[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.sm }} testID={PRE_BIS_TEST_IDS.steps}>
      <PreBisFact tags={[PRE_BIS_PROOF.questSteps]} text={PRE_BIS_COPY.questStepsLead} />
      {steps.map((step, index) => (
        <View key={step.questId} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
          <WowLink fallback={<Text style={{ ...body, fontWeight: "600" }}>{step.title}</Text>} href={questPageHref(step.questId)}>
            {(open) => <TextLink accessibilityLabel={PRE_BIS_MESSAGES.stepOf(index + 1, steps.length, step.title)} label={step.title} onPress={open} />}
          </WowLink>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{questStepLevelText(step)}</Text>
          <View style={{ alignSelf: "flex-start" }}>
            <ProvenanceBadge {...step.proof} />
          </View>
          <Text style={body}>{`${PRE_BIS_COPY.getIt} ${step.giver ? step.giver.name : PRE_BIS_COPY.notInData}${step.giver?.insideDungeon ? ` ${PRE_BIS_COPY.insideDungeon}` : ""}`}</Text>
          {step.giver && !step.giver.insideDungeon ? <PreBisPlace spot={step.giver.spot} /> : null}
          <Text style={body}>{`${PRE_BIS_COPY.doIt} ${questStepTask(step)}`}</Text>
          <Text style={body}>{`${PRE_BIS_COPY.turnIn} ${step.turnIn ? step.turnIn.name : PRE_BIS_COPY.notInData}`}</Text>
          {step.turnIn ? <PreBisPlace spot={step.turnIn.spot} /> : null}
        </View>
      ))}
    </View>
  );
}
