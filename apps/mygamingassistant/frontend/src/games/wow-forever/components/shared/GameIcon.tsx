import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import { GAME_ICON_GLYPHS } from "@/games/wow-forever/components/shared/gameIconGlyphs";
import { QUALITY_BORDER_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { iconUrl } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { GameIconKind } from "@mygamingassistant/api-client/wow/types/icons/gameIconKind";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";

interface GameIconProps {
  /** Null when the item / spell has no icon in the map — the placeholder shows. */
  icon: WowIcon | null;
  /** What the slot stands for, so the placeholder's glyph can say it. */
  kind?: GameIconKind;
  size: GameIconSize;
  /** The name, or "" when the name is printed next to it (the icon is then decorative). */
  alt: string;
  className?: string;
  /** Draw it at this size from the sm breakpoint up (`size` on phones). */
  smSize?: GameIconSize;
  /** A 2px frame instead of 1px, for icons big enough to carry it. */
  thickBorder?: boolean;
}

/**
 * An in-game icon in a small rounded frame, ringed in the item's quality colour.
 * A missing icon, or one that fails to load, keeps the same box with a glyph for
 * its kind, so rows never shift and no slot is blank.
 */
export default function GameIcon({ icon, kind = "unknown", size, alt, className, smSize, thickBorder = false }: GameIconProps) {
  const src = icon ? iconUrl(icon.fileDataId) : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // A size that changes at sm can't be inline style (it would beat the breakpoint), so it rides CSS variables.
  const responsive = smSize !== undefined;
  const box = responsive
    ? ({ "--icon-size": `${size}px`, "--icon-sm-size": `${smSize}px` } as CSSProperties)
    : { width: size, height: size };
  const boxClass = responsive ? "h-[var(--icon-size)] w-[var(--icon-size)] sm:h-[var(--icon-sm-size)] sm:w-[var(--icon-sm-size)]" : undefined;
  const frame = clsx(
    "shrink-0 overflow-hidden rounded bg-muted align-middle",
    thickBorder ? "border-2" : "border",
    icon?.quality ? QUALITY_BORDER_CLASSES[icon.quality] : "border-border",
    boxClass,
    className,
  );
  if (!src || failedSrc === src) {
    const Glyph = GAME_ICON_GLYPHS[kind];
    return (
      <span
        className={clsx("inline-flex items-center justify-center text-muted-foreground", frame)}
        style={box}
        data-testid="game-icon-placeholder"
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <Glyph aria-hidden className="h-3/4 w-3/4" />
      </span>
    );
  }
  return (
    <span className={clsx("inline-block", frame)} style={box}>
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        aria-hidden={alt ? undefined : true}
        onError={() => setFailedSrc(src)}
        className="block h-full w-full"
        data-testid="game-icon"
      />
    </span>
  );
}
