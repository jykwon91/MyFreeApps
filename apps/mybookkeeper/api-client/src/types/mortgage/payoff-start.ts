/** What sending the extra money to this loan first does across all the loans. */
export interface PayoffStart {
  mortgageId: string;
  /** The rate computed with, stored or typed. */
  ratePct: number;
  /** Against the required payments alone; negative when this order costs more than that. */
  interestSavedCents: number;
  /** ISO date of the month the last loan is paid off. */
  debtFreeDate: string;
  /** The largest saving of two or more choices. */
  isBest: boolean;
}
