import { PRICE_NOTE, RECIPE_VENDOR_TEXT, FIRST_VENDOR_GROUPS, SET_LOCATION_PROMPT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { SHARED_STOCK_NOTE } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { groupRecipeVendors, otherFactionOnly } from "@mygamingassistant/api-client/wow/lib/recipeVendors/groupRecipeVendors";
import { otherFactionName, setLocationText } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import type { VendorRecipe } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorRecipe";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import VendorGroupCard from "./VendorGroupCard";

interface RecipeVendorListProps {
  recipes: readonly VendorRecipe[];
  place: VendorPlace;
}

/** Vendors you can buy from, best trip first; the rest behind "Show all", the other faction's behind its own button. */
export default function RecipeVendorList({ recipes, place }: RecipeVendorListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [showAll, setShowAll] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const { yours, other } = useMemo(() => groupRecipeVendors(recipes, place), [recipes, place]);
  const theirsOnly = useMemo(() => otherFactionOnly(recipes, place), [recipes, place]);
  const limited = useMemo(() => recipes.some((recipe) => recipe.vendors.some((vendor) => vendor.limited)), [recipes]);
  const shown = showAll ? yours : yours.slice(0, FIRST_VENDOR_GROUPS);
  const otherName = otherFactionName(place.faction);
  // The buttons go when pressed, so what they added is said.
  useAnnouncement(showAll ? RECIPE_VENDOR_TEXT.showingAll(yours.length) : undefined, "polite");
  useAnnouncement(showOther ? RECIPE_VENDOR_TEXT.showingOther(other.length, otherName) : undefined, "polite");
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.md }}>
      {place.here === null ? (
        <WowLink href={SET_LOCATION_PROMPT.href}>{(open) => <TextLink isSmall label={setLocationText()} onPress={open} />}</WowLink>
      ) : null}
      {shown.map((group) => (
        <VendorGroupCard group={group} key={group.key} />
      ))}
      <View style={{ gap: spacing.xs }}>
        <Text style={note}>{PRICE_NOTE}</Text>
        {limited ? <Text style={note}>{SHARED_STOCK_NOTE}</Text> : null}
        {theirsOnly.length > 0 ? <Text style={note}>{RECIPE_VENDOR_TEXT.otherFactionOnly(otherName, theirsOnly.map((recipe) => recipe.name))}</Text> : null}
      </View>
      {yours.length > shown.length ? (
        <LoadingButton onPress={() => setShowAll(true)} variant="secondary">
          {RECIPE_VENDOR_TEXT.showAll(yours.length)}
        </LoadingButton>
      ) : null}
      {other.length > 0 && !showOther ? (
        <LoadingButton onPress={() => setShowOther(true)} variant="ghost">
          {RECIPE_VENDOR_TEXT.showOther(other.length, otherName)}
        </LoadingButton>
      ) : null}
      {showOther ? (
        <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {RECIPE_VENDOR_TEXT.otherVendorsHeading(otherName)} <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{`— ${RECIPE_VENDOR_TEXT.otherVendorsNote}`}</Text>
          </Text>
          {other.map((group) => (
            <VendorGroupCard group={group} key={group.key} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
