/** A workspace's tax profile. `onboarding_completed` is false until an owner or admin answers the first-time questions. */
export interface TaxProfile {
  id: string;
  organization_id: string;
  tax_situations: string[];
  dependents_count: number;
  onboarding_completed: boolean;
}
