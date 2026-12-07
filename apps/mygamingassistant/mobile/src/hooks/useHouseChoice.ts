import { PRICE_FACTION_LABEL } from "@mygamingassistant/api-client/wow/data/priceFactions";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { useAnnouncement } from "@platform/mobile";
import { useState } from "react";
import { Keyboard } from "react-native";
import { ITEM_COUNT_ANNOUNCE_DELAY_MS } from "../constants/wowItems";
import { PRICE_MESSAGES } from "../constants/wowPrices";

/**
 * What a screen's house switch does when a house is picked: puts the keyboard away, changes the house, and reads the new
 * house out ("Horde auction house") once. Nothing is read when the screen opens.
 */
export function useHouseChoice(onHouseChange: (house: PriceFaction) => void): (house: PriceFaction) => void {
  const [switchedTo, setSwitchedTo] = useState<string | undefined>(undefined);
  useAnnouncement(switchedTo, "polite", { delayMs: ITEM_COUNT_ANNOUNCE_DELAY_MS });
  return (next) => {
    Keyboard.dismiss();
    setSwitchedTo(PRICE_MESSAGES.houseAnnouncement(PRICE_FACTION_LABEL[next]));
    onHouseChange(next);
  };
}
