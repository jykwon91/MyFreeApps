import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface RankErrandProps {
  /** What to do there: "Buy Expert First Aid – Under Wraps (1 gold in the game files) from". */
  text: string;
  npc: TrainerNpc;
  /** What the quest asks, or the rest of the sentence. */
  detail?: string;
  /** How to get there. */
  trip: string;
}

/** A rank you get from one NPC (a book vendor, a quest giver), with the trip to reach them: "{text} {npc} ({where}). {detail}". */
export default function RankErrand({ text, npc, detail, trip }: RankErrandProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {text} <Text style={{ fontWeight: "600" }}>{npc.name}</Text> ({npc.where}).{detail ? ` ${detail}` : ""}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{trip}</Text>
    </View>
  );
}
