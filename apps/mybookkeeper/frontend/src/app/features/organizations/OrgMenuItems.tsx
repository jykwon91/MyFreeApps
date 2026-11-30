import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { MENU_ITEM_FOCUS_CLASS } from "@platform/ui";
import { ROLE_LABELS } from "@mybookkeeper/api-client/constants/orgRoles";
import type { OrgMenuItemsProps } from "@/shared/types/organization/org-menu-items-props";

/** A dropdown item per workspace, with the user's role in it and a check on the open one. */
export default function OrgMenuItems({ organizations, activeOrgId, onSelect }: OrgMenuItemsProps) {
  return (
    <>
      {organizations.map((org) => (
        <DropdownMenu.Item
          key={org.id}
          className={`flex items-center gap-2 px-3 py-2 min-h-[44px] text-sm rounded-md cursor-pointer ${MENU_ITEM_FOCUS_CLASS}`}
          onSelect={() => onSelect(org.id)}
        >
          <span className="flex-1 truncate">{org.name}</span>
          <span className="text-xs text-muted-foreground">{ROLE_LABELS[org.org_role]}</span>
          {org.id === activeOrgId ? <Check size={14} aria-hidden="true" className="text-primary shrink-0" /> : null}
        </DropdownMenu.Item>
      ))}
    </>
  );
}
