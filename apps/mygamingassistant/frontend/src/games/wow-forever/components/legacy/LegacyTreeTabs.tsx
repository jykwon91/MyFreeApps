import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { treeSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import type { LegacyPlan } from "@mygamingassistant/api-client/wow/types/legacy/legacyPlan";
import type { LegacyTree } from "@mygamingassistant/api-client/wow/types/legacy/legacyTree";

interface LegacyTreeTabsProps {
  trees: readonly LegacyTree[];
  plan: LegacyPlan;
  active: number;
  onChange: (tree: number) => void;
}

/** Below `lg` one tree shows at a time: a tab per tree with its points. */
export default function LegacyTreeTabs({ trees, plan, active, onChange }: LegacyTreeTabsProps) {
  const options = trees.map((tree, i) => ({ id: String(i), label: LEGACY_COPY.treeTab(tree.name, treeSpent(plan[i])) }));
  return (
    <SegmentedToggle
      label="Legacy tree"
      options={options}
      value={String(active)}
      onChange={(id) => onChange(Number(id))}
      className="grid w-full grid-cols-3 lg:hidden"
      compact
    />
  );
}
