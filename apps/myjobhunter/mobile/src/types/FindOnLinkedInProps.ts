export interface FindOnLinkedInProps {
  /** Undefined while the company's name is still loading. */
  companyName: string | undefined;
  /** The application's role, for the "people in this role" search. */
  roleTitle?: string;
}
