import { useEffect } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import AdvisorLink from "@/games/wow-forever/components/advisor/AdvisorLink";
import CharacterLookupForm from "@/games/wow-forever/components/character/CharacterLookupForm";
import CharacterSheet from "@/games/wow-forever/components/character/CharacterSheet";
import { CHARACTER_DEFAULT_BACK, CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useNewestCharacterOnOpen } from "@/games/wow-forever/hooks/useNewestCharacterOnOpen";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { characterSlugFromName } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { isLookupOnly } from "@mygamingassistant/api-client/wow/lib/character/lookupOnlyState";
import { parseBackLink } from "@mygamingassistant/api-client/wow/lib/shared/backLinkState";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/** /wow-forever/character[/:slug] — your character's picture and gear, from Blizzard, by name. */
export default function WowCharacterPage() {
  useDocumentTitle("Your character · WoW Forever");
  const { slug: rawSlug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  // Kept through a lookup so the back arrow still returns to wherever the visitor came from (the guild page).
  const { state } = useLocation();
  const cameFrom = parseBackLink(state);
  const back = cameFrom ?? CHARACTER_DEFAULT_BACK;
  const [recent, remember] = useRecentCharacters();
  const newestOnOpen = useNewestCharacterOnOpen(recent);
  const slug = rawSlug ? characterSlugFromName(rawSlug) : null;
  const { data, error, isFetching } = useGetCharacterQuery(slug ?? "", { skip: slug === null });
  const shown = data && data.slug === slug ? data : undefined;

  // Remembered only once Blizzard knows the name, so a typo never becomes a chip.
  useEffect(() => {
    if (shown) remember(shown.slug);
  }, [shown, remember]);

  // Forgetting a name lands here, and must not open another: the visitor is choosing.
  if (!rawSlug && newestOnOpen && !isLookupOnly(state)) return <Navigate to={`${CHARACTER_PAGE_PATH}/${newestOnOpen}`} state={cameFrom ?? undefined} replace />;

  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-5xl">
      <WowPageHeader
        title={CHARACTER_COPY.title}
        subtitle="Your character's look and gear, with the stats each item rolled — straight from Blizzard, no login."
        backTo={back.backTo}
        backLabel={back.backLabel}
      />
      <CharacterLookupForm
        recent={recent}
        currentSlug={slug}
        busy={isFetching}
        onLookup={(next) => navigate(`${CHARACTER_PAGE_PATH}/${next}`, { state: cameFrom ?? undefined })}
      />
      <AdvisorLink />
      <CharacterSheet slug={slug} rawSlug={rawSlug} shown={shown} error={error} isFetching={isFetching} />
    </div>
  );
}
