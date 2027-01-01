import { resetPriceLabel } from "@mygamingassistant/api-client/wow/crafting/autoPriceText";
import { priceFieldHelper } from "@mygamingassistant/api-client/wow/crafting/priceFieldText";
import { usePriceFieldEdit } from "@mygamingassistant/api-client/wow/hooks/usePriceFieldEdit";
import type { AutoPrice } from "@mygamingassistant/api-client/wow/types/autoPrice";
import { limitTypedText } from "@platform/core/utils/limitTypedText";
import { textLength } from "@platform/core/utils/textLength";
import { FIELD_PRESETS, FormField, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRICE_FIELD_MAX_LENGTH, PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import TextLink from "../shared/TextLink";

interface CraftPriceFieldProps {
  itemId: number;
  name: string;
  /** Your own price in copper; undefined = use the automatic one. */
  value: number | undefined;
  /** The price nobody typed (auction, else worked out); undefined = there is none. */
  auto: AutoPrice | undefined;
  /** "Auction house", "From its materials": where `auto` came from. */
  autoSource: string;
  /** The auction prices are in, so a missing price means nobody sells it yet (not "still loading"). */
  loaded: boolean;
  onCommit: (itemId: number, copper: number | null) => void;
  /** "3 make 1 Greater Astral Essence", under the field. */
  hint?: string;
}

/**
 * One material's price, filled in automatically (its auction price, else one worked out from other prices). Typing your own overrides it;
 * it commits after a pause, on leaving the field and on Done, and says what it read ("= 35s · your price") or what it could not ("Try 1g 20s").
 */
export default function CraftPriceField({ itemId, name, value, auto, autoSource, loaded, onCommit, hint }: CraftPriceFieldProps) {
  const { spacing } = useTheme();
  const { text, change, settle, reset } = usePriceFieldEdit({ itemId, value, auto, onCommit });
  const helper = priceFieldHelper(text, auto, autoSource, loaded);
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.priceField}>
      <FormField
        {...FIELD_PRESETS.code}
        counter={PROFESSIONS_MESSAGES.priceCounter(textLength(text))}
        error={helper.invalid ? helper.message : undefined}
        hint={[helper.invalid ? undefined : helper.message, hint].filter(Boolean).join("\n")}
        label={name}
        maxLength={PRICE_FIELD_MAX_LENGTH}
        onBlur={() => settle(text, true)}
        onChangeText={(next) => change(limitTypedText(text, next, PRICE_FIELD_MAX_LENGTH))}
        onSubmitEditing={() => settle(text, false)}
        returnKeyType="done"
        value={text}
      />
      {value === undefined ? null : <TextLink isAction isSmall label={resetPriceLabel(auto)} onPress={reset} testID={PROFESSIONS_TEST_IDS.priceReset} />}
    </View>
  );
}
