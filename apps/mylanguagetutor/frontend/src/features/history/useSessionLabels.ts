import { useListLanguagesQuery, useListScenariosQuery } from "@mylanguagetutor/api-client/store/catalogApi";
import type { TutorSession } from "@mylanguagetutor/api-client/types/tutor/tutor-session";

interface SessionLabels {
  scenarioTitle: string;
  languageName: string;
}

/** A session's scenario title and language name from the catalog; the raw slug and code until it arrives. */
export function useSessionLabels(session: Pick<TutorSession, "language_code" | "scenario_slug">): SessionLabels {
  const { data: languages } = useListLanguagesQuery();
  const { data: scenarios } = useListScenariosQuery(session.language_code);
  return {
    scenarioTitle: scenarios?.find((scenario) => scenario.slug === session.scenario_slug)?.title ?? session.scenario_slug,
    languageName: languages?.find((language) => language.code === session.language_code)?.display_name ?? session.language_code,
  };
}
