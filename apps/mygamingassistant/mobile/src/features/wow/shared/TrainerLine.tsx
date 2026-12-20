import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** One trainer: name, where they stand and the map coordinates there ("Magar · Orgrimmar · 63.6, 49.9"). Text only: the phone has no map yet. */
export default function TrainerLine({ npc }: { npc: TrainerNpc }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Text style={{ paddingVertical: spacing.xs, fontSize: fontSize.sm, color: colors.mutedForeground }}>
      <Text style={{ fontWeight: "600", color: colors.foreground }}>{npc.name}</Text>
      {` · ${npc.where} · ${formatCoord(npc.x)}, ${formatCoord(npc.y)}`}
    </Text>
  );
}
