import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { RAID_TEST_IDS } from "../../../constants/wowRaid";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import RaidLinkCard from "./RaidLinkCard";

/** The phone's page for opening a raid from its link (the website's raid page is reached from the raid's Discord post). Nothing is requested or kept here. */
export default function RaidsEntryScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowFormScroll testID={RAID_TEST_IDS.entryScreen}>
      <RaidLinkCard />
    </WowFormScroll>
  );
}
