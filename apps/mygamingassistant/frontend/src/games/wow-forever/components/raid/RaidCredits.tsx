import { RAID_FOCUS_RING_CLASS } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_CREDIT_LINKS, RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";

const LINK_CLASS = `underline underline-offset-2 ${RAID_FOCUS_RING_CLASS}`;

/** The icons' and banners' credit, which their licence (CC BY 3.0) asks for. */
export default function RaidCredits() {
  return (
    <p className="text-xs text-muted-foreground">
      {RAID_PAGE_COPY.creditsPrefix}{" "}
      <a href={RAID_CREDIT_LINKS.icons.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {RAID_CREDIT_LINKS.icons.label}
      </a>{" "}
      {RAID_PAGE_COPY.creditsMiddle}{" "}
      <a href={RAID_CREDIT_LINKS.licence.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        {RAID_CREDIT_LINKS.licence.label}
      </a>
      {RAID_PAGE_COPY.creditsSuffix}
    </p>
  );
}
