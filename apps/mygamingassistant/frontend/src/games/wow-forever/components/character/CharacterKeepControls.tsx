import { useLocation, useNavigate } from "react-router-dom";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { withLookupOnly } from "@mygamingassistant/api-client/wow/lib/character/lookupOnlyState";
import { showSuccess } from "@mygamingassistant/api-client/wow/lib/platform/notify";
import KeepAction from "@/games/wow-forever/components/character/KeepAction";

interface CharacterKeepControlsProps {
  slug: string;
  /** "Test Character". */
  name: string;
}

/**
 * Stop using this character for MGA's pages, and forget its name: for a character Blizzard no longer has, and for one
 * that's no use any more. Each shows only where it applies (a name in use is stopped before it is forgotten), and says
 * what it keeps.
 */
export default function CharacterKeepControls({ slug, name }: CharacterKeepControlsProps) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { isInUse, canForget, stopUsing, forget } = useCharacterKeeping(slug);
  if (!isInUse && !canForget) return null;

  function stop() {
    stopUsing();
    showSuccess(CHARACTER_COPY.stoppedUsing(name));
  }

  function forgetName() {
    forget();
    showSuccess(CHARACTER_COPY.forgot(name));
    // Off this name's page, which would otherwise ask Blizzard for it again, and replacing it so Back doesn't return to
    // it. The bare page must not open the newest name left: the visitor is choosing.
    navigate(CHARACTER_PAGE_PATH, { replace: true, state: withLookupOnly(state) });
  }

  return (
    <div className="space-y-2" data-testid="character-keep">
      {isInUse ? (
        <KeepAction note={CHARACTER_COPY.stopUsingNote} onClick={stop}>
          {CHARACTER_COPY.stopUsing(name)}
        </KeepAction>
      ) : null}
      {canForget ? (
        <KeepAction note={CHARACTER_COPY.forgetNote} onClick={forgetName}>
          {CHARACTER_COPY.forgetName(name)}
        </KeepAction>
      ) : null}
    </div>
  );
}
