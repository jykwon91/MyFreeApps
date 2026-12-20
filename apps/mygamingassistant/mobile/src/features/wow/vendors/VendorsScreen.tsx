import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { VENDOR_TEXT, VENDORS_ALL_PARAM } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { VENDOR_ITEMS_CHECK } from "@mygamingassistant/api-client/wow/data/vendors/vendorItemsCheck";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useVendorData } from "@mygamingassistant/api-client/wow/hooks/useVendorData";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { SectionError, SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { VENDORS_MESSAGES, VENDORS_TEST_ID, VENDORS_TEST_IDS, vendorsNoteParagraphs } from "../../../constants/wowVendors";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import AboutPageRow from "../shared/AboutPageRow";
import PlayerSettingsFields from "../shared/PlayerSettingsFields";
import UseCharacterReset from "../shared/UseCharacterReset";
import WowScreenScroll from "../shared/WowScreenScroll";
import VendorResults from "./VendorResults";
import VendorsSkeleton from "./VendorsSkeleton";

/**
 * The website's /wow-forever/vendors page: the gear vendors sell that is worth having for your class, side and level. They are
 * the player's saved ones (set here or from the selected character); "also show weaker items" lives in the route.
 */
export default function VendorsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing, radius, fontSize } = useTheme();
  const state = useVendorData();
  const [player] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const [params, setParams] = useWowSearchParams();
  const showAll = params.get(VENDORS_ALL_PARAM) === "1";
  const level = player.level ?? levelCap();
  // The count is read out for what the reader changed, not when the screen opens.
  const [opening] = useState({ classId: player.classId, faction: player.faction, level: player.level, showAll });
  const hasInteracted = opening.classId !== player.classId || opening.faction !== player.faction || opening.level !== player.level || opening.showAll !== showAll;

  function setShowAll(next: boolean) {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next) out.set(VENDORS_ALL_PARAM, "1");
        else out.delete(VENDORS_ALL_PARAM);
        return out;
      },
      { replace: true },
    );
  }

  return (
    <WowScreenScroll testID={VENDORS_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={vendorsNoteParagraphs(VENDOR_ITEMS_CHECK)} title={VENDORS_MESSAGES.aboutTitle} />
        <View
          style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={VENDORS_TEST_IDS.filters}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{VENDOR_TEXT.subtitle}</Text>
          <UseCharacterReset state={characterDefault} />
          <PlayerSettingsFields />
          <SwitchRow label={VENDORS_MESSAGES.showAll} onValueChange={setShowAll} value={showAll} />
        </View>
        {state.status === "loading" ? <VendorsSkeleton /> : null}
        {state.status === "error" ? (
          <SectionError
            isRetrying={state.retrying}
            message={VENDORS_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={VENDORS_MESSAGES.retry}
            retryingLabel={VENDORS_MESSAGES.retrying}
          />
        ) : null}
        {state.status === "ready" ? <VendorResults classId={player.classId} faction={player.faction} hasInteracted={hasInteracted} level={level} showAll={showAll} state={state} /> : null}
      </View>
    </WowScreenScroll>
  );
}
