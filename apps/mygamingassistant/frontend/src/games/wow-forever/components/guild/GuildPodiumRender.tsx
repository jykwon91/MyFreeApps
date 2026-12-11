import { UserRound } from "lucide-react";
import { useImageFailed } from "@mygamingassistant/api-client/wow/hooks/useImageFailed";
import { characterRenderUrl } from "@mygamingassistant/api-client/wow/lib/character/characterRenderUrl";
import { PODIUM_RENDER_CLASSES } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";

interface GuildPodiumRenderProps {
  slug: string;
  /** Which size: the champion's (1st place, and anyone tied for it), a runner-up's (a size down), or a Firsts card's. */
  variant: keyof typeof PODIUM_RENDER_CLASSES;
}

/**
 * A member in their gear: Blizzard's render. On a podium card, small beside the name on a phone and above it on
 * wide screens; on a Firsts card, a fixed portrait. Decorative (the name is right next to it). When Blizzard has no
 * picture, a plain silhouette keeps the space, so the card doesn't jump.
 */
export default function GuildPodiumRender({ slug, variant }: GuildPodiumRenderProps) {
  const src = characterRenderUrl(slug);
  const { failed, onError } = useImageFailed(src);
  const classes = PODIUM_RENDER_CLASSES[variant];
  if (failed) {
    return (
      <span className={classes.missing} data-testid="guild-podium-render-missing">
        <UserRound aria-hidden className={classes.icon} />
      </span>
    );
  }
  return <img src={src} alt="" className={classes.image} onError={onError} data-testid="guild-podium-render" />;
}
