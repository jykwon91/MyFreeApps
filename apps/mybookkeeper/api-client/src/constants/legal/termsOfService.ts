import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { list, paragraph } from "@platform/core/utils/legal/legalBlocks";
import { bold, documentLink, externalLink, pageLink } from "@platform/core/utils/legal/legalInline";
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from "./supportContact";

/** MyBookkeeper's Terms of Service. The website and the phone app both show this. */
export const TERMS_OF_SERVICE: LegalDocument = {
  title: "Terms of Service",
  lastUpdated: "2026-12-30",
  sections: [
    {
      id: "introduction",
      blocks: [
        paragraph(
          "MyBookkeeper is a personal project, not a regulated financial-services product. These terms are written in plain English. They are not a substitute for legal advice — if you plan to use this commercially, consult a lawyer.",
        ),
      ],
    },
    {
      id: "acceptance",
      heading: "Acceptance",
      blocks: [
        paragraph(
          "By creating an account or using MyBookkeeper, you agree to these terms. If you don't agree, don't use the service.",
        ),
      ],
    },
    {
      id: "the-service",
      heading: "The service",
      blocks: [
        paragraph(
          "MyBookkeeper is a personal bookkeeping tool. It helps you track income and expenses, extract data from receipts and invoices using AI, and organize financial records for rental properties. It is provided as-is, with no warranty of any kind.",
        ),
        paragraph(
          "The service is operated by a solo developer as a side project. Uptime is best-effort — this runs on a single server, and there will be occasional downtime.",
        ),
      ],
    },
    {
      id: "your-account",
      heading: "Your account",
      blocks: [
        list(
          ["One account per person — accounts are for individual use only"],
          [
            "You are responsible for keeping your password and 2FA codes secure. Don't share your credentials.",
          ],
          [
            "You must provide a valid email address. A verification link will be sent before you can log in.",
          ],
          ["You must be at least 13 years old to create an account."],
        ),
      ],
    },
    {
      id: "acceptable-use",
      heading: "Acceptable use",
      blocks: [
        paragraph("You agree to use MyBookkeeper only for its intended purpose. Specifically, you will not:"),
        list(
          ["Use it for commercial data scraping or automated extraction beyond your own financial records"],
          ["Upload content you don't have the right to process (e.g., someone else's documents without authorization)"],
          ["Attempt to compromise the service, gain unauthorized access, or reverse-engineer any part of it"],
          ["Resell, white-label, or redistribute the service"],
          ["Use it for any unlawful purpose"],
        ),
      ],
    },
    {
      id: "text-messages",
      heading: "Text messages",
      blocks: [
        paragraph(
          "Landlords who use MyBookkeeper can send their own tenants rent reminders by text message, from a MyBookkeeper toll-free number.",
        ),
        list(
          [
            bold("Who gets them"),
            " — only tenants who agreed to receive texts, on the ",
            pageLink("text sign-up page", "/sms-signup"),
            ", through a sign-up link their landlord sent them, or with their landlord when signing the lease. Agreeing is optional and is never a condition of renting. The landlord turns texts on for each tenant.",
          ],
          [
            bold("What they say"),
            " — rent reminders (due dates and amounts due) and related account messages about the tenant's own tenancy. No marketing.",
          ],
          [
            bold("How often"),
            " — message frequency varies: one reminder before each rent due date, usually 1 to 5 messages a month.",
          ],
          [bold("Cost"), " — message and data rates may apply."],
          [
            bold("Opting out"),
            " — reply ",
            bold("STOP"),
            " to any text to stop all texts from that number. Reply ",
            bold("START"),
            " to receive them again, if you agreed to texts on the text sign-up page before. We keep each STOP and START as your newest answer.",
          ],
          [
            bold("Help"),
            " — reply ",
            bold("HELP"),
            " and we text back who we are, what the texts are and how to stop them, or contact your landlord.",
          ],
          ["Carriers are not liable for delayed or undelivered messages."],
        ),
        paragraph(
          "Mobile numbers and text-message consent are never shared with anyone for their marketing. See the ",
          documentLink("Privacy Policy", "privacy"),
          ".",
        ),
      ],
    },
    {
      id: "intellectual-property",
      heading: "Intellectual property",
      blocks: [
        paragraph(
          bold("Your data is yours."),
          " You own all the financial records, documents, and data you store in MyBookkeeper. You can export or delete it at any time.",
        ),
        paragraph(
          bold("The software is ours."),
          " The MyBookkeeper application code, design, and branding belong to the developer. You're granted a personal, non-transferable license to use the service.",
        ),
      ],
    },
    {
      id: "termination",
      heading: "Termination",
      blocks: [
        paragraph(
          bold("You"),
          " can delete your account at any time from ",
          bold("Settings → Security → Delete my account"),
          ". Deletion is immediate and permanent.",
        ),
        paragraph(
          bold("We"),
          " may suspend or terminate an account that violates these terms, abuses the service, or poses a security risk. We'll try to give notice first except when immediate action is required.",
        ),
        paragraph("Since the service is currently free, termination creates no refund obligations."),
      ],
    },
    {
      id: "disclaimers",
      heading: "Disclaimers",
      blocks: [
        paragraph(
          "The service is provided \"as is\" without any warranty, express or implied. In particular:",
        ),
        list(
          [
            bold("Availability"),
            " — service runs on a single server. Occasional downtime happens. No uptime guarantee.",
          ],
          [
            bold("AI extraction accuracy"),
            " — the AI extraction can be wrong. Always verify extracted data before relying on it for tax filings or financial decisions. MyBookkeeper is a bookkeeping assistant, not a certified accountant.",
          ],
          [
            bold("Data safety"),
            " — automated backups exist and are retained for 30 days, but backups are not guaranteed. Export your data periodically if it matters to you.",
          ],
          [
            bold("Tax or legal advice"),
            " — nothing in this app constitutes tax, legal, or financial advice. Consult a qualified professional for those needs.",
          ],
        ),
      ],
    },
    {
      id: "limitation-of-liability",
      heading: "Limitation of liability",
      blocks: [
        paragraph(
          "To the maximum extent permitted by applicable law, we are not liable for any indirect, incidental, consequential, or punitive damages, including lost profits or lost data, arising from your use of MyBookkeeper.",
        ),
        paragraph(
          "Our total direct liability to you for any claim is capped at the amount you've paid us in the 12 months preceding the claim. Since the service is currently free, that cap is $0.",
        ),
      ],
    },
    {
      id: "indemnification",
      heading: "Indemnification",
      blocks: [
        paragraph(
          "You agree to indemnify and hold harmless the developer from any claims, losses, or expenses (including reasonable legal fees) arising from your misuse of the service, your violation of these terms, or your violation of any third-party rights.",
        ),
      ],
    },
    {
      id: "governing-law",
      heading: "Governing law",
      blocks: [
        paragraph(
          "These terms are governed by the laws of the state in which the service operator resides, without regard to conflict-of-law principles.",
        ),
      ],
    },
    {
      id: "changes",
      heading: "Changes to these terms",
      blocks: [
        paragraph(
          "When these terms change, the \"Last updated\" date at the top will be bumped. For material changes, we'll aim to notify registered users by email. Continued use of MyBookkeeper after the updated date constitutes acceptance of the revised terms.",
        ),
      ],
    },
    {
      id: "contact",
      heading: "Contact",
      blocks: [
        paragraph(
          "Questions or concerns: email ",
          externalLink(SUPPORT_EMAIL, SUPPORT_EMAIL_URL),
          ".",
        ),
      ],
    },
  ],
};
