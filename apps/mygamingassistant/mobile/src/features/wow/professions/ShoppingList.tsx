import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { shoppingListText } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { shoppingLineSource, shoppingTotalText, shoppingView } from "@mygamingassistant/api-client/wow/crafting/shoppingView";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { ResolvedRouteEntry } from "@mygamingassistant/api-client/wow/types/crafting";
import { SHOPPING_SCOPE, type ShoppingScope } from "@mygamingassistant/api-client/wow/types/shopping/shoppingScope";
import { LoadingButton, SEGMENT_ROLE, SegmentedControl, useCopyText, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import FoldingSection from "../shared/FoldingSection";
import ShoppingLines from "./ShoppingLines";
import ShoppingMakeLines from "./ShoppingMakeLines";

interface ShoppingListProps {
  entries: readonly ResolvedRouteEntry[];
  skill: number | null;
  place: CraftPlace;
  professionLabel: string;
  /** The guide's own line under the list, for a profession whose prices aren't shown. */
  note?: string;
  /** Today's prices, once any are known. Each line then shows what it costs. */
  priceBook: PriceBook | null;
}

/** Everything the route still needs, as one list to shop or farm from: closed, under its first items. */
export default function ShoppingList({ entries, skill, place, professionLabel, note, priceBook }: ShoppingListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const copyText = useCopyText();
  const [scope, setScope] = useState<ShoppingScope>(SHOPPING_SCOPE.mine);
  const { list, fromSkill, end, past, top, buyOrFarm, madeByOthers, costOf } = shoppingView(entries, skill, scope, place, professionLabel, priceBook);
  const total = costOf ? shoppingTotalText(list.buy, costOf) : null;
  const summary = past ? SHOPPING_TEXT.nothingLeft : `${top}…`;
  const body = { fontSize: fontSize.sm, color: colors.foreground };
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <FoldingSection actionLabel={PROFESSIONS_MESSAGES.shoppingActionLabel(summary)} summary={summary} testID={PROFESSIONS_TEST_IDS.shopping} title={SHOPPING_TEXT.title}>
      {skill !== null ? (
        <View testID={PROFESSIONS_TEST_IDS.shoppingScope}>
          <SegmentedControl
            accessibilityLabel={SHOPPING_TEXT.scopeLegend}
            onChange={setScope}
            role={SEGMENT_ROLE.radio}
            segments={[
              { value: SHOPPING_SCOPE.mine, label: SHOPPING_TEXT.fromSkill(skill) },
              { value: SHOPPING_SCOPE.all, label: SHOPPING_TEXT.wholeRoute },
            ]}
            value={scope}
          />
        </View>
      ) : null}
      {past ? (
        <Text style={body}>{SHOPPING_TEXT.past(end)}</Text>
      ) : (
        <>
          <LoadingButton
            loadingText={PROFESSIONS_MESSAGES.copying}
            onPress={() => copyText(shoppingListText(list, (line) => shoppingLineSource(line, place)), PROFESSIONS_MESSAGES.shoppingCopied, PROFESSIONS_MESSAGES.shoppingCopyFailed)}
            testID={PROFESSIONS_TEST_IDS.shoppingCopy}
            variant="secondary"
          >
            {SHOPPING_TEXT.copy}
          </LoadingButton>
          <Text style={muted}>{SHOPPING_TEXT.hint}</Text>
          <ShoppingLines costOf={costOf} lines={buyOrFarm} place={place} professionLabel={professionLabel} title={SHOPPING_TEXT.buyOrFarm} />
          <ShoppingLines costOf={costOf} lines={madeByOthers} place={place} professionLabel={professionLabel} title={SHOPPING_TEXT.madeByOthers} />
          {total ? (
            <Text style={{ ...body, fontWeight: "600" }} testID={PROFESSIONS_TEST_IDS.shoppingTotal}>
              {SHOPPING_TEXT.total(total.cost, total.rest)}
            </Text>
          ) : null}
          <ShoppingMakeLines lines={list.make} title={SHOPPING_TEXT.make} />
          <ShoppingMakeLines lines={list.smelt} title={SHOPPING_TEXT.smelt} />
        </>
      )}
      <Text style={{ ...muted, marginTop: spacing.xs }}>{SHOPPING_TEXT.footnote(fromSkill, note)}</Text>
    </FoldingSection>
  );
}
