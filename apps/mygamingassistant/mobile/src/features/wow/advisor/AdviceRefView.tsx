import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { AdviceRef } from "@mygamingassistant/api-client/wow/types/advisor/adviceRef";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_REF_ICON_SIZE } from "../../../constants/wowAdvisor";
import GameIcon from "../shared/GameIcon";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import RecipeNameOrPlain from "../professions/RecipeNameOrPlain";
import AdviceIconView from "./AdviceIconView";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** A named item, quest or recipe with its icon, how many, and a note. */
export default function AdviceRefView({ advice }: { advice: AdviceRef }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      {advice.kind === "item" ? <ItemNameWithIcon isInline itemId={advice.id} name={advice.name} size={ADVISOR_REF_ICON_SIZE} /> : null}
      {advice.kind === "quest" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
          {advice.icon ? <AdviceIconView icon={advice.icon} size={ADVISOR_REF_ICON_SIZE} /> : <GameIcon icon={null} kind="quest" size={ADVISOR_REF_ICON_SIZE} />}
          <WowLink fallback={<Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground, flexShrink: 1 }}>{advice.name}</Text>} href={questPageHref(advice.id)}>
            {(open) => <TextLink label={advice.name} onPress={open} />}
          </WowLink>
        </View>
      ) : null}
      {advice.kind === "recipe" ? <RecipeNameOrPlain name={advice.name} profession={advice.profession} plainIconSize={ADVISOR_REF_ICON_SIZE} spell={advice.spell} /> : null}
      {advice.count !== undefined ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{`x${advice.count}`}</Text> : null}
      {advice.note ? <Text style={muted}>{`(${advice.note})`}</Text> : null}
    </View>
  );
}
