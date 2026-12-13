import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { ITEM_SOURCE_TITLES } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { questsFor } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { itemSourceSections, splitInstanceDrops } from "@mygamingassistant/api-client/wow/lib/itemPages/itemSourceSections";
import { ITEM_SOURCE_SECTION, type ItemSourceSection } from "@mygamingassistant/api-client/wow/types/itemPages/itemSourceSection";
import { noSourceText } from "@mygamingassistant/api-client/wow/lib/itemPages/noSourceText";
import { itemSectionProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/itemSectionProvenance";
import type { ItemPage } from "@mygamingassistant/api-client/wow/types/itemPages/itemPage";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ITEM_TEST_IDS } from "../../../constants/wowItems";
import ContainerList from "../sources/ContainerList";
import DropSection from "../sources/DropSection";
import InstanceDropList from "../sources/InstanceDropList";
import QuestList from "../sources/QuestList";
import VendorList from "../sources/VendorList";
import SectionCard from "../shared/SectionCard";
import CraftedList from "./CraftedList";
import FactionLine from "./FactionLine";
import ItemSourceBlock from "./ItemSourceBlock";

interface ItemHowToGetProps {
  page: ItemPage;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** "How to get it": whose vendors and quests come first, then every known source, most practical first. */
export default function ItemHowToGet({ page, faction, zoneId, level }: ItemHowToGetProps) {
  const { colors, fontSize } = useTheme();
  const { sources, quests, instanceDrops, moreInstanceDrops } = page.sources;
  const { dungeon, raid } = splitInstanceDrops(instanceDrops);
  const yours = questsFor(quests, faction);
  const other = faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const sections = itemSourceSections(page, faction);
  // Whose vendors and quests come first only matters where there are vendors or quests.
  const hasYourSide = sections.some((section) => section === ITEM_SOURCE_SECTION.vendor || section === ITEM_SOURCE_SECTION.quest);

  function body(section: ItemSourceSection) {
    switch (section) {
      case ITEM_SOURCE_SECTION.vendor:
        return <VendorList faction={faction} vendors={sources.vendors} zoneId={zoneId} />;
      case ITEM_SOURCE_SECTION.quest:
        return yours.length > 0 ? <QuestList faction={faction} otherFaction={null} quests={yours} /> : <QuestList faction={faction} otherFaction={other} quests={quests} />;
      case ITEM_SOURCE_SECTION.dungeon:
        return <InstanceDropList drops={dungeon} more={raid.length > 0 ? 0 : moreInstanceDrops} note="" />;
      case ITEM_SOURCE_SECTION.crafted:
        return <CraftedList crafted={page.facts.crafted} />;
      case ITEM_SOURCE_SECTION.drop:
        return sources.drop ? <DropSection drop={sources.drop} faction={faction} level={level} /> : null;
      case ITEM_SOURCE_SECTION.container:
        return <ContainerList faction={faction} level={level} sources={sources} zoneId={zoneId} />;
      case ITEM_SOURCE_SECTION.raid:
        return <InstanceDropList drops={raid} more={moreInstanceDrops} note={RAID_NOTE} />;
    }
  }

  return (
    <View testID={ITEM_TEST_IDS.howToGet}>
      <SectionCard title={ITEM_PAGE_COPY.howToGet}>
        {hasYourSide ? <FactionLine faction={faction} /> : null}
        {sections.length > 0 ? (
          sections.map((section, index) => (
            <ItemSourceBlock isRuled={index > 0} key={`${section}-${index}`} provenance={itemSectionProvenance(section)} title={ITEM_SOURCE_TITLES[section]}>
              {body(section)}
            </ItemSourceBlock>
          ))
        ) : (
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }} testID={ITEM_TEST_IDS.noSources}>
            {noSourceText(page.item.id)}
          </Text>
        )}
      </SectionCard>
    </View>
  );
}
