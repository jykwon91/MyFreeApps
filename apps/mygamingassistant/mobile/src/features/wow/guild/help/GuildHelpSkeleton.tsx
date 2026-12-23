import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { useGuildResistRoute } from "@mygamingassistant/api-client/wow/hooks/useGuildResistRoute";
import { LoadingRegion } from "@platform/mobile";
import GuildHelpSkeletonShape from "./GuildHelpSkeletonShape";

interface GuildHelpSkeletonProps {
  /** Only the cards, for while they are ranked or the simulation loads and the filters above them stay in place. */
  cardsOnly?: boolean;
}

/** The Help tab's skeleton on its own (in the tab, or while its code loads): one LoadingRegion round the shape. The guild screen's skeleton uses the shape inside its own. */
export default function GuildHelpSkeleton({ cardsOnly = false }: GuildHelpSkeletonProps) {
  const [route] = useGuildResistRoute();
  return (
    <LoadingRegion label={GUILD_HELP_PHONE_COPY.loading}>
      <GuildHelpSkeletonShape cardsOnly={cardsOnly} isResist={route.isResist} />
    </LoadingRegion>
  );
}
