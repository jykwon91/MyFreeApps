import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { LegalDocumentScreen } from "@platform/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { LEGAL_REQUEST_PARAM, LEGAL_SECTION_PARAM } from "../../constants/legal";
import type { LegalParams } from "../../types/LegalParams";
import { legalDocumentHref } from "./legalDocumentHref";
import { useLegalBackTitle } from "./useLegalBackTitle";

interface LegalRouteProps {
  document: LegalDocument;
}

/** A legal document's screen. A link to the other document opens it, at the section the link names. */
export default function LegalRoute({ document }: LegalRouteProps) {
  const params = useLocalSearchParams<LegalParams>();
  const section = params[LEGAL_SECTION_PARAM];
  const request = params[LEGAL_REQUEST_PARAM];
  const headerBackTitle = useLegalBackTitle();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: document.title, headerBackTitle }} />
      <LegalDocumentScreen
        document={document}
        onOpenDocument={(target, anchor) => router.push(legalDocumentHref(target, anchor))}
        scrollRequest={typeof request === "string" ? request : undefined}
        scrollToSection={typeof section === "string" ? section : undefined}
      />
    </>
  );
}
