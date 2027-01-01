import { Outlet, ScrollRestoration } from "react-router-dom";
import { ListChecks, PenLine, Settings, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { AppShell, RequireAuth, StepUpModal, useIsAuthenticated } from "@platform/ui";
import { buildNav } from "@/constants/nav";
import { signOut } from "@/lib/auth";
import { useGetCurrentUserQuery } from "@platform/ui/store/userApi";
import type { CurrentUser } from "@platform/ui";

const ANONYMOUS_USER = { name: "You", email: "" };

function projectUser(user: CurrentUser | undefined): { name: string; email: string } {
  if (!user) return ANONYMOUS_USER;
  const trimmedName = user.display_name?.trim() ?? "";
  const localPart = user.email?.split("@")[0]?.trim() ?? "";
  return {
    name: trimmedName || localPart || "You",
    email: user.email ?? "",
  };
}

const ICONS: Record<string, ReactNode> = {
  PenLine: <PenLine className="w-5 h-5" />,
  ListChecks: <ListChecks className="w-5 h-5" />,
  Settings: <Settings className="w-5 h-5" />,
  Shield: <Shield className="w-5 h-5" />,
};

export default function RootLayout() {
  const isAuthenticated = useIsAuthenticated();
  const { data: currentUser } = useGetCurrentUserQuery(undefined, {
    skip: !isAuthenticated,
  });

  const nav = buildNav(ICONS);
  const user = isAuthenticated ? projectUser(currentUser) : ANONYMOUS_USER;

  const logo = (
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 text-base leading-none">
        <span aria-hidden="true">A</span>
      </div>
      <span className="font-semibold text-sm">MyQuickList</span>
    </div>
  );

  return (
    <RequireAuth>
      <ScrollRestoration />
      <StepUpModal />
      <AppShell
        logo={logo}
        nav={nav}
        user={user}
        onSignOut={signOut}
        searchPlaceholder="Search..."
      >
        <Outlet />
      </AppShell>
    </RequireAuth>
  );
}
