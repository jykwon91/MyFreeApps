import { CHECKLIST_COPY } from "@mygamingassistant/api-client/wow/data/checklists/checklistCopy";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GOLD_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/gold/goldConfig";
import { GOLD_DONT_DO } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import CheckRow from "../checklists/CheckRow";
import ClearTicksButton from "../checklists/ClearTicksButton";
import { useAnnouncedToggle } from "../checklists/useAnnouncedToggle";
import { useUndoableClear } from "../checklists/useUndoableClear";
import SectionCard from "../shared/SectionCard";

const IDS = GOLD_DONT_DO.map((item) => item.id);

/** Mistakes that lose gold: tick them off once you have them, saved on the phone. */
export default function GoldDontDoSection() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const checklist = useChecklist(GOLD_CHECKLIST_STORAGE_KEY);
  const toggle = useAnnouncedToggle(GOLD_CHECKLIST_STORAGE_KEY, IDS, GOLD_MESSAGES);
  const doneCount = checkedCount(IDS, checklist.checked);
  const clear = useUndoableClear(checklist, IDS, CHECKLIST_COPY.reset);

  return (
    <SectionCard title={GOLD_COPY.dont.title}>
      <View style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.dont}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_MESSAGES.dontIntro}</Text>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }} testID={GOLD_TEST_IDS.dontCount}>
          {GOLD_COPY.dont.done(doneCount, GOLD_DONT_DO.length)}
        </Text>
        {doneCount > 0 ? <ClearTicksButton label={GOLD_COPY.dont.reset} onPress={clear} /> : null}
        {GOLD_DONT_DO.map((item) => (
          <View key={item.id} style={{ paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
            <CheckRow hint={item.detail} isChecked={checklist.checked.has(item.id)} label={item.title} onToggle={() => toggle(item.id, item.title)} testID={GOLD_TEST_IDS.dontRow} />
          </View>
        ))}
      </View>
    </SectionCard>
  );
}
