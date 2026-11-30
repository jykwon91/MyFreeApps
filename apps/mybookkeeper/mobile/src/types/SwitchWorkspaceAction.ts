import type { OrgWithRole } from "@mybookkeeper/api-client/types/organization/OrgWithRole";

/** Opens `workspaceId`, given the list it was picked from. */
export type SwitchWorkspaceAction = (workspaceId: string, workspaces: readonly OrgWithRole[]) => void;
