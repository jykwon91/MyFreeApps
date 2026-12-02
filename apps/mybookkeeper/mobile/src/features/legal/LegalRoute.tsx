import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { LegalDocumentScreen } from "@platform/mobile";
import { router, Stack } from "expo-router";
import { LEGAL_BACK_TITLE, LEGAL_DOCUMENT_ROUTES } from "../../constants/legal";

interface LegalRouteProps {
  document: LegalDocument;
}

/** A legal document's screen, with a link between the two documents opening the other one. */
export default function LegalRoute({ document }: LegalRouteProps) {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: document.title, headerBackTitle: LEGAL_BACK_TITLE }} />
      <LegalDocumentScreen document={document} onOpenDocument={(id) => router.push(LEGAL_DOCUMENT_ROUTES[id])} />
    </>
  );
}
