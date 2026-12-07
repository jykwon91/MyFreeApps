import { PRICE_FACTION_LABEL, PRICE_FACTIONS } from "@mygamingassistant/api-client/wow/data/priceFactions";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { SegmentedControl } from "@platform/mobile";
import { View } from "react-native";
import { PRICE_MESSAGES } from "../../../constants/wowPrices";

const SEGMENTS = PRICE_FACTIONS.map((faction) => ({ value: faction, label: PRICE_FACTION_LABEL[faction] }));

interface HouseSwitchProps {
  value: PriceFaction;
  onChange: (next: PriceFaction) => void;
  /** The screen's own name for the switch, which its loading outline and tests find it by. */
  testID: string;
}

/** Alliance / Horde / Blackwater: each faction's auction houses have their own prices, so this decides whose these are. */
export default function HouseSwitch({ value, onChange, testID }: HouseSwitchProps) {
  return (
    <View testID={testID}>
      <SegmentedControl accessibilityLabel={PRICE_MESSAGES.houseLegend} onChange={onChange} role="radio" segments={SEGMENTS} value={value} />
    </View>
  );
}
