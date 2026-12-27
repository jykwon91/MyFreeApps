import { currentEntryIndex, totalCrafts } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { routeForSpec } from "@mygamingassistant/api-client/wow/crafting/craftSpecs";
import { routeIntroText } from "@mygamingassistant/api-client/wow/data/professions/professionCopy";
import { CRAFTING_FEATURES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingFeatures";
import { CRAFTING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingGuide";
import { CRAFTING_SPECS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingSpecs";
import { CRAFTING_RANKS } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useCraftingSpec } from "@mygamingassistant/api-client/wow/hooks/useCraftingSpec";
import { craftVendorRecipes, routeTeachingItems, withRoute } from "@mygamingassistant/api-client/wow/lib/recipeVendors/collectVendorRecipes";
import { useVendorPlace } from "@mygamingassistant/api-client/wow/hooks/useVendorPlace";
import { usePricedRoute } from "@mygamingassistant/api-client/wow/hooks/usePricedRoute";
import { routeStatusLine } from "@mygamingassistant/api-client/wow/lib/professions/routeStatusLine";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { CraftingData } from "@mygamingassistant/api-client/wow/types/craftingData";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import PriceStatusLine from "../prices/PriceStatusLine";
import SectionCard from "../shared/SectionCard";
import SkillInputCard from "../shared/SkillInputCard";
import CraftCostHeader from "./CraftCostHeader";
import CraftPricesPanel from "./CraftPricesPanel";
import CampObjectsSection from "./CampObjectsSection";
import CraftRouteList from "./CraftRouteList";
import CraftSpecPicker from "./CraftSpecPicker";
import CraftSpecRow from "./CraftSpecRow";
import CraftTransmuteList from "./CraftTransmuteList";
import RecipeVendorsSection from "./RecipeVendorsSection";
import ShoppingSection from "./ShoppingSection";

interface CraftingRouteProps {
  profession: CraftingProfession;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /** Map percent in the player's zone; null = its middle. */
  position: { x: number; y: number } | null;
  data: CraftingData;
}

/** "Leveling route", once the profession's recipe data has loaded: your skill, the prices' source, the cost, the specialization and every row. */
export default function CraftingRoute({ profession, faction, zoneId, level, position, data }: CraftingRouteProps) {
  const { colors, spacing, fontSize } = useTheme();
  const guide = CRAFTING_GUIDES[profession];
  const features = CRAFTING_FEATURES[profession];
  const specs = CRAFTING_SPECS[profession];
  const [skill, setSkill, characterDefault] = useCraftingSkill(profession);
  const [spec, setSpec] = useCraftingSpec(profession);
  const priced = usePricedRoute(profession, data, skill, spec);
  const entries = useMemo(() => routeForSpec(priced.entries, specs, spec), [priced.entries, specs, spec]);
  const current = currentEntryIndex(entries, skill);
  const vendors = useVendorPlace(faction, zoneId, position);
  const place: CraftPlace = { sources: data.sources, faction, zoneId, level, file: data.file, vendors };
  const soldRecipes = useMemo(() => craftVendorRecipes(data.file.recipes, data.sources), [data]);
  const vendorRecipes = useMemo(() => withRoute(soldRecipes, routeTeachingItems(entries)), [soldRecipes, entries]);
  const fork = specs ? { skill: specs.forkAt, row: <CraftSpecRow chosen={spec} faction={faction} records={data.file.specs ?? []} sources={data.sources} specs={specs} /> } : null;
  const slots = features.enchantSlots ? { excluded: priced.excludedSlots, onToggle: priced.setSlot } : null;
  return (
    <>
      <SectionCard title={PROFESSIONS_MESSAGES.route}>
        <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.route}>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{routeIntroText(guide.routeIntro, totalCrafts(entries))}</Text>
          <SkillInputCard
            characterDefault={characterDefault}
            hint={PROFESSIONS_MESSAGES.skillHint}
            label={PROFESSIONS_MESSAGES.skillLabel}
            onChange={setSkill}
            skill={skill}
            status={routeStatusLine(entries, current) ?? PROFESSIONS_MESSAGES.skillEmpty}
            statusTestID={PROFESSIONS_TEST_IDS.status}
            testID={PROFESSIONS_TEST_IDS.skill}
          />
          <PriceStatusLine withoutPrices={PROFESSIONS_MESSAGES.withoutPrices} />
          <CraftPricesPanel
            assumedFormulas={priced.assumedFormulas}
            auction={priced.auction}
            autoPrices={priced.autoPrices}
            formulas={priced.formulas}
            items={priced.items}
            knownFormulas={priced.knownFormulas}
            onFormula={priced.setFormula}
            onPrice={priced.overrides.setPrice}
            onReplaceAll={priced.overrides.replaceAll}
            onRestore={priced.overrides.restoreMissing}
            overrides={priced.overrides.prices}
            place={place}
            selfMadeNote={guide.pricedFromMaterials ?? ""}
            slots={slots}
          />
          <CraftCostHeader mode={priced.mode} onMode={priced.setMode} route={priced} />
          {specs ? <CraftSpecPicker onChange={setSpec} professionLabel={guide.label} specs={specs} value={spec} /> : null}
          <CraftRouteList
            fork={fork}
            current={current}
            entries={entries}
            faction={faction}
            place={place}
            priceBook={priced.priceBook}
            profession={profession}
            professionLabel={guide.label}
            ranks={CRAFTING_RANKS[profession]}
            showEffects={features.effects}
            trainerSkills={data.trainerSkills}
            zoneId={zoneId}
          />
          {features.transmutes ? (
            <CraftTransmuteList place={place} profession={profession} professionLabel={guide.label} recipes={data.file.recipes} trainerSkills={data.trainerSkills} />
          ) : null}
        </View>
      </SectionCard>
      <RecipeVendorsSection place={vendors} recipes={vendorRecipes} />
      <ShoppingSection entries={entries} note={guide.shoppingNote} place={place} priceBook={priced.priceBook} professionLabel={guide.label} skill={skill} />
      <CampObjectsSection place={place} professionLabel={guide.label} recipes={data.file.recipes} />
    </>
  );
}
