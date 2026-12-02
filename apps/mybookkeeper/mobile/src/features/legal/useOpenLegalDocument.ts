import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import { router, useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { LEGAL_DOCUMENT_ROUTES } from "../../constants/legal";
import { legalDocumentHref } from "./legalDocumentHref";
import { routeNamesBeneath } from "./routeNamesBeneath";

/**
 * Opens a legal document from a link in another. The documents are single-copy screens, so a link back to
 * one that's already open underneath would make the stack reorder it, which Android's native stack can't
 * draw. That link goes back to the open copy instead, and any other pushes.
 */
export function useOpenLegalDocument(): (document: LegalDocumentId, anchor?: string) => void {
  const { key } = useRoute();
  const beneath = useNavigationState((state) => routeNamesBeneath(state, key));
  return (document, anchor) => {
    const href = legalDocumentHref(document, anchor);
    const isOpenBeneath = beneath.includes(LEGAL_DOCUMENT_ROUTES[document].slice(1));
    if (isOpenBeneath) router.dismissTo(href);
    else router.push(href);
  };
}
