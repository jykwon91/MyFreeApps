/** What a statement import is filed under; each is an id, or null to leave the rows without one. */
export interface BankImportChoices {
  propertyId: string | null;
  accountId: string | null;
}
