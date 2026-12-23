import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useConsumableRecipeLoad } from "@mygamingassistant/api-client/wow/hooks/useConsumableRecipeLoad";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { ownershipOf } from "@mygamingassistant/api-client/wow/lib/owned/ownershipOf";
import { supplyHeldText } from "@mygamingassistant/api-client/wow/lib/owned/supplyHeldText";
import { supplyResetChanges } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyResetChanges";
import { supplyTickState } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyTickState";
import { supplyToggleChanges } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyToggleChanges";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";
import type { SupplyTickChanges } from "@mygamingassistant/api-client/wow/types/raidPrep/supplyTickChanges";
import { LoadingButton, SectionError, useTheme, useToast } from "@platform/mobile";
import { View } from "react-native";
import { CHECKLIST_MESSAGES } from "../../../constants/wowChecklists";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import PriceStatusLine from "../prices/PriceStatusLine";
import RaidSupplyRow from "./RaidSupplyRow";

interface RaidSuppliesStageProps {
  raid: RaidPrepKey;
  rows: readonly ConsumableRow[];
  data: RaidPrepData;
  sources: SourceLookup;
  ticks: Checklist;
  /** What the character carries: a supply in the bags is ticked for you, unless the player says otherwise. */
  owned: OwnedItems;
  /** Told when the player ticks or unticks, for the stage's announcement. */
  onInteract: () => void;
}

/** The raid's consumables: ticks are per raid and cleared for the next run, because they get used up. */
export default function RaidSuppliesStage({ raid, rows, data, sources, ticks, owned, onInteract }: RaidSuppliesStageProps) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const [player] = usePlayerSettings();
  const { status, prices } = useAuctionPrices();
  const recipes = useConsumableRecipeLoad(data.items);
  const context = { recipes: recipes.status === "ready" ? recipes.data : null, isLoadingRecipes: recipes.status === "loading", sources, prices, player };
  /** Saves the changes and hands back the way to take them all back. */
  const apply = ({ on, off }: SupplyTickChanges): (() => void) => {
    const undoOff = off.length > 0 ? ticks.setMany(off, false) : null;
    const undoOn = on.length > 0 ? ticks.setMany(on, true) : null;
    return () => {
      undoOn?.();
      undoOff?.();
    };
  };
  const tickedCount = rows.filter(([id]) => supplyTickState(raid, id, owned, ticks.checked).checked).length;
  const untickAll = () => {
    onInteract();
    const undo = apply(supplyResetChanges(raid, rows, owned, ticks.checked));
    showToast(RAID_PREP_MESSAGES.untickedAll(tickedCount), "success", { label: CHECKLIST_MESSAGES.undo, accessibilityHint: CHECKLIST_MESSAGES.undoHint, onPress: undo });
  };
  return (
    <View style={{ gap: spacing.md }}>
      <PriceStatusLine withoutPrices={RAID_PREP_COPY.withoutPrices} />
      {recipes.status === "error" ? (
        <SectionError isRetrying={recipes.retrying} message={RAID_PREP_MESSAGES.recipesFailed} onRetry={recipes.retry} retryingLabel={RAID_PREP_MESSAGES.retrying} retryLabel={RAID_PREP_MESSAGES.retry} />
      ) : null}
      {rows.map((row) => (
        <RaidSupplyRow
          context={context}
          heldText={supplyHeldText(ownershipOf(owned, row[0]), owned)}
          isLoadingPrices={status === LOAD_STATUS.loading}
          item={data.items[String(row[0])]}
          key={row[0]}
          onToggle={() => {
            onInteract();
            apply(supplyToggleChanges(raid, row[0], owned, ticks.checked));
          }}
          row={row}
          state={supplyTickState(raid, row[0], owned, ticks.checked)}
        />
      ))}
      <LoadingButton disabled={tickedCount === 0} onPress={untickAll} testID={RAID_PREP_TEST_IDS.untickAll} variant="secondary">
        {RAID_PREP_COPY.untickAll}
      </LoadingButton>
    </View>
  );
}
