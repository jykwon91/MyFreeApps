import { useNavigate } from "react-router-dom";
import { Button } from "@platform/ui";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { showSuccess } from "@mygamingassistant/api-client/wow/lib/platform/notify";

interface CharacterKeepControlsProps {
  slug: string;
  /** "Jason Kwon". */
  name: string;
}

/**
 * Stop using this character for MGA's pages, and forget its name: for a character Blizzard no longer has, and for one
 * that's no use any more. Each shows only where it applies, and says what it keeps.
 */
export default function CharacterKeepControls({ slug, name }: CharacterKeepControlsProps) {
  const navigate = useNavigate();
  const { isInUse, isRemembered, stopUsing, forget } = useCharacterKeeping(slug);
  if (!isInUse && !isRemembered) return null;

  function stop() {
    stopUsing();
    showSuccess(CHARACTER_COPY.stoppedUsing(name));
  }

  function forgetName() {
    forget();
    showSuccess(CHARACTER_COPY.forgot(name));
    // Off this name's page, which would otherwise ask Blizzard for it again.
    navigate(CHARACTER_PAGE_PATH);
  }

  return (
    <div className="space-y-2" data-testid="character-keep">
      {isInUse ? (
        <div className="space-y-1">
          <Button type="button" variant="secondary" size="sm" onClick={stop} className="min-h-[44px] sm:min-h-[36px]">
            {CHARACTER_COPY.stopUsing(name)}
          </Button>
          <p className="text-xs text-muted-foreground">{CHARACTER_COPY.stopUsingNote}</p>
        </div>
      ) : null}
      {isRemembered ? (
        <div className="space-y-1">
          <Button type="button" variant="secondary" size="sm" onClick={forgetName} className="min-h-[44px] sm:min-h-[36px]">
            {CHARACTER_COPY.forgetName(name)}
          </Button>
          <p className="text-xs text-muted-foreground">{CHARACTER_COPY.forgetNote}</p>
        </div>
      ) : null}
    </div>
  );
}
