import { useId } from "react";
import FoodContainerList from "@/games/wow-forever/components/food/detail/FoodContainerList";
import FoodVendorList from "@/games/wow-forever/components/food/detail/FoodVendorList";
import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import CraftedByList from "@/games/wow-forever/components/itemPages/CraftedByList";
import InstanceDropList from "@/games/wow-forever/components/itemPages/InstanceDropList";
import ItemDropSection from "@/games/wow-forever/components/itemPages/ItemDropSection";
import ItemQuestList from "@/games/wow-forever/components/itemPages/ItemQuestList";
import ItemSourceSection from "@/games/wow-forever/components/itemPages/ItemSourceSection";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { ITEM_SOURCE_TITLES } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { questsFor } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { isAuctionable } from "@mygamingassistant/api-client/wow/lib/itemPages/auctionable";
import { RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { noSourceText } from "@mygamingassistant/api-client/wow/lib/itemPages/noSourceText";
import { itemSectionProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/itemSectionProvenance";
import { itemSourceSections, splitInstanceDrops } from "@mygamingassistant/api-client/wow/lib/itemPages/itemSourceSections";
import { ITEM_SOURCE_SECTION, type ItemSourceSection as SectionKind } from "@mygamingassistant/api-client/wow/types/itemPages/itemSourceSection";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { ItemPage } from "@mygamingassistant/api-client/wow/types/itemPages/itemPage";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ItemHowToGetProps {
  page: ItemPage;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** "How to get it": every known source, most practical first. */
export default function ItemHowToGet({ page, faction, zoneId, level }: ItemHowToGetProps) {
  const headingId = useId();
  const { sources, quests, instanceDrops, moreInstanceDrops } = page.sources;
  const { dungeon, raid } = splitInstanceDrops(instanceDrops);
  const yours = questsFor(quests, faction);
  const other = faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const sections = itemSourceSections(page, faction);

  function body(section: SectionKind) {
    switch (section) {
      case ITEM_SOURCE_SECTION.vendor:
        return <FoodVendorList vendors={sources.vendors} faction={faction} zoneId={zoneId} />;
      case ITEM_SOURCE_SECTION.quest:
        return yours.length ? (
          <ItemQuestList faction={faction} quests={yours} otherFaction={null} />
        ) : (
          <ItemQuestList faction={faction} quests={quests} otherFaction={other} />
        );
      case ITEM_SOURCE_SECTION.dungeon:
        return <InstanceDropList drops={dungeon} more={raid.length ? 0 : moreInstanceDrops} note="" />;
      case ITEM_SOURCE_SECTION.crafted:
        return <CraftedByList crafted={page.facts.crafted} itemId={page.item.id} auctionable={isAuctionable(page.facts.bind)} faction={faction} zoneId={zoneId} level={level} />;
      case ITEM_SOURCE_SECTION.drop:
        return sources.drop ? <ItemDropSection drop={sources.drop} faction={faction} level={level} /> : null;
      case ITEM_SOURCE_SECTION.container:
        return <FoodContainerList sources={sources} faction={faction} zoneId={zoneId} level={level} />;
      case ITEM_SOURCE_SECTION.raid:
        return <InstanceDropList drops={raid} more={moreInstanceDrops} note={RAID_NOTE} />;
    }
  }

  return (
    <section className={DETAIL_SECTION} aria-labelledby={headingId}>
      <h2 id={headingId} className="text-lg font-semibold">
        {ITEM_PAGE_COPY.howToGet}
      </h2>
      {sections.length ? (
        sections.map((section) => (
          <ItemSourceSection key={section} title={ITEM_SOURCE_TITLES[section]} provenance={itemSectionProvenance(section)}>
            {body(section)}
          </ItemSourceSection>
        ))
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="item-no-sources">
          {noSourceText(page.item.id)}
        </p>
      )}
    </section>
  );
}
