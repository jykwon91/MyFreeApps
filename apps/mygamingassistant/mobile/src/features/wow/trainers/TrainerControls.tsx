import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TRAINER_TEST_IDS } from "../../../constants/wowTrainers";
import FactionSwitch from "../shared/FactionSwitch";
import PlayerLevelField from "../shared/PlayerLevelField";
import UseCharacterReset from "../shared/UseCharacterReset";

/** Faction picks which trainers show; level (a class only) folds away the levels you've passed. Both start from the selected character. */
export default function TrainerControls({ showLevel }: { showLevel: boolean }) {
  const { spacing } = useTheme();
  const characterDefault = useCharacterReset();
  return (
    <View style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.controls}>
      <FactionSwitch />
      {showLevel ? <PlayerLevelField /> : null}
      <UseCharacterReset state={characterDefault} />
    </View>
  );
}
