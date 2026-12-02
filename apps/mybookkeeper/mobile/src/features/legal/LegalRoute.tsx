import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import { LegalDocumentScreen } from "@platform/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  LEGAL_BACK_TITLE_DEFAULT,
  LEGAL_BACK_TITLES,
  LEGAL_FROM_PARAM,
  LEGAL_REQUEST_PARAM,
  LEGAL_SECTION_PARAM,
} from "../../constants/legal";
import { legalDocumentHref } from "./legalDocumentHref";

interface LegalRouteProps {
  id: LegalDocumentId;
  document: LegalDocument;
}

type LegalParams = { [LEGAL_FROM_PARAM]?: string; [LEGAL_REQUEST_PARAM]?: string; [LEGAL_SECTION_PARAM]?: string };

/** A legal document's screen. A link to the other document opens it, at the section the link names. */
export default function LegalRoute({ id, document }: LegalRouteProps) {
  const params = useLocalSearchParams<LegalParams>();
  const from = params[LEGAL_FROM_PARAM];
  const section = params[LEGAL_SECTION_PARAM];
  const request = params[LEGAL_REQUEST_PARAM];
  const headerBackTitle = (from ? LEGAL_BACK_TITLES[from] : undefined) ?? LEGAL_BACK_TITLE_DEFAULT;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: document.title, headerBackTitle }} />
      <LegalDocumentScreen
        document={document}
        onOpenDocument={(target, anchor) => router.push(legalDocumentHref(target, id, anchor))}
        scrollRequest={typeof request === "string" ? request : undefined}
        scrollToSection={typeof section === "string" ? section : undefined}
      />
    </>
  );
}
