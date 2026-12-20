import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { CLASS_GOLD_TIPS } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { GOLD_ICON_SIZE, GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import GameIcon from "../shared/GameIcon";
import SectionCard from "../shared/SectionCard";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import GoldTipList from "./GoldTipList";

/** Money tricks for your saved class (set at the top of the screen), or for every class. */
export default function GoldClassSection({ classId }: { classId: WowClassId }) {
  const { colors, spacing, fontSize } = useTheme();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? CLASS_GOLD_TIPS : CLASS_GOLD_TIPS.filter((c) => c.classId === classId);
  return (
    <SectionCard title={GOLD_COPY.class.title}>
      <View style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.class}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.class.intro}</Text>
        <SwitchRow label={GOLD_COPY.class.all} onValueChange={setShowAll} value={showAll} />
        {shown.map((c) => (
          <View key={c.classId} style={{ gap: spacing.sm }} testID={GOLD_TEST_IDS.classGroup}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <GameIcon icon={classIcon(c.classId)} size={GOLD_ICON_SIZE} />
              <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
                {GOLD_MESSAGES.classHeading(findClass(c.classId)?.name ?? c.classId)}
              </Text>
            </View>
            <GoldTipList tips={c.tips} />
          </View>
        ))}
      </View>
    </SectionCard>
  );
}
