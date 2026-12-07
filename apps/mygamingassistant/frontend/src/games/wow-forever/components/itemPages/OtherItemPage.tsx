import { Link } from "react-router-dom";
import OtherItemBlock from "@/games/wow-forever/components/itemPages/OtherItemBlock";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { REPUTATION_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { OtherItem } from "@mygamingassistant/api-client/wow/types/itemPages/otherItem";

interface OtherItemPageProps {
  item: OtherItem;
  clientBuild: string;
  backTo: string;
  backLabel: string;
}

/** The page of a reward item that isn't gear: what it does and what it takes to buy it. */
export default function OtherItemPage({ item, clientBuild, backTo, backLabel }: OtherItemPageProps) {
  return (
    <div className="space-y-4" data-testid="other-item-page">
      <WowPageHeader title={item.name} subtitle={ITEM_PAGE_COPY.otherSubtitle} backTo={backTo} backLabel={backLabel} />
      <OtherItemBlock item={item} showVendorPrice />
      <p className="text-sm">
        <Link to={REPUTATION_PAGE_PATH} className="inline-flex min-h-11 items-center text-primary underline-offset-2 hover:underline">
          {ITEM_PAGE_COPY.otherSeeVendors}
        </Link>
      </p>
      <p className="text-xs text-muted-foreground">{ITEM_PAGE_COPY.otherBuild(clientBuild)}</p>
    </div>
  );
}
