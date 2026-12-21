import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import type { ClientItemsState } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";

/** The game-file build and where the item data comes from, once the item list has loaded. */
export default function CompareClientData({ list }: { list: ClientItemsState }) {
  const { colors, fontSize } = useTheme();
  if (list.status !== "ready") return null;
  return (
    <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }} testID={COMPARE_TEST_IDS.clientData}>
      {COMPARE_COPY.clientData(list.list.attribution, list.list.clientBuild)}
    </Text>
  );
}
