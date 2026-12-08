import clsx from "clsx";
import { useState } from "react";
import LegacyNodeDetails from "@/games/wow-forever/components/legacy/LegacyNodeDetails";
import LegacyTreeTabs from "@/games/wow-forever/components/legacy/LegacyTreeTabs";
import LegacyTreeView from "@/games/wow-forever/components/legacy/LegacyTreeView";
import TalentShareBar from "@/games/wow-forever/components/talents/TalentShareBar";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { useUndoToast } from "@/games/wow-forever/hooks/useUndoToast";
import { legacyPlanHref } from "@mygamingassistant/api-client/wow/lib/legacy/legacyPlanParams";
import { addBlock, removeBlock, totalSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import type { LegacyPlanState } from "@mygamingassistant/api-client/wow/types/legacy/legacyPlanState";

interface LegacyPlannerProps {
  data: LegacyData;
  planState: LegacyPlanState;
}

interface Picked {
  tree: number;
  node: number;
}

/** The three trees (tabs below `lg`), the picked talent's details, Copy link and Reset. */
export default function LegacyPlanner({ data, planState }: LegacyPlannerProps) {
  const { plan, brokenLink, add, remove, reset, restore } = planState;
  const [activeTree, setActiveTree] = useState(0);
  const showUndo = useUndoToast();
  const [picked, setPicked] = useState<Picked | null>(null);
  const nodes = data.trees.flatMap((tree) => tree.nodes);
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const rows = Math.max(...nodes.map((n) => n.row)) + 1;

  function addTo(tree: number, node: number) {
    setPicked({ tree, node });
    add(tree, node);
  }

  function removeFrom(tree: number, node: number) {
    setPicked({ tree, node });
    remove(tree, node);
  }

  function resetWithUndo() {
    const before = plan;
    reset();
    setPicked(null);
    showUndo(LEGACY_COPY.resetDone, () => restore(before));
  }

  const pickedTree = picked ? data.trees[picked.tree] : null;
  return (
    <section aria-labelledby="legacy-planner-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="legacy-planner-heading" className="text-lg font-semibold">
          {LEGACY_COPY.plannerHeading}
        </h2>
        <TalentShareBar href={legacyPlanHref(plan)} canReset={totalSpent(plan) > 0} onReset={resetWithUndo} />
      </div>
      <p className="text-sm text-muted-foreground">
        {LEGACY_COPY.spendHint}
      </p>
      {brokenLink ? (
        <p role="alert" className="rounded-md border border-amber-500/60 p-3 text-sm" data-testid="legacy-broken-link">
          {LEGACY_COPY.brokenLink}
        </p>
      ) : null}
      <LegacyTreeTabs trees={data.trees} plan={plan} active={activeTree} onChange={setActiveTree} />
      <div className="grid gap-4 lg:grid-cols-3">
        {data.trees.map((tree, t) => (
          <div key={tree.id} className={clsx(t !== activeTree && "hidden lg:block")}>
            <LegacyTreeView
              tree={tree}
              ranks={plan[t]}
              cols={cols}
              rows={rows}
              selectedNode={picked?.tree === t ? picked.node : null}
              onAdd={(node) => addTo(t, node)}
              onRemove={(node) => removeFrom(t, node)}
            />
          </div>
        ))}
      </div>
      {picked && pickedTree ? (
        <LegacyNodeDetails
          treeName={pickedTree.name}
          node={pickedTree.nodes[picked.node]}
          rank={plan[picked.tree][picked.node]}
          addBlock={addBlock(data.trees, plan, data.cap, picked.tree, picked.node)}
          removeBlock={removeBlock(data.trees, plan, data.cap, picked.tree, picked.node)}
          onAdd={() => add(picked.tree, picked.node)}
          onRemove={() => remove(picked.tree, picked.node)}
        />
      ) : (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          {LEGACY_COPY.pickHint}
        </p>
      )}
    </section>
  );
}
