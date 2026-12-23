import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { CONJURED_ITEMS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { isRaidItemChecked } from "@mygamingassistant/api-client/wow/lib/raidPrep/isRaidItemChecked";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepItem } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepItem";
import type { SupplyTickState } from "@mygamingassistant/api-client/wow/types/raidPrep/supplyTickState";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import { RAID_PREP_ITEM_ICON_SIZE, RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import type { RaidSupplyContext } from "../../../types/RaidSupplyContext";
import { auctionPriceText } from "../../../utils/priceText";
import TickBox from "../checklists/TickBox";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import PriceRow from "../shared/PriceRow";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import RaidSupplyHowTo from "./RaidSupplyHowTo";

interface RaidSupplyRowProps {
  row: ConsumableRow;
  item: RaidPrepItem;
  state: SupplyTickState;
  /** How many the character has and where; null when the bags aren't known. */
  heldText: string | null;
  onToggle: () => void;
  context: RaidSupplyContext;
  /** The auction prices are still on their way: a bar stands where the price will be. */
  isLoadingPrices: boolean;
}

/** One consumable: a tick for what you have, what it's for, its price and how to get it. */
export default function RaidSupplyRow({ row, item, state, heldText, onToggle, context, isLoadingPrices }: RaidSupplyRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [itemId, tier, why] = row;
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const isConjured = CONJURED_ITEMS.has(itemId);
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.supply}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <TickBox accessibilityLabel={OWNED_COPY.haveLabel(item.name)} isChecked={state.checked} onToggle={onToggle} />
        <View style={{ flex: 1 }}>
          <ItemNameWithIcon itemId={itemId} name={item.name} size={RAID_PREP_ITEM_ICON_SIZE} weight="600" />
        </View>
      </View>
      {isRaidItemChecked(itemId) ? <ProvenanceBadge {...RAID_PREP_PROOF.itemChecked} /> : null}
      {heldText ? (
        <Text style={{ fontSize: fontSize.md, fontWeight: state.auto ? "600" : "400", color: state.auto ? colors.foreground : colors.mutedForeground }} testID={RAID_PREP_TEST_IDS.supplyHeld}>
          {heldText}
        </Text>
      ) : null}
      {state.manual ? <Text style={small}>{OWNED_COPY.supplyTickedByYou}</Text> : null}
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RAID_PREP_MESSAGES.tierWhy(tier, why)}</Text>
      <ProvenanceBadge {...RAID_PREP_PROOF.consumable} />
      {isConjured ? (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RAID_PREP_COPY.noAuction}</Text>
      ) : context.prices || isLoadingPrices ? (
        <PriceRow isLoading={isLoadingPrices} label={PRE_BIS_MESSAGES.auctionRow} price={auctionPriceText(auctionCopper(context.prices, itemId))} />
      ) : null}
      <TextLink
        accessibilityLabel={RAID_PREP_MESSAGES.howToLabel(RAID_PREP_COPY.howToGet, item.name)}
        isExpanded={isOpen}
        label={RAID_PREP_COPY.howToGet}
        onPress={() => setIsOpen(!isOpen)}
      />
      {isOpen ? (
        <View testID={RAID_PREP_TEST_IDS.supplyHowTo}>
          <RaidSupplyHowTo context={context} item={item} itemId={itemId} />
        </View>
      ) : null}
    </View>
  );
}
