/** What the owner-id file holds: the id the extension writes under, and the account (outbox key) it was made for. */
export interface SharedInboxOwner {
  ownerId: string;
  account: string;
}
