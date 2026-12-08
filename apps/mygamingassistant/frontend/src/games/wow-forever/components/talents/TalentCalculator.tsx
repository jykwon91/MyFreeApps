import clsx from "clsx";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import TalentCompareToggle from "@/games/wow-forever/components/talents/TalentCompareToggle";
import TalentDetails from "@/games/wow-forever/components/talents/TalentDetails";
import TalentLevelStepper from "@/games/wow-forever/components/talents/TalentLevelStepper";
import TalentOrderList from "@/games/wow-forever/components/talents/TalentOrderList";
import TalentShareBar from "@/games/wow-forever/components/talents/TalentShareBar";
import TalentTreeTabs from "@/games/wow-forever/components/talents/TalentTreeTabs";
import TalentTreeView from "@/games/wow-forever/components/talents/TalentTreeView";
import { TALENT_PICK_PARAM } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { useUndoToast } from "@/games/wow-forever/hooks/useUndoToast";
import { useTalentBuild } from "@mygamingassistant/api-client/wow/hooks/useTalentBuild";
import { findTalentPosition } from "@mygamingassistant/api-client/wow/lib/talents/findTalentPosition";
import { mainTree } from "@mygamingassistant/api-client/wow/lib/talents/mainTree";
import { talentBuildHref } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildHref";
import { treeSplitLabels } from "@mygamingassistant/api-client/wow/lib/talents/treeSplitLabels";
import { formatPoints } from "@mygamingassistant/api-client/wow/lib/talents/formatPoints";
import { pointsForLevel, totalPoints, treePoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import type { TalentClassData } from "@mygamingassistant/api-client/wow/types/talents/talentClassData";
import type { TalentPosition } from "@mygamingassistant/api-client/wow/types/talents/talentPosition";

/** One class's three trees, the level, points left, the picked talent and the share bar. */
export default function TalentCalculator({ data }: { data: TalentClassData }) {
  const { build, level, minLevel, brokenLink, order, add, remove, setLevel, reset, restore } = useTalentBuild(data.trees);
  const [params] = useSearchParams();
  // A `?talent=` link opens on that talent; read once, so later picks are the player's own.
  const [linked] = useState(() => findTalentPosition(data.trees, params.get(TALENT_PICK_PARAM)));
  const [activeTree, setActiveTree] = useState(() => linked?.tree ?? mainTree(build));
  const [picked, setPicked] = useState<TalentPosition | null>(linked);
  const showUndo = useUndoToast();
  const [compareMode, setCompareMode] = useState(false);
  const spent = totalPoints(build);
  const available = pointsForLevel(level);
  const split = data.trees.map((_tree, i) => treePoints(build, i)).join(" / ");
  const spokenSplit = treeSplitLabels(data.trees, build).map((tree) => tree.spoken).join(". ");

  function addTo(tree: number, talent: number) {
    add(tree, talent);
    setPicked({ tree, talent });
  }

  function removeFrom(tree: number, talent: number) {
    remove(tree, talent);
    setPicked({ tree, talent });
  }

  /** Reset, with an Undo that puts back the build, level and spend order it took away. */
  function resetWithUndo() {
    const before = { build, level, order };
    reset();
    setPicked(null);
    showUndo(TALENTS_COPY.resetDone(findClass(data.classId)?.name ?? "class"), () => restore(before));
  }

  /** Remove the talent at the last order entry (undo the most recent point). */
  function removeLastOrderedPoint() {
    if (!order || order.length === 0) return;
    const [tree, talent] = order[order.length - 1];
    remove(tree, talent);
    setPicked({ tree, talent });
  }

  return (
    <div className="space-y-4" data-testid="talent-calculator">
      {brokenLink ? (
        <p role="status" className="rounded-xl border border-amber-400 bg-card p-3 text-sm" data-testid="talent-broken-link">
          {TALENTS_COPY.brokenLink}
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border bg-card p-4">
        <TalentLevelStepper level={level} minLevel={minLevel} onChange={setLevel} />
        <dl className="flex gap-6 text-sm">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Points spent</dt>
            <dd className="tabular-nums" data-testid="talent-points-spent">
              {spent} of {available}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Left</dt>
            <dd className="tabular-nums" data-testid="talent-points-left">
              {formatPoints(available - spent)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Build</dt>
            <dd className="tabular-nums">
              <span aria-hidden data-testid="talent-split">
                {split}
              </span>
              <span className="sr-only">{spokenSplit}</span>
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <TalentCompareToggle active={compareMode} onChange={setCompareMode} />
          <TalentShareBar
            href={talentBuildHref(data.classId, build, level, order)}
            canReset={spent > 0}
            onReset={resetWithUndo}
          />
        </div>
      </div>
      {compareMode ? (
        <p className="text-xs text-muted-foreground" data-testid="talent-compare-note">
          {TALENTS_COPY.compareNote}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {TALENTS_COPY.spendHint}
        </p>
      )}
      <TalentTreeTabs trees={data.trees} build={build} active={activeTree} onChange={setActiveTree} />
      <div className="grid gap-4 lg:grid-cols-3">
        {data.trees.map((tree, t) => (
          <div key={tree.id} className={clsx(t !== activeTree && "hidden lg:block")}>
            <TalentTreeView
              trees={data.trees}
              treeIndex={t}
              build={build}
              level={level}
              selected={picked?.tree === t ? picked.talent : null}
              compareMode={compareMode}
              onSelect={(talent) => setPicked({ tree: t, talent })}
              onAdd={(talent) => addTo(t, talent)}
              onRemove={(talent) => removeFrom(t, talent)}
            />
          </div>
        ))}
      </div>
      {picked ? (
        <TalentDetails
          trees={data.trees}
          build={build}
          level={level}
          treeIndex={picked.tree}
          talentIndex={picked.talent}
          compareMode={compareMode}
          onAdd={() => addTo(picked.tree, picked.talent)}
          onRemove={() => removeFrom(picked.tree, picked.talent)}
        />
      ) : (
        <EmptyStateNote message={TALENTS_COPY.pickHint} />
      )}
      {order !== null ? (
        <TalentOrderList
          order={order}
          trees={data.trees}
          onRemoveLast={removeLastOrderedPoint}
        />
      ) : null}
    </div>
  );
}
