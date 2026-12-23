import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { LoadingRegion } from "@platform/mobile";
import GuildResistFightSkeletonShape from "./GuildResistFightSkeletonShape";

/** The boss fight while its file loads, with its own "Loading" for a screen reader. */
export default function GuildResistFightSkeleton() {
  return (
    <LoadingRegion label={GUILD_RESIST_PHONE_COPY.loadingFight}>
      <GuildResistFightSkeletonShape />
    </LoadingRegion>
  );
}
