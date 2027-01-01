import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { MAX_TALENT_LEVEL, TALENT_PICK_PARAM } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { useTalentBuild } from "@mygamingassistant/api-client/wow/hooks/useTalentBuild";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { talentBuildHref } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildHref";
import { findTalentPosition } from "@mygamingassistant/api-client/wow/lib/talents/findTalentPosition";
import { mainTree } from "@mygamingassistant/api-client/wow/lib/talents/mainTree";
import { talentChangeMessage, talentRefusedMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentMessages";
import { pointsForLevel, totalPoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import { treeSplitLabels } from "@mygamingassistant/api-client/wow/lib/talents/treeSplitLabels";
import type { TalentChange } from "@mygamingassistant/api-client/wow/types/talents/talentChange";
import type { TalentClassData } from "@mygamingassistant/api-client/wow/types/talents/talentClassData";
import type { TalentPosition } from "@mygamingassistant/api-client/wow/types/talents/talentPosition";
import { askChoice, SegmentedControl, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Keyboard, useWindowDimensions, View } from "react-native";
import { WEB_BASE_URL } from "../../../constants/api";
import { TALENT_ANNOUNCE_DELAY_MS, TALENT_MESSAGES, TALENT_WIDE_MIN_WIDTH, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import { useUndoToast } from "../../../hooks/useUndoToast";
import { talentBarPick } from "../../../utils/talentBarPick";
import { readTreeParam, writeTreeParam } from "../../../utils/talentTreeParam";
import WowFormScroll from "../shared/WowFormScroll";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";
import SpendBar from "../trees/SpendBar";
import TalentAbout from "./TalentAbout";
import TalentLevelRow from "./TalentLevelRow";
import TalentNotes from "./TalentNotes";
import TalentOrderList from "./TalentOrderList";
import TalentRankSheet from "./TalentRankSheet";
import TalentShareBar from "./TalentShareBar";
import TalentTreeGrid from "./TalentTreeGrid";

/** One class's three trees: the level, a tab for each tree (all three side by side on a wide window), the picked talent's bar and what it does. */
export default function TalentCalculator({ data }: { data: TalentClassData }) {
  const { trees, apiBuild } = data;
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { build, level, minLevel, brokenLink, order, add, remove, setLevel, reset, restore } = useTalentBuild(trees);
  const showUndo = useUndoToast();
  const [params, setParams] = useWowSearchParams();
  // A `?talent=` link opens on that talent; read once, so later picks are the player's own. A tree the tabs were left on comes first.
  const [linked] = useState(() => findTalentPosition(trees, params.get(TALENT_PICK_PARAM)));
  const [activeTree, setActiveTree] = useState(() => readTreeParam(params, trees.length) ?? linked?.tree ?? mainTree(build));
  const [picked, setPicked] = useState<TalentPosition | null>(linked);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const say = useSettledAnnouncement(TALENT_ANNOUNCE_DELAY_MS);
  const isWide = width >= TALENT_WIDE_MIN_WIDTH;
  const spent = totalPoints(build);
  const available = pointsForLevel(level);

  function change(kind: TalentChange, tree: number, talent: number) {
    const result = (kind === "add" ? add : remove)(tree, talent);
    // A refused point still picks the cell, so the bar says why.
    setPicked({ tree, talent });
    const { name, ranks } = trees[tree].talents[talent];
    say(result.ok ? talentChangeMessage(name, result.rank, ranks.length, result.pointsLeft) : talentRefusedMessage(kind, result.block, trees[tree]));
  }

  /** Takes every point back after asking, with an Undo that puts back the build, level and spend order. */
  function askReset() {
    const before = { build, level, order };
    const className = findClass(data.classId)?.name ?? "class";
    askChoice(TALENT_MESSAGES.resetTitle(className), TALENT_MESSAGES.resetBody(spent), [
      { text: TALENT_MESSAGES.keepBuild, style: "cancel" },
      {
        text: TALENT_MESSAGES.reset,
        style: "destructive",
        onPress: () => {
          reset();
          setPicked(null);
          showUndo(
            TALENTS_COPY.resetDone(className),
            () => {
              // Points spent since the Reset are the player's: only an untouched reset is undone.
              if (restore(before)) say(TALENT_MESSAGES.buildRestored);
            },
            TALENT_MESSAGES.undoHint,
          );
        },
      },
    ]);
  }

  /** Takes the newest point in the spend order back out. */
  function removeLastOrderedPoint() {
    const last = order?.at(-1);
    if (last) change("remove", last[0], last[1]);
  }

  function changeLevel(next: number) {
    setLevel(next);
    const applied = Math.max(next, minLevel);
    say(TALENT_MESSAGES.levelAnnouncement(applied, pointsForLevel(applied)));
  }

  function changeTree(tree: number) {
    if (tree === activeTree) return;
    setActiveTree(tree);
    // The bar shows the picked talent, so one left in a tree that's now hidden would be a bar about nothing on screen.
    if (!isWide) setPicked(null);
    setParams((prev) => writeTreeParam(prev, tree), { replace: true });
    say(treeSplitLabels(trees, build)[tree].spoken);
  }

  function showDetails(tree: number, talent: number) {
    Keyboard.dismiss();
    setPicked({ tree, talent });
    setIsSheetOpen(true);
  }

  const pick = picked ? talentBarPick(trees, build, level, picked) : null;

  const left = available - spent;
  let pointsLine = TALENT_MESSAGES.pointsLeft(left);
  if (left === 0) pointsLine = level < MAX_TALENT_LEVEL ? TALENT_MESSAGES.noPointsLeft(level) : TALENT_MESSAGES.allSpent(available);
  const shown = isWide ? trees.map((_tree, index) => index) : [activeTree];
  const split = treeSplitLabels(trees, build);

  return (
    <View style={{ flex: 1 }} testID={TALENTS_TEST_IDS.calculator}>
      <WowFormScroll testID={TALENTS_TEST_IDS.screen}>
        <TalentNotes isLinkBroken={brokenLink} />
        <TalentLevelRow available={available} level={level} minLevel={minLevel} onChange={changeLevel} spent={spent} />
        <TalentShareBar canReset={spent > 0} copiedMessage={TALENTS_COPY.shareCopied} onReset={askReset} url={`${WEB_BASE_URL}${talentBuildHref(data.classId, build, level, order)}`} />
        {isWide ? null : (
          <View testID={TALENTS_TEST_IDS.tabs}>
            <SegmentedControl
              accessibilityLabel={TALENT_MESSAGES.treeGroup}
              onChange={(value) => changeTree(Number(value))}
              segments={split.map((label, index) => ({ value: String(index), label: label.shown, accessibilityLabel: label.spoken }))}
              value={String(activeTree)}
            />
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.lg }}>
          {shown.map((treeIndex) => (
            <TalentTreeGrid
              build={build}
              key={trees[treeIndex].id}
              level={level}
              onAdd={(talent) => change("add", treeIndex, talent)}
              onRemove={(talent) => change("remove", treeIndex, talent)}
              onShowDetails={(talent) => showDetails(treeIndex, talent)}
              picked={picked?.tree === treeIndex ? picked.talent : null}
              treeIndex={treeIndex}
              trees={trees}
            />
          ))}
        </View>
        {order ? <TalentOrderList onRemoveLast={removeLastOrderedPoint} order={order} trees={trees} /> : null}
        <TalentAbout apiBuild={apiBuild} />
      </WowFormScroll>
      <SpendBar
        detailsLabel={TALENT_MESSAGES.whatItDoes}
        hint={TALENT_MESSAGES.barHint}
        onAdd={() => picked && change("add", picked.tree, picked.talent)}
        onRemove={() => picked && change("remove", picked.tree, picked.talent)}
        onShowDetails={() => picked && setIsSheetOpen(true)}
        pick={pick}
        pointsLine={pointsLine}
        testID={TALENTS_TEST_IDS.bar}
        scrollTestID={TALENTS_TEST_IDS.barScroll}
      />
      {picked ? <TalentRankSheet isOpen={isSheetOpen} onClose={() => setIsSheetOpen(false)} rank={build[picked.tree][picked.talent]} talent={trees[picked.tree].talents[picked.talent]} testID={TALENTS_TEST_IDS.rankSheet} /> : null}
    </View>
  );
}
