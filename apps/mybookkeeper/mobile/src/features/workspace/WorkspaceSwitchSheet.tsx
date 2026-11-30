import { ROLE_LABELS } from "@mybookkeeper/api-client/constants/orgRoles";
import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { OptionSheet, useToast } from "@platform/mobile";
import { WORKSPACE_MESSAGES as MESSAGES } from "../../constants/workspace";
import type { WorkspaceSwitchSheetProps } from "../../types/WorkspaceSwitchSheetProps";
import { useActiveWorkspace } from "./useActiveWorkspace";

/** The workspaces to pick from; picking another opens it and says so. */
export default function WorkspaceSwitchSheet({ isOpen, onClose, switchTo }: WorkspaceSwitchSheetProps) {
  const { data: workspaces = [] } = useListOrganizationsQuery();
  const active = useActiveWorkspace();
  const { showToast } = useToast();

  function choose(workspaceId: string): void {
    onClose();
    const chosen = workspaces.find((workspace) => workspace.id === workspaceId);
    if (!chosen || chosen.id === active?.id) return;
    switchTo(chosen.id, workspaces);
    showToast(MESSAGES.switched(chosen.name));
  }

  return (
    <OptionSheet
      description={MESSAGES.switchDescription}
      isOpen={isOpen}
      onClose={onClose}
      onSelect={choose}
      options={workspaces.map((workspace) => ({ value: workspace.id, label: MESSAGES.current(workspace.name, ROLE_LABELS[workspace.org_role]) }))}
      title={MESSAGES.switchTitle}
      value={active?.id ?? null}
    />
  );
}
