import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PROFESSIONS_MESSAGES } from "../../../constants/wowProfessions";
import FactionSwitch from "../shared/FactionSwitch";
import PlayerLevelField from "../shared/PlayerLevelField";
import UseCharacterReset from "../shared/UseCharacterReset";

/** Faction (which trainers and vendors show) and level (which mobs rank first), saved on the phone the moment they are chosen; the class isn't asked for, as no guide uses it. */
export default function ProfessionPlayerFields() {
  const { spacing } = useTheme();
  const characterDefault = useCharacterReset();
  return (
    <View style={{ gap: spacing.md }}>
      <FactionSwitch />
      <PlayerLevelField hint={PROFESSIONS_MESSAGES.levelHint(levelCap())} label={PROFESSIONS_MESSAGES.levelLabel} />
      <UseCharacterReset state={characterDefault} />
    </View>
  );
}
