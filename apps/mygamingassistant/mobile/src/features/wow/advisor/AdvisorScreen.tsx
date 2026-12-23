import { ADVISOR_COPY, ADVISOR_TAGLINE } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { useAdvisor } from "@mygamingassistant/api-client/wow/hooks/useAdvisor";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";
import { hasKeptFiles } from "@mygamingassistant/api-client/wow/lib/advisor/hasKeptFiles";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { SectionError, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { RETRY_MESSAGES } from "../../../constants/retry";
import { ADVISOR_MESSAGES, ADVISOR_TEST_IDS, ADVISOR_TITLE } from "../../../constants/wowAdvisor";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useAdvisorAnnouncement } from "../../../hooks/useAdvisorAnnouncement";
import { useGearSettings } from "../../../hooks/useGearSettings";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import GearSettingsCard from "../gear/GearSettingsCard";
import WowFormScroll from "../shared/WowFormScroll";
import AdvisorAdvice from "./AdvisorAdvice";
import AdvisorFreshness from "./AdvisorFreshness";
import AdvisorNoCharacter from "./AdvisorNoCharacter";
import AdvisorSkeleton from "./AdvisorSkeleton";
import AdvisorUpload from "./AdvisorUpload";

/**
 * The website's /wow-forever/advisor page: what the selected character isn't doing and should be, ranked. The website puts the file upload last;
 * on a phone, the advice is long, so with no files kept when the screen opens the upload (and how to get the files here) is above it, and
 * it stays where it was put for the rest of the visit, so a card never jumps under a finger when the files are read.
 */
export default function AdvisorScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing, fontSize } = useTheme();
  const [settings, update, characterDefault] = useGearSettings();
  const state = useAdvisor(settings);
  const { name } = useSelectedCharacter();
  const [uploads] = useAdvisorUploads();
  const [isFirstTime] = useState(() => !hasKeptFiles(uploads, name));
  const changed = useAdvisorAnnouncement(state);
  const change = (patch: Partial<GearSettings>) => {
    changed();
    update(patch);
  };
  const upload = name && state.status !== "no-character" ? <AdvisorUpload fullName={name} isFirstTime={isFirstTime} onChanged={changed} /> : null;
  return (
    <WowFormScroll testID={ADVISOR_TEST_IDS.screen}>
      <View style={{ gap: spacing.xs }} testID={ADVISOR_TEST_IDS.heading}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
          {name ? ADVISOR_MESSAGES.heading(name) : ADVISOR_TITLE}
        </Text>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ADVISOR_TAGLINE}</Text>
      </View>
      {state.status === "no-character" ? <AdvisorNoCharacter /> : null}
      {state.status !== "no-character" ? <GearSettingsCard characterDefault={characterDefault} isPreRaid onChange={change} settings={settings} testID={ADVISOR_TEST_IDS.settings} /> : null}
      {isFirstTime ? upload : null}
      {state.status === "loading" ? <AdvisorSkeleton /> : null}
      {state.status === "error" ? (
        <View testID={ADVISOR_TEST_IDS.loadProblem}>
          <SectionError isRetrying={state.retrying} message={ADVISOR_COPY.loadError} onRetry={state.retry} retryLabel={RETRY_MESSAGES.retry} retryingLabel={RETRY_MESSAGES.retrying} />
        </View>
      ) : null}
      {state.status === "ready" ? (
        <>
          <AdvisorFreshness freshness={state.freshness} />
          <AdvisorAdvice advice={state.advice} />
        </>
      ) : null}
      {isFirstTime ? null : upload}
    </WowFormScroll>
  );
}
