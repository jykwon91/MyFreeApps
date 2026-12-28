import { LEGACY_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { CHECKLIST_COPY } from "@mygamingassistant/api-client/wow/data/checklists/checklistCopy";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { legacyPlanHref } from "@mygamingassistant/api-client/wow/lib/legacy/legacyPlanParams";
import { useLegacyPlan } from "@mygamingassistant/api-client/wow/hooks/useLegacyPlan";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { earnedPoints } from "@mygamingassistant/api-client/wow/lib/legacy/legacyChallengeCounts";
import { legacyGridSize } from "@mygamingassistant/api-client/wow/lib/legacy/legacyGridSize";
import { totalSpent, treeSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import { talentChangeMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentMessages";
import type { LegacyChallenge } from "@mygamingassistant/api-client/wow/types/legacy/legacyChallenge";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import type { TalentChange } from "@mygamingassistant/api-client/wow/types/talents/talentChange";
import { LoadingButton, SegmentedControl, useTheme } from "@platform/mobile";
import { useCallback, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { WEB_BASE_URL } from "../../../constants/api";
import { LEGACY_ANNOUNCE_DELAY_MS, LEGACY_MESSAGES, LEGACY_NOTE_PARAGRAPHS, LEGACY_PLAN_SUBJECT, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import { TALENT_MESSAGES, TALENT_WIDE_MIN_WIDTH } from "../../../constants/wowTalents";
import { useUndoToast } from "../../../hooks/useUndoToast";
import type { LegacyPosition } from "../../../types/LegacyPosition";
import { legacyBarPick } from "../../../utils/legacyBarPick";
import { useAnnouncedToggle } from "../checklists/useAnnouncedToggle";
import { useUndoableClear } from "../checklists/useUndoableClear";
import AboutPageRow from "../shared/AboutPageRow";
import PlainNote from "../shared/PlainNote";
import SharePlanButton from "../shared/SharePlanButton";
import WowFormScroll from "../shared/WowFormScroll";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";
import SpendBar from "../trees/SpendBar";
import LegacyChallenges from "./LegacyChallenges";
import LegacyNodeSheet from "./LegacyNodeSheet";
import LegacyRewards from "./LegacyRewards";
import LegacySummary from "./LegacySummary";
import LegacyTreeGrid from "./LegacyTreeGrid";

/**
 * The loaded planner: a tab for each tree (all three side by side on a wide window) and the picked talent's bar, then the summary, the
 * challenges and the rank rewards. The plan comes first, since a phone's first screen is what the page is opened for.
 */
export default function LegacyPlanner({ data }: { data: LegacyData }) {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const showUndo = useUndoToast();
  const { plan, brokenLink, add, remove, reset, restore } = useLegacyPlan(data);
  const checklist = useChecklist(LEGACY_CHECKLIST_STORAGE_KEY);
  const { checked } = checklist;
  const clearTicks = useUndoableClear(checklist, data.challengeIds, CHECKLIST_COPY.cleared);
  const toggleTick = useAnnouncedToggle(LEGACY_CHECKLIST_STORAGE_KEY, data.challengeIds, LEGACY_MESSAGES);
  const say = useSettledAnnouncement(LEGACY_ANNOUNCE_DELAY_MS);
  const [activeTree, setActiveTree] = useState(0);
  const [picked, setPicked] = useState<LegacyPosition | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { cols, rows } = legacyGridSize(data.trees);
  const isWide = width >= TALENT_WIDE_MIN_WIDTH;
  const spent = totalSpent(plan);

  function change(kind: TalentChange, tree: number, node: number) {
    // A refused point still picks the cell, so the bar says why.
    setPicked({ tree, node });
    // Decided against the newest address, so taps that land before a redraw each see the one before.
    const result = (kind === "add" ? add : remove)(tree, node);
    if (!result.ok) {
      say(LEGACY_MESSAGES.refused(kind, result.block));
      return;
    }
    const { name, maxRanks } = data.trees[tree].nodes[node];
    say(talentChangeMessage(name, result.rank, maxRanks, result.pointsLeft));
  }

  function changeTree(tree: number) {
    if (tree === activeTree) return;
    setActiveTree(tree);
    // The bar shows the picked talent, so one left in a tree that's now hidden would be a bar about nothing on screen.
    if (!isWide) setPicked(null);
    say(LEGACY_MESSAGES.treeSpoken(data.trees[tree].name, treeSpent(plan[tree])));
  }

  function showDetails(tree: number, node: number) {
    setPicked({ tree, node });
    setIsSheetOpen(true);
  }

  function resetPlan() {
    const before = plan;
    reset();
    setPicked(null);
    showUndo(
      LEGACY_COPY.resetDone,
      () => {
        // Points spent since the Reset are the player's: only an untouched reset is undone.
        if (restore(before)) say(LEGACY_MESSAGES.planRestored);
      },
      LEGACY_MESSAGES.undoHint,
    );
  }

  const toggleChallenge = useCallback(({ id, title }: LegacyChallenge) => toggleTick(id, title), [toggleTick]);

  const shown = isWide ? data.trees.map((_tree, index) => index) : [activeTree];
  return (
    <View style={{ flex: 1 }}>
      <WowFormScroll testID={LEGACY_TEST_IDS.screen}>
        {brokenLink ? <PlainNote testID={LEGACY_TEST_IDS.brokenLink} text={LEGACY_COPY.brokenLink} /> : null}
        <AboutPageRow paragraphs={LEGACY_NOTE_PARAGRAPHS} title={LEGACY_MESSAGES.aboutTitle} />
        {spent > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <SharePlanButton subject={LEGACY_PLAN_SUBJECT} url={`${WEB_BASE_URL}${legacyPlanHref(plan)}`} />
            <View testID={LEGACY_TEST_IDS.reset}>
              <LoadingButton onPress={resetPlan} variant="secondary">
                {LEGACY_MESSAGES.resetPlan}
              </LoadingButton>
            </View>
          </View>
        ) : null}
        {isWide ? null : (
          <View testID={LEGACY_TEST_IDS.tabs}>
            <SegmentedControl
              accessibilityLabel={LEGACY_MESSAGES.treeGroup}
              onChange={(value) => changeTree(Number(value))}
              segments={data.trees.map((tree, index) => ({
                value: String(index),
                label: LEGACY_COPY.treeTab(tree.name, treeSpent(plan[index])),
                accessibilityLabel: LEGACY_MESSAGES.treeSpoken(tree.name, treeSpent(plan[index])),
              }))}
              value={String(activeTree)}
            />
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.lg }}>
          {shown.map((treeIndex) => (
            <LegacyTreeGrid
              cols={cols}
              data={data}
              key={data.trees[treeIndex].id}
              onAdd={(node) => change("add", treeIndex, node)}
              onRemove={(node) => change("remove", treeIndex, node)}
              onShowDetails={(node) => showDetails(treeIndex, node)}
              picked={picked?.tree === treeIndex ? picked.node : null}
              plan={plan}
              rows={rows}
              treeIndex={treeIndex}
            />
          ))}
        </View>
        <LegacySummary cap={data.cap} earned={earnedPoints(data.categories, checked)} firstRewardRank={data.rewards[0]?.rank ?? null} pointIcon={data.pointIcon} spent={spent} />
        <LegacyChallenges
          categories={data.categories}
          checked={checked}
          doneCount={checkedCount(data.challengeIds, checked)}
          onClear={clearTicks}
          onToggle={toggleChallenge}
          total={data.challengeIds.length}
        />
        <LegacyRewards rankMax={data.rankMax} rewards={data.rewards} />
      </WowFormScroll>
      <SpendBar
        detailsLabel={TALENT_MESSAGES.whatItDoes}
        hint={TALENT_MESSAGES.barHint}
        onAdd={() => picked && change("add", picked.tree, picked.node)}
        onRemove={() => picked && change("remove", picked.tree, picked.node)}
        onShowDetails={() => picked && setIsSheetOpen(true)}
        pick={picked ? legacyBarPick(data, plan, picked) : null}
        pointsLine={LEGACY_COPY.summary.left(data.cap - spent)}
        scrollTestID={LEGACY_TEST_IDS.barScroll}
        testID={LEGACY_TEST_IDS.bar}
      />
      {picked ? (
        <LegacyNodeSheet
          isOpen={isSheetOpen}
          node={data.trees[picked.tree].nodes[picked.node]}
          onClose={() => setIsSheetOpen(false)}
          rank={plan[picked.tree][picked.node]}
          testID={LEGACY_TEST_IDS.sheet}
          treeName={data.trees[picked.tree].name}
        />
      ) : null}
    </View>
  );
}
