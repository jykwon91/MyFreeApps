import { useMemo } from "react";
import CampObjectsSection from "@/games/wow-forever/components/crafting/CampObjectsSection";
import CraftPricesPanel from "@/games/wow-forever/components/crafting/CraftPricesPanel";
import CraftRouteHeader from "@/games/wow-forever/components/crafting/CraftRouteHeader";
import CraftRouteList from "@/games/wow-forever/components/crafting/CraftRouteList";
import CraftShoppingList from "@/games/wow-forever/components/crafting/CraftShoppingList";
import CraftSkillInput from "@/games/wow-forever/components/crafting/CraftSkillInput";
import CraftSpecPicker from "@/games/wow-forever/components/crafting/CraftSpecPicker";
import CraftSpecRow from "@/games/wow-forever/components/crafting/CraftSpecRow";
import CraftTransmuteList from "@/games/wow-forever/components/crafting/CraftTransmuteList";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import RecipeVendorsSection from "@/games/wow-forever/components/recipeVendors/RecipeVendorsSection";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import { craftVendorRecipes, routeTeachingItems, withRoute } from "@mygamingassistant/api-client/wow/lib/recipeVendors/collectVendorRecipes";
import { useVendorPlace } from "@mygamingassistant/api-client/wow/hooks/useVendorPlace";
import { currentEntryIndex, totalCrafts } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { routeForSpec } from "@mygamingassistant/api-client/wow/crafting/craftSpecs";
import { CRAFTING_FEATURES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingFeatures";
import { CRAFTING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingGuide";
import { CRAFTING_SPECS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingSpecs";
import { CRAFTING_RANKS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import type { CraftingData } from "@mygamingassistant/api-client/wow/types/craftingData";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useCraftingSpec } from "@mygamingassistant/api-client/wow/hooks/useCraftingSpec";
import { usePricedRoute } from "@mygamingassistant/api-client/wow/hooks/usePricedRoute";
import type { CraftingProfession, ResolvedRouteEntry } from "@mygamingassistant/api-client/wow/types/crafting";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface CraftRouteSectionsProps {
  profession: CraftingProfession;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /** Map percent in your zone; null = its middle. */
  position: { x: number; y: number } | null;
  data: CraftingData;
}

/** "Craft Woolen Cape until 95." — what the shown route says for your skill. */
function statusLine(entries: readonly ResolvedRouteEntry[], current: number | null): string | null {
  if (current === null) return null;
  const entry = entries[current];
  if (!entry) return "You're past the end of this route.";
  if (entry.kind === "options") return `You're on the last stretch: ${entry.step.title}.`;
  return `Craft ${entry.recipe.name} until ${entry.step.to}.`;
}

/** The "Leveling route", "Recipe vendors", "Shopping list" and "Camp objects" sections, once the recipe data has loaded. */
export default function CraftRouteSections({ profession, faction, zoneId, level, position, data }: CraftRouteSectionsProps) {
  const guide = CRAFTING_GUIDES[profession];
  const features = CRAFTING_FEATURES[profession];
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  const specs = CRAFTING_SPECS[profession];
  const [spec, setSpec] = useCraftingSpec(profession);
  const priced = usePricedRoute(profession, data, skill, spec);
  const entries = useMemo(() => routeForSpec(priced.entries, specs, spec), [priced.entries, specs, spec]);
  const specNames = new Map((data.file.specs ?? []).map((s) => [s.spell, s.name]));
  const current = currentEntryIndex(entries, skill);
  const currentEntry = current === null ? undefined : entries[current];
  const vendors = useVendorPlace(faction, zoneId, position);
  const place = { sources: data.sources, faction, zoneId, level, file: data.file, vendors };
  const soldRecipes = useMemo(() => craftVendorRecipes(data.file.recipes, data.sources), [data]);
  const vendorRecipes = useMemo(() => withRoute(soldRecipes, routeTeachingItems(entries)), [soldRecipes, entries]);
  const slots = features.enchantSlots ? { excluded: priced.excludedSlots, onToggle: priced.setSlot } : null;
  return (
    <>
      <GuideSection id="route" title="Leveling route" intro={`${guide.routeIntro} About ${totalCrafts(entries)} crafts in all.`}>
        <CraftSkillInput
          skill={skill}
          onChange={setSkill}
          characterDefault={characterDefault}
          currentRowId={currentEntry ? `craft-${currentEntry.step.from}` : null}
          status={statusLine(entries, current)}
        />
        <PriceStatus withoutPrices="showing routes without prices" />
        <CraftPricesPanel
            items={priced.items}
            overrides={priced.overrides.prices}
            auction={priced.auction}
            autoPrices={priced.autoPrices}
            onPrice={priced.overrides.setPrice}
            onReplaceAll={priced.overrides.replaceAll}
            selfMadeNote={guide.pricedFromMaterials ?? ""}
            formulas={priced.formulas}
            knownFormulas={priced.knownFormulas}
            assumedFormulas={priced.assumedFormulas}
            onFormula={priced.setFormula}
            slots={slots}
            place={place}
          />
        <CraftRouteHeader
          shown={priced.shown}
          mode={priced.mode}
          onMode={priced.setMode}
          canProfit={priced.canProfit}
          hasCosts={priced.hasCosts}
          autoPriced={priced.autoPriced}
          materials={priced.materials}
          overridden={priced.overridden}
          total={priced.total}
          reach={priced.reach}
          unknown={priced.unknown}
          stopsAtChoice={priced.stopsAtChoice}
        />
        <a href="#shopping" className="inline-flex items-center text-sm text-primary underline-offset-2 hover:underline min-h-[44px] sm:min-h-0">
          Jump to the shopping list
        </a>
        {specs ? <CraftSpecPicker specs={specs} professionLabel={guide.label} value={spec} onChange={setSpec} /> : null}
        <CraftRouteList
          entries={entries}
          ranks={CRAFTING_RANKS[profession]}
          current={current}
          trainerSkills={data.trainerSkills}
          faction={faction}
          profession={profession}
          professionLabel={guide.label}
          place={place}
          fork={
            specs
              ? {
                  skill: specs.forkAt,
                  row: <CraftSpecRow specs={specs} records={data.file.specs ?? []} sources={data.sources} faction={faction} chosen={spec} />,
                }
              : null
          }
          specNames={specNames}
          showEffects={features.effects}
          priceBook={priced.priceBook}
        />
        {features.transmutes ? (
          <CraftTransmuteList recipes={data.file.recipes} trainerSkills={data.trainerSkills} profession={profession} professionLabel={guide.label} place={place} />
        ) : null}
      </GuideSection>
      <RecipeVendorsSection recipes={vendorRecipes} place={vendors} />
      <GuideSection id="shopping" title="Shopping list" intro="Everything the route needs, so you can gather or buy it in one go.">
        <CraftShoppingList
          entries={entries}
          skill={skill}
          place={place}
          professionLabel={guide.label}
          note={guide.shoppingNote}
          priceBook={priced.priceBook}
        />
      </GuideSection>
      <CampObjectsSection recipes={data.file.recipes} place={place} professionLabel={guide.label} />
    </>
  );
}
