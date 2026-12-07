import { PRICE_FACTION_LABEL, PRICE_FACTIONS } from "@mygamingassistant/api-client/wow/data/priceFactions";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { SegmentedControl } from "@platform/mobile";
import { View } from "react-native";
import { AUCTION_MESSAGES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";

const SEGMENTS = PRICE_FACTIONS.map((faction) => ({ value: faction, label: PRICE_FACTION_LABEL[faction] }));

interface HouseSwitchProps {
  value: PriceFaction;
  onChange: (next: PriceFaction) => void;
}

/** Alliance / Horde / Blackwater: each faction's auction houses have their own prices, so this decides whose these are. */
export default function HouseSwitch({ value, onChange }: HouseSwitchProps) {
  return (
    <View testID={AUCTION_TEST_IDS.houseSwitch}>
      <SegmentedControl accessibilityLabel={AUCTION_MESSAGES.houseLegend} onChange={onChange} role="radio" segments={SEGMENTS} value={value} />
    </View>
  );
}
