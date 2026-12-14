export interface FindOnLinkedInProps {
  /** Undefined while the company is still loading. */
  companyName: string | undefined;
  /** The role to search for, when one is known. */
  roleTitle?: string;
}
