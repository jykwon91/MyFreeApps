import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import {
  calculatorLink,
  characterTalentList,
  characterTalentSet,
  formatUnknownTalents,
  talentSetFacts,
  talentSplitText,
} from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import { formatPoints } from "@mygamingassistant/api-client/wow/lib/talents/formatPoints";
import { mainTree } from "@mygamingassistant/api-client/wow/lib/talents/mainTree";
import type { CharacterTalentGroup } from "@mygamingassistant/api-client/wow/types/character/characterTalentGroup";
import type { CharacterTalentListEntry } from "@mygamingassistant/api-client/wow/types/character/characterTalentListEntry";
import type { TalentTree } from "@mygamingassistant/api-client/wow/types/talents/talentTree";
import { SegmentedControl, useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import TalentRankSheet from "../../talents/TalentRankSheet";
import TextLink from "../../shared/TextLink";
import WowLink from "../../shared/WowLink";
import CharacterTalentList from "./CharacterTalentList";

interface CharacterTalentSetBodyProps {
  classId: WowClassId;
  trees: readonly TalentTree[];
  group: CharacterTalentGroup;
  level: number;
}

/** One saved set: the point split, a tab for each tree opening on the main one, and the talents picked in it. A tap on one opens what it does. */
export default function CharacterTalentSetBody({ classId, trees, group, level }: CharacterTalentSetBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  const set = useMemo(() => characterTalentSet(trees, group.picks), [trees, group.picks]);
  const lists = useMemo(() => characterTalentList(trees, set), [trees, set]);
  const [activeTree, setActiveTree] = useState(() => mainTree(set.build));
  const [opened, setOpened] = useState<CharacterTalentListEntry | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { unspent, empty } = talentSetFacts(set, group, level);
  const calculator = calculatorLink(classId, trees, set, level);
  const active = lists[activeTree];
  const segments = trees.map((tree, index) => ({ value: String(index), label: tree.name }));
  // Said when the tab changes: the list under the tabs is the only thing that does.
  useAnnouncement(CHARACTER_MESSAGES.talentTreeSelected(active.name, formatPoints(active.points)), "polite", { onChangeOnly: true });
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };

  function open(entry: CharacterTalentListEntry) {
    setOpened(entry);
    setIsSheetOpen(true);
  }

  return (
    <View style={{ gap: spacing.md }} testID={CHARACTER_TEST_IDS.talentSet}>
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{talentSplitText(set.trees)}</Text>
      {empty ? <Text style={small}>{CHARACTER_COPY.noPointsInSet}</Text> : null}
      {unspent > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{CHARACTER_COPY.unspentPoints(formatPoints(unspent))}</Text> : null}
      <SegmentedControl
        accessibilityLabel={CHARACTER_MESSAGES.talentTrees}
        onChange={(value) => setActiveTree(Number(value))}
        segments={segments}
        value={String(activeTree)}
      />
      <CharacterTalentList list={active} onOpen={open} />
      {calculator.kind === "link" ? (
        <WowLink href={calculator.href}>{(openCalculator) => <TextLink label={CHARACTER_COPY.talentCalculator} onPress={openCalculator} />}</WowLink>
      ) : null}
      {set.unknown > 0 ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.unknownTalents(formatUnknownTalents(set.unknown))}</Text> : null}
      {/* Made on the first tap and kept, so it can slide away: a sheet, even shut, listens to the phone. */}
      {opened ? <TalentRankSheet isOpen={isSheetOpen} onClose={() => setIsSheetOpen(false)} rank={opened.rank} talent={opened.talent} testID={CHARACTER_TEST_IDS.talentDetails} /> : null}
    </View>
  );
}
