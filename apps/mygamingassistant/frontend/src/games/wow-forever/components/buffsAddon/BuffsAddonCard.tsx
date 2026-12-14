import { BellRing, Download } from "lucide-react";
import { Button } from "@platform/ui";
import { BUFFS_ADDON_CHECKS } from "@mygamingassistant/api-client/wow/data/buffsAddon/buffsAddonChecks";
import { downloadBuffsAddon } from "@/games/wow-forever/lib/buffsAddon/downloadBuffsAddon";
import { WOW_SYMBOLS } from "@/games/wow-forever/web/wowSymbols";

/** "Never forget a buff": the MGA Buffs addon download, what it watches and how to install it. Folded away until opened. */
export default function BuffsAddonCard() {
  return (
    <details className="rounded-md border border-border bg-card p-3 text-sm" data-testid="buffs-addon">
      <summary className="min-h-[44px] flex items-center gap-2 cursor-pointer font-medium">
        <BellRing size={18} className="text-primary shrink-0" aria-hidden />
        Buff reminder addon: pet, armor, Soulstone, Healthstone, weapon stone, food, party buffs, broken gear and combat alerts
      </summary>
      <div className="space-y-3 pt-2">
        <p>
          The MGA Buffs addon shows a small list with icons when a buff you want is missing or about to run out (3 minutes before, unless
          you pick another time), and when something you&apos;re wearing breaks. A new reminder also flashes mid-screen with a sound. The list hides in combat and while you&apos;re dead, so it only speaks
          when you can do something about it. Some things are loud in combat, in their own big banner: Mycosis in Hyjal Summit, and for Warlocks a countdown while a demon you subjugated
          is about to break free and the moment a Soulstone can go on someone (or yours is running out).
        </p>
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="What it reminds you about">
          {BUFFS_ADDON_CHECKS.map((check) => {
            const Icon = WOW_SYMBOLS[check.icon];
            return (
              <li key={check.id} className="flex gap-2 rounded-md border border-border p-2">
                <Icon size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="font-medium">{check.title}.</span> {check.text}
                </span>
              </li>
            );
          })}
        </ul>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Download the addon.</li>
          <li>
            Unzip it into <code className="break-all">World of Warcraft\_forever_\Interface\AddOns</code>, so you have{" "}
            <code>AddOns\MGABuffs</code> and <code>AddOns\MGAHub</code> folders (MGA Hub is the minimap button and settings every MGA addon shares).
          </li>
          <li>Restart the game (a new addon folder needs it; <code>/reload</code> is not enough). Updating an addon you already have only needs <code>/reload</code>.</li>
          <li>
            Set it up in the MGA settings (right-click the MGA minimap button, or Options &gt; AddOns &gt; MGA): tick what to remind you about, pick how early to warn, and move the list.
          </li>
        </ol>
        <Button onClick={downloadBuffsAddon} data-testid="buffs-addon-download">
          <span className="flex items-center gap-2">
            <Download size={16} aria-hidden />
            Download the addon
          </span>
        </Button>
      </div>
    </details>
  );
}
