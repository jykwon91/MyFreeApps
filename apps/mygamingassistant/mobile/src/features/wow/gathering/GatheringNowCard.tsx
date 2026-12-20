import type { GatheringNow } from "@mygamingassistant/api-client/wow/types/gathering/gatheringNow";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_SMALL_ICON_SIZE, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import GatheringItemName from "./GatheringItemName";
import SkillColorTag from "./SkillColorTag";

interface GatheringNowCardProps {
  now: GatheringNow;
  /** "mine". */
  verb: string;
}

/** The nodes worth skill at your skill (orange or yellow) and the next one to unlock. */
export default function GatheringNowCard({ now, verb }: GatheringNowCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GATHERING_TEST_IDS.now}>
      {now.now.map(({ resolved, color }) => (
        <GatheringItemName itemId={resolved.node.itemId} key={resolved.node.node} name={resolved.node.node}>
          <SkillColorTag color={color} />
          {resolved.node.rare ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.rare}</Text> : null}
        </GatheringItemName>
      ))}
      {now.now.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{GATHERING_MESSAGES.nothingWorth(verb)}</Text> : null}
      {now.next ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.nextUnlock}</Text>
          <GatheringItemName itemId={now.next.node.itemId} name={now.next.node.name} size={GATHERING_SMALL_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.atSkill(now.next.thresholds.orange)}</Text>
        </View>
      ) : null}
    </View>
  );
}
