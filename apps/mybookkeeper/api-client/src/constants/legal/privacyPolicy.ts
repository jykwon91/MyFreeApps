import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { aside, list, paragraph, subheading } from "@platform/core/utils/legal/legalBlocks";
import { bold, code, documentLink, externalLink, pageLink } from "@platform/core/utils/legal/legalInline";
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from "./supportContact";

/** MyBookkeeper's Privacy Policy. The website and the phone app both show this. */
export const PRIVACY_POLICY: LegalDocument = {
  title: "Privacy Policy",
  lastUpdated: "2026-12-30",
  sections: [
    {
      id: "who-we-are",
      heading: "Who we are",
      blocks: [
        paragraph(
          "MyBookkeeper is a personal bookkeeping app built for rental property owners, on the website and on iPhone and Android. It helps you track income and expenses, extract data from receipts and invoices, manage inquiries, applicants and leases, and connect your Gmail inbox to automatically pull in billing emails.",
        ),
        paragraph(
          "This is a solo-developer project — not a corporation. You can reach support at ",
          externalLink(SUPPORT_EMAIL, SUPPORT_EMAIL_URL),
          ". You can also export or delete your data anytime from Settings → Security.",
        ),
        aside(
          "Note: This policy is written in plain English for a personal project. It is not legal advice. If you plan to use MyBookkeeper in a regulated commercial context, consult a lawyer.",
        ),
      ],
    },
    {
      id: "what-we-collect",
      heading: "What we collect",
      blocks: [
        subheading("Account information"),
        list(
          ["Your email address"],
          ["Your password (stored as an argon2id hash — we never see the plaintext)"],
          ["Your name, if you choose to provide it"],
          ["A TOTP secret if you enable two-factor authentication (encrypted at rest)"],
        ),
        subheading("Bookkeeping data"),
        list(
          ["Receipts, invoices, and other documents you upload"],
          [
            "Transaction records extracted from those documents, including amounts, dates, vendors, and categories",
          ],
          ["Properties and addresses you add to your account"],
          ["Tax documents and return data you create or that get generated from your transactions"],
        ),
        subheading("People you rent to"),
        paragraph(
          "If you use the rental features, MyBookkeeper holds what you and prospective tenants enter about them: inquiries sent through your public form (including name, email, phone and the message), applicant details such as legal name, date of birth and employer, screening results, leases and signed lease documents, tenant payments, and the messages you send. Sensitive applicant details are encrypted at rest. If a tenant replies to a rent reminder text, we email the reply to you and don't store it, except a STOP or START, which is kept as their answer about texts.",
        ),
        subheading("Text message sign-ups"),
        paragraph(
          "The ",
          pageLink("text sign-up page", "/sms-signup"),
          " stores your name, mobile number, whether you agreed to texts (a no is kept too), the exact wording you were shown, the time, and your IP address and browser. Your name and number are encrypted at rest, and only the account that sends MyBookkeeper's texts can see sign-ups.",
        ),
        paragraph(
          "If your landlord sends you your own sign-up link, the page asks only for your mobile number and your answer, and the answer is kept the same way, tied to your record with that landlord, so they can see whether you agreed to texts. If you agree with a different number from the one on that record, the record is updated to the new number and your landlord gets an email with the old and new numbers. A link works for 30 days. All the links your landlord sent you stop working once you agree through any of them, if your landlord changes your number, or if your tenancy ends. If you say no through your own link, rent reminder texts aren't sent to you, whichever number you entered, until you agree again.",
        ),
        paragraph(
          "If you text STOP or START to the number rent reminders come from, we keep that as your newest answer: your mobile number (encrypted), the time, whether it was a STOP or a START, and Twilio's ID for the message. Nothing else from the text is kept. A START only turns texts back on for a number that agreed on the sign-up page before.",
        ),
        subheading("The phone app"),
        paragraph(
          "The app uses your camera, photos and files only when you add a receipt or document, and only sends the ones you choose. Files waiting to send, and reply drafts, stay on your phone until they're sent or you sign out. Your sign-in is kept in the phone's secure storage.",
        ),
        subheading("Gmail integration (optional)"),
        paragraph("If you connect your Gmail account, we collect:"),
        list(
          ["OAuth refresh and access tokens (encrypted at rest using Fernet symmetric encryption)"],
          [
            "Metadata and body text of emails that match billing-related subjects (invoices, receipts, payments, etc.)",
          ],
          ["File attachments from those emails, processed for data extraction"],
        ),
        paragraph(
          "Gmail data is used only to extract your bookkeeping records. We do not read, store, or analyze email content for any other purpose.",
        ),
        subheading("Bank connections (optional)"),
        paragraph("If you connect a bank through Plaid, we collect:"),
        list(
          ["A Plaid access token for the connection (encrypted at rest)"],
          ["The bank's name"],
          ["For each account: its name, type, last digits and current balance"],
          [
            "Transactions: date, amount, description, merchant, category and whether it is still pending. The first sync asks for up to two years of history",
          ],
          ["For investment accounts, the holdings (securities, quantity and cost basis)"],
        ),
        paragraph(
          "You enter your bank sign-in in Plaid's screen, not ours. MyBookkeeper never sees or stores your bank username or password.",
        ),
        subheading("Error reports"),
        paragraph(
          "When something goes wrong in the website or the phone app, it sends us a short report: the error's message and code location, the kind of screen it happened on (never its address), the app version, and your phone's model and system version. Email addresses, passwords, tokens and ID numbers we can recognize are removed before it's stored. A report sent while you're signed in is tied to your account; one sent before you sign in, or after your sign-in has lapsed, isn't tied to anyone.",
        ),
        subheading("Server logs"),
        paragraph(
          "Standard web server logs: IP address, browser/device info, timestamps, and which pages you visit. These are not linked to your identity unless you're logged in, and they're used only for security monitoring and debugging.",
        ),
      ],
    },
    {
      id: "why-we-collect",
      heading: "Why we collect it",
      blocks: [
        list(
          [bold("Account data"), " — to authenticate you and keep your account secure"],
          [
            bold("Bookkeeping data"),
            " — this is the product; without it, there's nothing to show you",
          ],
          [
            bold("Gmail data"),
            " — to automatically find and extract receipts from your inbox, saving you manual data entry",
          ],
          [
            bold("Bank data"),
            " — to keep your accounts, balances and transactions up to date in your books without manual entry",
          ],
          [
            bold("Server logs"),
            " — to detect abuse, debug problems, and understand whether the service is healthy",
          ],
        ),
      ],
    },
    {
      id: "where-stored",
      heading: "Where your data is stored",
      blocks: [
        paragraph(
          "Data lives in a PostgreSQL database, and uploaded files in object storage we run ourselves, on a virtual private server hosted in a United States data center. There is no third-party data warehouse involved.",
        ),
      ],
    },
    {
      id: "how-long",
      heading: "How long we keep it",
      blocks: [
        list(
          [
            bold("Active accounts"),
            " — your data is retained as long as your account exists",
          ],
          [
            bold("Reminder text lookup codes"),
            " — the code made from the number a reminder text went to is kept with that reminder until you delete your account, and is only used to match tenants' replies to texts from the last 120 days",
          ],
          [
            bold("Deleted accounts"),
            " — your data is permanently deleted immediately when you delete your account (on the website, Settings → Security; on the phone, More → Delete account). This includes your properties, documents, stored files, transactions, integrations, and usage logs. There is no soft-delete or grace period. If other people use a workspace you created, or you added records to someone else's workspace, we can't delete the account yet, because that would remove or break their records. The app tells you when this applies.",
          ],
          [
            bold("Bank connections"),
            " — when you disconnect a bank, we ask Plaid to remove the connection and delete our stored access token. The accounts, balances and transactions already pulled stay in your books, but stop syncing. They are deleted when you delete your account.",
          ],
          [
            bold("Text message sign-ups"),
            " — kept as the record of each answer, including a no and a texted STOP or START, for as long as MyBookkeeper sends texts. They aren't part of a landlord's account, so deleting one doesn't remove them.",
          ],
          [
            bold("Database backups"),
            " — automated backups are retained for 30 days. Your data will be purged from backups within 30 days of account deletion.",
          ],
          [
            bold("Error reports"),
            " — deleted after 30 days. Deleting your account deletes the ones tied to it at once. Reports that aren't tied to an account (sent before you signed in, or when sign-in had lapsed) are deleted after 30 days, or sooner when the oldest make room for new ones.",
          ],
          [
            bold("Server logs"),
            " — retained indefinitely for security and debugging. After account deletion, log entries are not retroactively anonymized (we don't currently have the tooling to do that reliably — we'd rather be honest than over-promise).",
          ],
        ),
      ],
    },
    {
      id: "who-we-share-with",
      heading: "Who we share your data with",
      blocks: [
        paragraph(
          "We share data only with the third-party services required to operate MyBookkeeper. We do not sell your data. We do not share it with advertisers or data brokers.",
        ),
        subheading("Anthropic (Claude AI)"),
        paragraph(
          "Anthropic's Claude API is used to read documents and answer the requests below, so this content is sent to Anthropic:",
        ),
        list(
          [
            "Documents you upload, including from the phone, which can include names, addresses and amounts. The phone app asks your permission before sending any, and you can stop it under More → Claude and my documents",
          ],
          ["Gmail emails and attachments, if you connect Gmail"],
          ["Mortgage statements, insurance policies and utility bills you add"],
          ["Lease templates you upload, to suggest the fields to fill in"],
          ["Your tax data, when you ask for tax advice"],
          [
            "Messages from your public inquiry form, for a spam check, with names replaced and email addresses and phone numbers removed",
          ],
          [
            "A summary of your spending, if you turn on daily savings research: totals by category, recurring charges by merchant name, your accounts' names and types, your mortgage rate, insurance premiums, utility plans and your properties' city and ZIP. No account numbers, tenant names, street addresses or other transaction details are included. Anthropic searches the web with it to find ways for you to save",
          ],
        ),
        paragraph(
          "Anthropic's ",
          externalLink("privacy policy", "https://www.anthropic.com/privacy"),
          " applies to that data. We use the standard API tier — we have not opted in to any data-training program.",
        ),
        subheading("Plaid (bank connections)"),
        paragraph(
          "If you connect a bank, Plaid Link, a screen run by Plaid, is where you sign in to your bank. Plaid collects that sign-in directly from you and passes us only a token, which we exchange for an access token and store encrypted. Plaid then sends us the data listed under Bank connections above, so we can keep your accounts, balances and transactions current. Plaid's ",
          externalLink("privacy policy", "https://plaid.com/legal/"),
          " applies to what Plaid collects and does with your data.",
        ),
        paragraph(
          "To stop sharing, choose ",
          bold("Disconnect"),
          " on the bank under Financial Accounts, on the website and in the phone app. We then ask Plaid to remove the connection and delete our stored access token; if Plaid doesn't confirm the removal, the connection is kept and the app tells you so. When you delete your account, we ask Plaid to remove your connections too, and your stored bank data is deleted with the rest of your account.",
        ),
        subheading("Sentry (error reports)"),
        paragraph(
          "When the server hits an error, a report goes to Sentry so we can fix it. Reports are set not to include personal details by default, but one can contain whatever was in the failing request. Sentry's ",
          externalLink("privacy policy", "https://sentry.io/privacy/"),
          " applies.",
        ),
        subheading("Google (Gmail API)"),
        paragraph(
          "If you connect Gmail, requests are made via the Google API. We hold your OAuth tokens; Google processes the API calls. Google's ",
          externalLink("privacy policy", "https://policies.google.com/privacy"),
          " applies to those interactions.",
        ),
        subheading("Cloudflare (Turnstile CAPTCHA)"),
        paragraph(
          "Cloudflare Turnstile is used on the registration, forgot-password and text sign-up pages to prevent bots. Cloudflare sees your IP address and browser fingerprint during those interactions. Cloudflare's ",
          externalLink("privacy policy", "https://www.cloudflare.com/privacypolicy/"),
          " applies.",
        ),
        subheading("Twilio (text messages)"),
        paragraph(
          "When a landlord turns on text reminders for a tenant, a text goes only to a mobile number whose latest sign-up on our text sign-up page agreed to texts. The tenant's mobile number and the whole message are sent to Twilio, which delivers the text. The message holds the tenant's first name, the amount and due date, the landlord's payment instructions and the landlord's first name. Twilio's ",
          externalLink("privacy policy", "https://www.twilio.com/legal/privacy"),
          " applies. Mobile numbers and text-message consent are never sold, rented or shared with anyone for their marketing. No mobile information is shared with third parties or affiliates for marketing or promotional purposes, and text messaging opt-in data and consent are not shared with any third parties. See ",
          documentLink("Text messages", "terms", "text-messages"),
          " in the Terms of Service for how to opt in and out.",
        ),
        paragraph(
          "If a tenant texts back within 120 days, Twilio passes the reply to us and we email it to the landlord whose reminder text went to that number. We don't keep the reply (only a STOP or START, as described above), and we never download pictures sent with it; Twilio keeps its own record of the message. To tell whose reply it is, we keep a code made from each phone number a reminder text went to, using a secret key, so the code doesn't show the number.",
        ),
        subheading("SMTP provider (transactional email)"),
        paragraph(
          "Outbound emails (email verification, password reset) are sent via SMTP. Your email address is passed to the mail server to deliver those messages. Currently this is Gmail SMTP — Google's privacy policy applies.",
        ),
      ],
    },
    {
      id: "your-rights",
      heading: "Your rights",
      blocks: [
        paragraph("You have control over your data. Here's how to exercise each right:"),
        subheading("Access and portability"),
        paragraph(
          "You can download a full JSON export of your data at any time from ",
          bold("Settings → Security → Download my data"),
          ". The export includes your properties, document metadata, transactions, integration connection status, and the error reports tied to your account (without their code locations). It never includes your password hash, TOTP secret, or OAuth tokens.",
        ),
        aside("Endpoint: ", code("GET /api/users/me/export")),
        subheading("Deletion (right to erasure)"),
        paragraph(
          "You can permanently delete your account from ",
          bold("Settings → Security → Delete my account"),
          ", or in the phone app from ",
          bold("More → Delete account"),
          ". Deletion requires password re-verification plus email confirmation (and a TOTP code if you have 2FA enabled). Deletion is immediate and irreversible.",
        ),
        aside("Endpoint: ", code("DELETE /api/users/me")),
        subheading("Correction"),
        paragraph(
          "Every transaction, property, and document can be edited in the app. If something was extracted incorrectly, you can fix it directly.",
        ),
        subheading("Objection or restriction"),
        paragraph(
          "If you want to limit how your data is used beyond what the app settings offer, email ",
          externalLink(SUPPORT_EMAIL, SUPPORT_EMAIL_URL),
          ".",
        ),
      ],
    },
    {
      id: "security",
      heading: "Security measures",
      blocks: [
        list(
          ["All data is transmitted over TLS (HTTPS)"],
          ["Passwords are hashed with argon2id"],
          [
            "Gmail OAuth tokens are encrypted at rest with Fernet symmetric encryption derived from a server-side key",
          ],
          ["Plaid access tokens are encrypted at rest the same way"],
          [
            "Passwords are checked against the HaveIBeenPwned database at registration and reset (via k-anonymity — your password never leaves our server in plaintext)",
          ],
          ["Two-factor authentication (TOTP) is available in Settings → Security"],
          ["Accounts lock after 5 consecutive failed login attempts"],
          ["Cloudflare Turnstile protects registration, forgot-password and text sign-up from bots"],
        ),
        paragraph(
          "That said, no system is perfectly secure. If you find a vulnerability, a dedicated security contact is being set up and will be listed here soon — please report it responsibly before disclosing publicly.",
        ),
      ],
    },
    {
      id: "cookies",
      heading: "Cookies and tracking",
      blocks: [
        paragraph(
          "MyBookkeeper does not use cookies. On the website, your authentication token is stored in your browser's ",
          code("localStorage"),
          ", not in a cookie. We do not use analytics trackers, advertising pixels, or any third-party tracking scripts.",
        ),
      ],
    },
    {
      id: "children",
      heading: "Children's data",
      blocks: [
        paragraph(
          "MyBookkeeper is a financial tool intended for adults. We do not knowingly collect data from anyone under 13. If you believe a child's data has been submitted in error, contact us and we'll delete it.",
        ),
      ],
    },
    {
      id: "changes",
      heading: "Changes to this policy",
      blocks: [
        paragraph(
          "When this policy changes, the \"Last updated\" date at the top will be bumped. For material changes, we'll aim to notify registered users by email. Continued use of MyBookkeeper after the updated date constitutes acceptance of the revised policy.",
        ),
      ],
    },
    {
      id: "contact",
      heading: "Contact",
      blocks: [
        paragraph(
          "Questions, requests, or concerns: email ",
          externalLink(SUPPORT_EMAIL, SUPPORT_EMAIL_URL),
          ". You can manage, export, or delete your data anytime from Settings → Security.",
        ),
      ],
    },
  ],
};
