import { goldSubtitle } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_ID, GOLD_TEST_IDS, goldNoteParagraphs } from "../../../constants/wowGold";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import AboutPageRow from "../shared/AboutPageRow";
import PlayerSettingsFields from "../shared/PlayerSettingsFields";
import UseCharacterReset from "../shared/UseCharacterReset";
import WowScreenScroll from "../shared/WowScreenScroll";
import GoldClassSection from "./GoldClassSection";
import GoldDontDoSection from "./GoldDontDoSection";
import GoldFarmSection from "./GoldFarmSection";
import GoldGatheringSection from "./GoldGatheringSection";
import GoldHerbsSection from "./GoldHerbsSection";
import GoldPlanSection from "./GoldPlanSection";
import GoldSellSection from "./GoldSellSection";

/**
 * The website's /wow-forever/gold page: how to make gold while leveling. Your faction, class and level are the saved ones (set here or
 * from the selected character); the plan, the farm spots, your class's tips and the herbs follow them.
 */
export default function GoldScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing, radius, fontSize } = useTheme();
  const [player] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  return (
    <WowScreenScroll testID={GOLD_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={goldNoteParagraphs()} title={GOLD_MESSAGES.aboutTitle} />
        <View
          style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={GOLD_TEST_IDS.settings}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{goldSubtitle()}</Text>
          <UseCharacterReset state={characterDefault} />
          <PlayerSettingsFields />
        </View>
        <GoldPlanSection level={player.level} />
        <GoldFarmSection level={player.level} />
        <GoldClassSection classId={player.classId} />
        <GoldGatheringSection />
        <GoldHerbsSection faction={player.faction} level={player.level} />
        <GoldSellSection />
        <GoldDontDoSection />
      </View>
    </WowScreenScroll>
  );
}
