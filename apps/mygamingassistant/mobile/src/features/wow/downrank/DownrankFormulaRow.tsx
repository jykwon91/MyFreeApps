import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { downrankFormulaPoints } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormulaPoints";
import type { DownrankKind } from "@mygamingassistant/api-client/wow/types/downrank/downrankKind";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import InfoSheetRow from "../shared/InfoSheetRow";
import DownrankFormulaPointItem from "./DownrankFormulaPointItem";

/** "How it's worked out": a row that opens the rules in plain words, with where each comes from. */
export default function DownrankFormulaRow({ kind }: { kind: DownrankKind }) {
  const { spacing } = useTheme();
  return (
    <View testID={DOWNRANK_TEST_IDS.formula}>
      <InfoSheetRow title={DOWNRANK_COPY.formulaHeading}>
        <View style={{ gap: spacing.xl }}>
          {downrankFormulaPoints(kind).map((point) => (
            <DownrankFormulaPointItem key={point.key} point={point} />
          ))}
        </View>
      </InfoSheetRow>
    </View>
  );
}
