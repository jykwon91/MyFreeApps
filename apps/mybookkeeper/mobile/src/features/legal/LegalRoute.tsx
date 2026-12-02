import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { LegalDocumentScreen } from "@platform/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { LEGAL_SECTION_PARAM } from "../../constants/legal";
import { legalDocumentHref } from "./legalDocumentHref";

interface LegalRouteProps {
  document: LegalDocument;
}

/** A legal document's screen. A link to the other document opens it, at the section the link names. */
export default function LegalRoute({ document }: LegalRouteProps) {
  const params = useLocalSearchParams<{ [LEGAL_SECTION_PARAM]?: string }>();
  const section = params[LEGAL_SECTION_PARAM];
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: document.title }} />
      <LegalDocumentScreen
        document={document}
        onOpenDocument={(id, anchor) => router.push(legalDocumentHref(id, anchor))}
        scrollToSection={typeof section === "string" ? section : undefined}
      />
    </>
  );
}
