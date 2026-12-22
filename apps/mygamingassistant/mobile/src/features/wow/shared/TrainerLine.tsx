import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { npcMapHref } from "@mygamingassistant/api-client/wow/lib/worldMap/npcMapHref";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useContext } from "react";
import { Pressable, Text, View } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import { RANK_COPY, TRAINER_LINE_TEST_ID } from "../../../constants/wowRank";
import MapLink from "./MapLink";
import { SelectTrainerContext } from "./SelectTrainerContext";

/**
 * One trainer: name, where they stand and the map coordinates there ("Magar · Orgrimmar · 63.6, 49.9"), and Show on map. Where a screen
 * lets you select a trainer, the line is a button that opens what they teach.
 */
export default function TrainerLine({ npc }: { npc: TrainerNpc }) {
  const { colors, spacing, fontSize } = useTheme();
  const select = useContext(SelectTrainerContext);
  const x = formatCoord(npc.x);
  const y = formatCoord(npc.y);
  const line = (
    <Text style={{ paddingVertical: spacing.xs, fontSize: fontSize.sm, color: colors.mutedForeground }} testID={select ? undefined : TRAINER_LINE_TEST_ID}>
      <Text style={{ fontWeight: "600", color: select ? colors.primary : colors.foreground }}>{npc.name}</Text>
      {` · ${npc.where} · ${x}, ${y}`}
    </Text>
  );
  const mapLink = <MapLink accessibilityLabel={MAP_MESSAGES.showOnMapLabel(npc.name)} href={npcMapHref(npc.npcId)} />;
  if (!select) {
    return (
      <View>
        {line}
        {mapLink}
      </View>
    );
  }
  return (
    <View>
      <Pressable
        accessibilityHint={RANK_COPY.selectHint}
        accessibilityLabel={RANK_COPY.trainerLine(npc.name, npc.where, x, y)}
        accessibilityRole="button"
        onPress={() => select(npc.npcId)}
        style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        testID={TRAINER_LINE_TEST_ID}
      >
        {line}
      </Pressable>
      {mapLink}
    </View>
  );
}
