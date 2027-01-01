export const REFERENCE_ONLY_COPY = {
  confirmTitle: "Mark as reference-only?",
  confirmBody:
    "Choose this if the document should be kept for your records but not counted in your books. It removes every transaction pulled from it, including ones you've approved or edited, and unmarking it later won't bring them back. Transactions matched to your bank are kept.",
  confirmAction: "Mark as reference-only",
  unmarked: "Unmarked as reference-only. The transactions it removed stay removed.",
} as const;
