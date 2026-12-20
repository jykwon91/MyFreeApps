import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { RANK_RECIPES_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface RecipeOnlyFromLineProps {
  /** Your faction's trainers who teach it; empty = none of them. */
  teachers: readonly RankTrainer[];
  factionLabel: string;
}

/** Under a recipe only a trainer or two teach: who and where, or that your faction has none. */
export default function RecipeOnlyFromLine({ teachers, factionLabel }: RecipeOnlyFromLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  const style = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  if (!teachers.length) return <Text style={style}>{RANK_RECIPES_COPY.noTeacher(factionLabel)}</Text>;
  return (
    <View accessibilityLabel={RANK_RECIPES_COPY.onlyFromLabel} style={{ gap: spacing.xs }}>
      {teachers.map((npc) => (
        <Text key={npc.npcId} style={style}>
          {`${RANK_RECIPES_COPY.onlyFrom} `}
          <Text style={{ fontWeight: "600", color: colors.foreground }}>{npc.name}</Text>
          {` ${npc.where} · ${formatCoord(npc.x)}, ${formatCoord(npc.y)}`}
        </Text>
      ))}
    </View>
  );
}
