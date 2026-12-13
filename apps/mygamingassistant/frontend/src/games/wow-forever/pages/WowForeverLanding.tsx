import { AlertBox } from "@platform/ui";
import AdvisorLink from "@/games/wow-forever/components/advisor/AdvisorLink";
import HubAskBox from "@/games/wow-forever/components/hub/HubAskBox";
import WowFeatureGroup from "@/games/wow-forever/components/hub/WowFeatureGroup";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import WowServerStatusSection from "@/games/wow-forever/components/serverStatus/WowServerStatusSection";
import DataRefreshLine from "@/games/wow-forever/components/whatsNew/DataRefreshLine";
import WhatsNewSection from "@/games/wow-forever/components/whatsNew/WhatsNewSection";
import { WHATS_NEW } from "@mygamingassistant/api-client/wow/data/whatsNew";
import { useUpdateDots } from "@mygamingassistant/api-client/wow/hooks/useUpdateDots";
import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";

/** /wow-forever — entry point for the WoW Forever companion pages. */
export default function WowForeverLanding() {
  const { categories, features } = COMPANION_GAMES[WOW_FOREVER_SLUG];
  const updates = useUpdateDots();
  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <div className="space-y-2">
        <WowPageHeader
          title="World of Warcraft: Forever"
          subtitle="World map with directions, profession leveling guides, gear compare and more."
          backTo="/"
          backLabel="Back to games"
        />
        <DataRefreshLine />
      </div>
      <AdvisorLink />
      <HubAskBox />
      <WowServerStatusSection />
      <WhatsNewSection entries={WHATS_NEW} />
      <AlertBox variant="info">
        Much of this is based on Classic Era. Facts are tagged with where they come from — see &ldquo;How to read these
        tags&rdquo; at the bottom of each page.
      </AlertBox>
      {categories.map((category) => (
        <WowFeatureGroup
          key={category.id}
          category={category}
          features={features.filter((f) => f.category === category.id)}
          updates={updates}
        />
      ))}
    </div>
  );
}
