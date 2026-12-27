import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@platform/ui";
import VendorGroupCard from "@/games/wow-forever/components/recipeVendors/VendorGroupCard";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { SHARED_STOCK_NOTE } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { FIRST_VENDOR_GROUPS, PRICE_NOTE, RECIPE_VENDOR_TEXT, SET_LOCATION_PROMPT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { groupRecipeVendors, otherFactionOnly } from "@mygamingassistant/api-client/wow/lib/recipeVendors/groupRecipeVendors";
import { otherFactionName } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import type { VendorRecipe } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorRecipe";

interface RecipeVendorListProps {
  recipes: readonly VendorRecipe[];
  place: VendorPlace;
}

/** Vendors you can buy from, best trip first; the rest behind "Show all", the other faction's behind its own toggle. */
export default function RecipeVendorList({ recipes, place }: RecipeVendorListProps) {
  const [showAll, setShowAll] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const { yours, other } = useMemo(() => groupRecipeVendors(recipes, place), [recipes, place]);
  const theirsOnly = useMemo(() => otherFactionOnly(recipes, place), [recipes, place]);
  const limited = useMemo(() => recipes.some((r) => r.vendors.some((v) => v.limited)), [recipes]);
  const shown = showAll ? yours : yours.slice(0, FIRST_VENDOR_GROUPS);
  const otherName = otherFactionName(place.faction);
  return (
    <div className="space-y-3">
      {place.here === null ? (
        <p className="text-sm text-muted-foreground">
          {SET_LOCATION_PROMPT.lead}{" "}
          <Link to={SET_LOCATION_PROMPT.href} className={DETAIL_LINK}>
            {SET_LOCATION_PROMPT.link}
          </Link>{" "}
          {SET_LOCATION_PROMPT.tail}
        </p>
      ) : null}
      <ul className="space-y-2" aria-label={RECIPE_VENDOR_TEXT.yourVendorsLabel}>
        {shown.map((group) => (
          <VendorGroupCard key={group.key} group={group} />
        ))}
      </ul>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>{PRICE_NOTE}</p>
        {limited ? <p>{SHARED_STOCK_NOTE}</p> : null}
        {theirsOnly.length > 0 ? (
          <p>
            {RECIPE_VENDOR_TEXT.otherFactionOnly(otherName, theirsOnly.map((r) => r.name))}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {yours.length > shown.length ? (
          <Button variant="secondary" onClick={() => setShowAll(true)}>
            {RECIPE_VENDOR_TEXT.showAll(yours.length)}
          </Button>
        ) : null}
        {other.length > 0 && !showOther ? (
          <Button variant="ghost" onClick={() => setShowOther(true)}>
            {RECIPE_VENDOR_TEXT.showOther(other.length, otherName)}
          </Button>
        ) : null}
      </div>
      {showOther ? (
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          <p className="text-sm font-medium">
            {RECIPE_VENDOR_TEXT.otherVendorsHeading(otherName)} <span className="font-normal text-muted-foreground">— {RECIPE_VENDOR_TEXT.otherVendorsNote}</span>
          </p>
          <ul className="space-y-2" aria-label={RECIPE_VENDOR_TEXT.otherVendorsLabel(otherName)}>
            {other.map((group) => (
              <VendorGroupCard key={group.key} group={group} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
