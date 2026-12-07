import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { SHARED_STOCK_NOTE } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { VENDORS_MAX } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { vendorListParts } from "@mygamingassistant/api-client/wow/lib/itemPages/vendorListParts";
import { vendorKey } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorKey";
import type { VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { CAPPED_LIST_MESSAGES } from "../../../constants/wowCappedList";
import VendorRow from "./VendorRow";

interface VendorListProps {
  vendors: readonly VendorSpot[];
  faction: PlayerFaction;
  zoneId: number | null;
}

/** The vendors you can buy from, three first and up to thirty, your zone first; the other faction's are behind a button. */
export default function VendorList({ vendors, faction, zoneId }: VendorListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const { shown, showMore, notListed, hasLimited, other, otherName, otherNoun } = vendorListParts(vendors, faction, zoneId, expanded);
  // The buttons go when pressed, so what they added is said, as a capped list says it.
  useAnnouncement(expanded ? CAPPED_LIST_MESSAGES.showingAll(String(shown.length), "vendors") : undefined, "polite");
  useAnnouncement(showOther ? CAPPED_LIST_MESSAGES.showingAll(String(Math.min(other.length, VENDORS_MAX)), `${otherName} ${otherNoun}`) : undefined, "polite");
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm }}>
      {shown.length > 0 ? (
        shown.map((vendor) => <VendorRow key={vendorKey(vendor)} vendor={vendor} />)
      ) : (
        <Text style={note}>{ITEM_SOURCES_COPY.onlyOtherVendors(otherName)}</Text>
      )}
      {hasLimited ? <Text style={note}>{SHARED_STOCK_NOTE}</Text> : null}
      {notListed > 0 ? <Text style={note}>{ITEM_SOURCES_COPY.moreAcrossWorld(notListed)}</Text> : null}
      {showMore > 0 ? <LoadingButton onPress={() => setExpanded(true)} variant="secondary">{ITEM_SOURCES_COPY.showMoreVendors(showMore)}</LoadingButton> : null}
      {other.length > 0 && !showOther ? (
        <LoadingButton onPress={() => setShowOther(true)} variant="secondary">{ITEM_SOURCES_COPY.showOtherVendors(other.length, otherName, otherNoun)}</LoadingButton>
      ) : null}
      {showOther ? (
        <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {ITEM_SOURCES_COPY.otherVendorsHeading(otherName, otherNoun)}{" "}
            <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.otherVendorsNote}</Text>
          </Text>
          {other.slice(0, VENDORS_MAX).map((vendor) => (
            <VendorRow key={vendorKey(vendor)} vendor={vendor} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
