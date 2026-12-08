import { Chip } from "@platform/mobile";
import { View } from "react-native";
import { QUESTS_MESSAGES } from "../../../constants/wowQuests";

/** Marks a giver or objective found only inside a dungeon. */
export default function InsideDungeonChip() {
  return (
    <View style={{ alignSelf: "flex-start" }}>
      <Chip label={QUESTS_MESSAGES.insideDungeon} />
    </View>
  );
}
