# Privacy & Data Rights

MyBookkeeper is a personal bookkeeping app. Your financial data is yours.

## Your rights

**Right to export (data portability)**
You can download a complete copy of all your data at any time from **Security → Download my data**. The export is a JSON file containing your properties, document metadata, transactions, integration connection status, and the error reports tied to your account (without their code locations). It never includes raw file content, OAuth tokens, or password hashes.

Endpoint: `GET /api/users/me/export`

**Right to erasure**
You can permanently delete your account and all associated data from **Security → Delete my account**. Deletion is immediate and irreversible — there is no grace period or soft-delete. Your data is hard-deleted from the database, including all properties, documents, transactions, integrations, and usage logs.

Endpoint: `DELETE /api/users/me` (requires password + email confirmation; TOTP code if 2FA is enabled)

## What we do with your data

- We use your data solely to provide the bookkeeping service.
- We do not sell your data to third parties.
- We do not share your data except as required to operate the service (e.g. Anthropic API for AI extraction, Google for Gmail OAuth, Twilio for rent reminder texts and tenants' replies to them).
- A landlord can send a tenant their own text sign-up link (`/sms-signup/<token>`, working for 30 days, while the tenancy lasts, and until the tenant agrees through any of their links or the landlord changes their number). The tenant's answer is tied to their record with that landlord, so the landlord sees whether they agreed. If the tenant agrees with a different number from the one on that record, the record is updated to the new number (written to the audit log) and the landlord is emailed the old and new numbers. A no through the tenant's own link holds rent reminder texts back, whichever number they entered, until they agree again. The link's code is stored only as a keyed hash.
- Mobile numbers and text-message consent are never sold or shared with third parties or affiliates for marketing or promotional purposes.
- When a tenant texts back within 120 days of a rent reminder text, Twilio passes the reply to us and we email it to the landlord whose reminder went to that number. We don't keep the reply, except that a STOP or START is kept as the number's newest text sign-up answer (the number encrypted, the time and Twilio's message ID), and we never download pictures sent with it; Twilio keeps its own record of the message. To tell whose reply it is, we keep a code made from each phone number a reminder text went to, using a secret key, so the code doesn't show the number.

## Data retention

- Active accounts: data retained indefinitely while the account is active.
- Reminder text lookup codes: kept with each reminder until the account is deleted, and only used to match tenants' replies to texts from the last 120 days.
- Deleted accounts: all data is removed immediately upon deletion.
- Error reports from the website and phone app: deleted after 30 days. Deleting your account deletes the ones tied to it at once. Reports that aren't tied to an account (sent before you signed in, or when sign-in had lapsed) are deleted after 30 days, or sooner when the oldest make room for new ones.
- Text message sign-ups (from `/sms-signup`, a tenant's own sign-up link, and STOP or START texted to the reminder number): kept as the record of each answer, including a no, for as long as MyBookkeeper sends texts. They aren't part of a landlord's account, so deleting one doesn't remove them; it only removes which tenant an answer through a sign-up link belonged to. Unused sign-up links are deleted with the tenant or the account.
- Automated daily database backups are retained for 30 days. A deleted user's data will be purged from backups within 30 days of deletion.
