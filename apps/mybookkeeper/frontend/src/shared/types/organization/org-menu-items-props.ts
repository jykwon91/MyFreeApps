import type { OrgWithRole } from "@mybookkeeper/api-client/types/organization/OrgWithRole";

export interface OrgMenuItemsProps {
  organizations: readonly OrgWithRole[];
  /** The open one, marked with a check. */
  activeOrgId: string | null;
  onSelect: (orgId: string) => void;
}
