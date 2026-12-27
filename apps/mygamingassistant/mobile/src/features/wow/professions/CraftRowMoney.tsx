import { rowCostText } from "@mygamingassistant/api-client/wow/crafting/rowCostText";
import type { ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PROFESSIONS_MESSAGES } from "../../../constants/wowProfessions";
import CraftRowProfit from "./CraftRowProfit";

/** A row's money: a Most profit row's materials, sale and net; else the expected cost, or which material has no auction price. Nothing before prices are in. */
export default function CraftRowMoney({ entry }: { entry: ResolvedCraftStep }) {
  const { colors, fontSize } = useTheme();
  const cost = rowCostText(entry);
  if (entry.sale) return <CraftRowProfit entry={entry} sale={entry.sale} />;
  if (!cost) return null;
  const isCost = cost.kind === "cost";
  return (
    <Text style={{ fontSize: fontSize.sm, fontWeight: isCost ? "600" : "400", color: isCost ? colors.foreground : colors.mutedForeground }}>
      {isCost ? PROFESSIONS_MESSAGES.expectedCost(cost.text) : cost.text}
    </Text>
  );
}
