import dataRefresh from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { gameDataLine } from "../../../utils/gameDataLine";

/** The patch and date of the game data inside this version of the app. */
export default function GameDataLine() {
  const { colors, fontSize } = useTheme();
  return <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{gameDataLine(dataRefresh)}</Text>;
}
