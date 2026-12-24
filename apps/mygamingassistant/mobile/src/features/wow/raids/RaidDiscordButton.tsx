import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { isHttpsUrl, LoadingButton, useOpenLink } from "@platform/mobile";
import { RAID_MESSAGES } from "../../../constants/wowRaid";

/** [Open in Discord]: the raid's post, where sign-ups happen. It's the screen's main way to act, so it is a full-width button. */
export default function RaidDiscordButton({ url }: { url: string }) {
  const openLink = useOpenLink();
  if (!isHttpsUrl(url)) return null;
  return (
    <LoadingButton accessibilityHint={RAID_MESSAGES.discordHint} onPress={() => openLink(url)}>
      {RAID_PAGE_COPY.openInDiscord}
    </LoadingButton>
  );
}
