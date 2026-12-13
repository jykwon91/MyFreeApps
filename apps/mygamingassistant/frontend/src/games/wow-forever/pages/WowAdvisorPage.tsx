import { Link } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import AdvisorAdvice from "@/games/wow-forever/components/advisor/AdvisorAdvice";
import AdvisorFreshnessPanel from "@/games/wow-forever/components/advisor/AdvisorFreshnessPanel";
import AdvisorSkeleton from "@/games/wow-forever/components/advisor/AdvisorSkeleton";
import AdvisorUpload from "@/games/wow-forever/components/advisor/AdvisorUpload";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { ADVISOR_TAGLINE, ADVISOR_TITLE } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { useAdvisor } from "@mygamingassistant/api-client/wow/hooks/useAdvisor";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";

/** /wow-forever/advisor — what the selected character isn't doing and should be, ranked. */
export default function WowAdvisorPage() {
  useDocumentTitle(`${ADVISOR_TITLE} · WoW Forever`);
  const [settings, update] = useGearSettings();
  const state = useAdvisor(settings);
  const { name } = useSelectedCharacter();

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <WowPageHeader
        title={name ? `${ADVISOR_TITLE}: ${name}` : ADVISOR_TITLE}
        subtitle={ADVISOR_TAGLINE}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      {state.status === "no-character" ? (
        <div className="rounded-xl border bg-card p-4 space-y-2 text-sm">
          <p>Choose your character first: look it up by name, then pick &ldquo;Use for MGA&apos;s pages&rdquo;.</p>
          <Link to={CHARACTER_PAGE_PATH} className="inline-flex min-h-[44px] items-center text-primary underline underline-offset-2">
            Find my character
          </Link>
        </div>
      ) : (
        <GearSettingsBar settings={settings} onChange={update} preRaid />
      )}
      {state.status === "loading" ? <AdvisorSkeleton /> : null}
      {state.status === "error" ? (
        <LoadErrorRetry message="Couldn't work out your advice. Check your connection and try again." onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "ready" ? (
        <>
          <AdvisorFreshnessPanel freshness={state.freshness} />
          <AdvisorAdvice advice={state.advice} />
        </>
      ) : null}
      {name && state.status !== "no-character" ? <AdvisorUpload fullName={name} /> : null}
    </div>
  );
}
