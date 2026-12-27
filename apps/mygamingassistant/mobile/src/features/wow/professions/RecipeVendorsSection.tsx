import { RECIPE_VENDOR_TEXT, RECIPE_VENDORS_SECTION } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import type { VendorRecipe } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorRecipe";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import RecipeVendorList from "./RecipeVendorList";

interface RecipeVendorsSectionProps {
  recipes: readonly VendorRecipe[];
  place: VendorPlace;
}

/** "Recipe vendors": every vendor-sold recipe of the guide, grouped by vendor. Classic data: Forever may differ. */
export default function RecipeVendorsSection({ recipes, place }: RecipeVendorsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SectionCard title={RECIPE_VENDORS_SECTION.title}>
      <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.vendors}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{RECIPE_VENDORS_SECTION.intro}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {`${PROFESSIONS_MESSAGES.vendorsSourceNote} `}
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </Text>
        {recipes.length === 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RECIPE_VENDOR_TEXT.noVendors}</Text> : <RecipeVendorList place={place} recipes={recipes} />}
      </View>
    </SectionCard>
  );
}
