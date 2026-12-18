import { Download, Leaf } from "lucide-react";
import { Button } from "@platform/ui";
import { downloadHerbalistsAddon } from "@/games/wow-forever/lib/herbalistsAddon/downloadHerbalistsAddon";

/** "Is that player an herbalist?": the MGA Herbalists addon download, what it can and cannot tell and how to install it. Folded away until opened. */
export default function HerbalistsAddonCard() {
  return (
    <details className="rounded-md border border-border bg-card p-3 text-sm" data-testid="herbalists-addon">
      <summary className="min-h-[44px] flex items-center gap-2 cursor-pointer font-medium">
        <Leaf size={18} className="text-primary shrink-0" aria-hidden />
        Herbalists addon: who is gathering herbs, Horde or Alliance
      </summary>
      <div className="space-y-3 pt-2">
        <p>
          The MGA Herbalists addon tells you the moment a player near you starts gathering an herb, whichever faction they are: a chat
          line, a banner and a sound name them and say Horde or Alliance. It remembers them, so their tooltip says "Herbalist" afterwards.
        </p>
        <p>
          The game has no way to show another player's professions, so it can only notice a herb being gathered. It cannot know in advance
          who is an herbalist. It sees players who are your target, your mouseover, on a nameplate or in your group, so it turns
          player nameplates on while you are out in the world (<code>/mgaherb plates off</code> puts them back).
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Download the addon.</li>
          <li>
            Unzip it into <code className="break-all">World of Warcraft\_forever_\Interface\AddOns</code>, so you have{" "}
            <code>AddOns\MGAHerbalists</code> and <code>AddOns\MGAHub</code> folders (MGA Hub is the minimap button and settings every MGA addon shares).
          </li>
          <li>
            Restart the game completely (a new addon or file needs it; <code>/reload</code> is not enough).
          </li>
          <li>
            Turn the alerts or the sound off in the MGA settings, or with <code>/mgaherb off</code> and <code>/mgaherb sound off</code>;{" "}
            <code>/mgaherb list</code> shows who it has seen and <code>/mgaherb clear</code> forgets them.
          </li>
        </ol>
        <Button onClick={downloadHerbalistsAddon} data-testid="herbalists-addon-download">
          <span className="flex items-center gap-2">
            <Download size={16} aria-hidden />
            Download the addon
          </span>
        </Button>
      </div>
    </details>
  );
}
