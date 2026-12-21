import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { useClientItems } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { MAX_COMPARE_ITEMS, useCompareItems } from "@mygamingassistant/api-client/wow/hooks/useCompareItems";
import { useCompareSettings } from "@mygamingassistant/api-client/wow/hooks/useCompareSettings";
import { sameItemPositions } from "@mygamingassistant/api-client/wow/lib/sameItemPositions";
import { compareItems } from "@mygamingassistant/api-client/wow/scoring/compareItems";
import { describeWeights } from "@mygamingassistant/api-client/wow/scoring/describeWeights";
import { LoadingButton } from "@platform/mobile";
import { useMemo, useRef, type ComponentRef } from "react";
import type { View } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import CompareClientData from "./CompareClientData";
import CompareDisclaimer from "./CompareDisclaimer";
import CompareItemCard from "./CompareItemCard";
import CompareResult from "./CompareResult";
import CompareResultBar from "./CompareResultBar";
import CompareSettings from "./CompareSettings";

/**
 * The website's /wow-forever/compare page: score two to six items for a class and spec and see which is better. Nothing is
 * saved but the settings; the items are for this visit.
 */
export default function CompareScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [settings, updateSettings] = useCompareSettings();
  const { items, addItem, removeItem, replaceItem, canAdd, canRemove } = useCompareItems();
  // The item list loads as the screen opens, so a search has it ready and the footer can name its build.
  const list = useClientItems();
  const result = useMemo(() => compareItems(items, settings), [items, settings]);
  const sameAs = useMemo(() => sameItemPositions(items), [items]);
  const resultRef = useRef<ComponentRef<typeof View>>(null);
  return (
    <WowFormScroll bar={<CompareResultBar result={result} resultRef={resultRef} />} testID={COMPARE_TEST_IDS.screen}>
      <CompareSettings onChange={updateSettings} settings={settings} />
      <CompareDisclaimer />
      {items.map((item, index) => (
        <CompareItemCard
          canRemove={canRemove}
          item={item}
          key={item.id}
          list={list}
          onChange={replaceItem}
          onRemove={removeItem}
          position={index + 1}
          sameAsPosition={sameAs[index]}
          settings={settings}
        />
      ))}
      {canAdd ? <LoadingButton onPress={addItem} variant="secondary">{COMPARE_COPY.addItem(MAX_COMPARE_ITEMS)}</LoadingButton> : null}
      <CompareResult result={result} resultRef={resultRef} weightsLabel={describeWeights(settings, result.weightSource)} />
      <CompareClientData list={list} />
    </WowFormScroll>
  );
}
