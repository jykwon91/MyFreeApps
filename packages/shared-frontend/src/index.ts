// @platform/ui — shared frontend components, hooks, and utilities
//
// Import from subpaths:
//   import Button from "@platform/ui/components/ui/Button"
//   import { cn } from "@platform/ui/utils/cn"
//   import { useTheme } from "@platform/ui/hooks/useTheme"
//   import api from "@platform/ui/lib/api"
//   import { baseApi } from "@platform/ui/store/baseApi"
//
// Subpath-only modules — never re-export them here:
//   @platform/ui/discord-activity — Discord Activity support. Re-exporting it
//   from this index would pull the Embedded App SDK into every app's build
//   output; see src/discord-activity/index.ts.
//   @platform/ui/store/totpApi, userApi, accountApi — loading one injects its
//   endpoints into baseApi. Re-exported here, that would happen in every app that
//   imports this index, and pull the code out of lazily loaded chunks.
//   @platform/ui/components/auth/TwoFactorSetup — loads totpApi, for the same reason.
//   @platform/ui/lib/authClient — an app binds it to its store in lib/auth.ts.
//   Many app tests replace this index wholesale, so it has to stay out of it.

// Re-export key utilities for convenience
export { cn } from "./utils/cn";
export { formatCount } from "./utils/count";
export { formatCurrency } from "./utils/currency";
export { formatDate, timeAgo } from "./utils/date";
export { formatFileSize } from "./utils/file-size";
export { nextTabIndex } from "./utils/tabKeyboard";
export { TAB_KEYS } from "./constants/tab-keys";
export { MENU_ITEM_FOCUS_CLASS, FOCUS_RING_CLASS } from "./constants/menu-item-focus";
export { formatSalaryRange, SALARY_PERIOD_LABELS } from "./utils/salary-range";
export { formatTag } from "./utils/tag";
export { isNotFound } from "./utils/isNotFound";
export { isOwnClick } from "./utils/isOwnClick";
export { extractErrorMessage } from "./utils/errorMessage";
export { describeAuthError } from "./utils/describeAuthError";
export { isAlreadyVerifiedError } from "./utils/isAlreadyVerifiedError";
export { isRateLimitedError } from "./utils/isRateLimitedError";
export { isUnverifiedLoginError } from "./utils/isUnverifiedLoginError";
export { safeReturnPath } from "./utils/safeReturnPath";
export { withReturnTo } from "./utils/withReturnTo";
export { resolveLoginDestination } from "./utils/resolveLoginDestination";
export { dismiss as dismissToast, showError, showToast, showSuccess, subscribe } from "./lib/toast-store";
export type { ToastEvent } from "./types/toast-event";
export type { ToastVariant } from "./types/toast-variant";
export type { ToastAction } from "./types/toast-action";
export { notifyAuthChange, onAccountLeft, onIdentityChange, useIsAuthenticated } from "./lib/auth-store";
export { readJwtPayload } from "./utils/readJwtPayload";
export { tokenIdentity } from "./utils/tokenIdentity";
export { baseApi } from "./store/baseApi";
export { exemptFromSignOut } from "./lib/signOutExemptions";
export { axiosBaseQuery } from "./store/baseQuery";
export type { LoginResult } from "@platform/core/types/security/login-result";
export type { TotpSetup } from "@platform/core/types/security/totp-setup";
export type { CurrentUser } from "@platform/core/types/user/current-user";

// UI components
export { default as EmptyState } from "./components/ui/EmptyState";
export { default as AlertBox } from "./components/ui/AlertBox";
export type { AlertVariant } from "./components/ui/AlertBox";
export { default as StaleDataBanner } from "./components/ui/StaleDataBanner";
export type { StaleDataBannerProps } from "./types/stale-data-banner-props";
export { default as DismissButton } from "./components/ui/DismissButton";
export type { DismissButtonProps } from "./types/dismiss-button-props";
export { default as Button } from "./components/ui/Button";
export { default as LoadingButton } from "./components/ui/LoadingButton";
export { default as LoadMoreFooter } from "./components/ui/LoadMoreFooter";
export type { LoadMoreFooterProps } from "./types/load-more-footer-props";
export { default as Skeleton } from "./components/ui/Skeleton";
export { default as LoadingRegion } from "./components/ui/LoadingRegion";
export { default as LoadingStatus } from "./components/ui/LoadingStatus";
export { default as Select } from "./components/ui/Select";
export { default as Input } from "./components/ui/Input";
export { default as Badge } from "./components/ui/Badge";
export { default as StatusBadge } from "./components/ui/StatusBadge";
export type { StatusBadgeProps, BadgeTone } from "./components/ui/StatusBadge";
export { default as Card } from "./components/ui/Card";
export { default as ProgressBar } from "./components/ui/ProgressBar";
export type { ProgressTone } from "./components/ui/ProgressBar";
export { default as FieldFeedback } from "./components/ui/FieldFeedback";
export { fieldFeedbackAria } from "./components/ui/fieldFeedbackAria";
export type { FieldFeedbackProps } from "./components/ui/FieldFeedbackProps";
export { default as FormField } from "./components/ui/FormField";
export type { FormFieldProps } from "./components/ui/FormFieldProps";
export type { FormFieldControlProps } from "./components/ui/FormFieldControlProps";
export { default as Toaster } from "./components/ui/Toaster";
export { default as TurnstileWidget } from "./components/ui/TurnstileWidget";
export type { TurnstileAppearance } from "./types/turnstile-appearance";
export type { TurnstileWidgetHandle } from "./types/turnstile-widget-handle";
export type { TurnstileWidgetBindings } from "./types/turnstile-widget-bindings";
export type { TurnstileTokenState } from "./types/turnstile-token-state";
export { useTurnstileToken } from "./hooks/useTurnstileToken";
export { turnstileSiteKey } from "./lib/turnstile-site-key";
export { default as ConfirmDialog } from "./components/ui/ConfirmDialog";
export type { ConfirmDialogProps } from "./components/ui/ConfirmDialog";
export { default as ModalDialog } from "./components/ui/ModalDialog";
export type { ModalDialogProps } from "./components/ui/ModalDialogProps";
export { default as UnsavedChangesDialog } from "./components/ui/UnsavedChangesDialog";
export type { UnsavedChangesDialogProps } from "./components/ui/UnsavedChangesDialogProps";
export { default as Panel } from "./components/ui/Panel";
export { default as PanelTitle } from "./components/ui/PanelTitle";
export { default as PanelCloseButton } from "./components/ui/PanelCloseButton";
export type { PanelCloseButtonProps } from "./components/ui/PanelCloseButtonProps";
export type { PanelProps } from "./components/ui/Panel";
export { default as InlineBoldText } from "./components/ui/InlineBoldText";
export { default as MultiChipInput } from "./components/ui/MultiChipInput";
export { default as ToggleChipGroup } from "./components/ui/ToggleChipGroup";
export type { ToggleOption, ToggleChipGroupProps } from "./components/ui/ToggleChipGroup";
export { default as TilePicker } from "./components/ui/TilePicker";
export type { TileOption } from "./components/ui/TilePicker";
export { default as Tabs } from "./components/ui/Tabs";
export type { TabsProps } from "./components/ui/Tabs";
export { default as TabPanel } from "./components/ui/TabPanel";
export type { TabPanelProps } from "./components/ui/TabPanel";
export type { TabOption } from "./types/tab-option";
export { tabDomId, tabPanelDomId } from "./utils/tab-dom-ids";
export { default as ThemeToggle } from "./components/ui/ThemeToggle";
export { default as Switch } from "./components/ui/Switch";
export type { SwitchProps } from "./components/ui/Switch";

// Layout components
export { default as AppShell } from "./components/layout/AppShell";
export type { AppShellProps, NavItem, NavSection, BottomNavItem } from "./components/layout/AppShell";
export { default as GuestShell } from "./components/layout/GuestShell";
export type { GuestShellProps } from "./components/layout/GuestShell";
export { default as AuthPageFooter } from "./components/layout/AuthPageFooter";
export { default as StandaloneLayout } from "./components/layout/StandaloneLayout";
export { default as LazyRoute } from "./components/routing/LazyRoute";
export type { LazyRouteProps } from "./types/lazy-route-props";
export { default as AuthPageRouteFallback } from "./components/routing/AuthPageRouteFallback";
export { default as SkipLink } from "./components/layout/SkipLink";
export { MAIN_CONTENT_ID } from "./constants/main-content";
export { default as StandaloneMain } from "./components/layout/StandaloneMain";
export type { StandaloneMainProps } from "./types/standalone-main-props";
export { default as CenteredCard } from "./components/layout/CenteredCard";
export type { CenteredCardProps } from "./types/centered-card-props";

// Auth components
export { default as RequireAuth } from "./components/auth/RequireAuth";
export type { RequireAuthLocationState } from "./types/require-auth-location-state";
export { default as AuthRequired } from "./components/auth/AuthRequired";
export type { AuthRequiredProps } from "./components/auth/AuthRequired";
export { default as LoginForm } from "./components/auth/LoginForm";
export type { LoginFormProps } from "./types/login-form-props";
export type { LoginFormTabRegistration } from "./types/login-form-tab-registration";
export type { LoginFormLinkRegistration } from "./types/login-form-link-registration";
export type { LoginFormSignInOnlyRegistration } from "./types/login-form-sign-in-only-registration";
export { default as TwoFactorStep } from "./components/auth/TwoFactorStep";
export type { TwoFactorStepProps } from "./types/two-factor-step-props";
export { default as PasswordPair } from "./components/auth/PasswordPair";
export type { PasswordPairProps } from "./components/auth/PasswordPair";
export { default as ResendStatusAlert } from "./components/auth/ResendStatusAlert";
export type { ResendStatusAlertProps } from "./types/resend-status-alert-props";
export type { ResendStatus } from "./types/resend-status";

// Forgot-password page (shared across all apps)
export { default as ForgotPasswordPage } from "./pages/ForgotPasswordPage";
export type { ForgotPasswordPageProps } from "./types/forgot-password-page-props";

// Step-up auth (PR F1)
export { default as StepUpModal } from "./auth/StepUpModal";
export { installStepUpInterceptor } from "./auth/stepUpInterceptor";
export { StepUpCancelledError } from "./auth/errors/StepUpCancelledError";
export { StepUpReauthRequiredError } from "./auth/errors/StepUpReauthRequiredError";

// Stale-chunk recovery after a deploy (vite:preloadError reload-once + router errorElement),
// and the event every error boundary announces a caught crash on
export {
  installStaleChunkRecovery,
  isChunkLoadError,
  reloadOnceForStaleChunk,
} from "./lib/stale-chunk";
export { default as NewVersionPrompt } from "./components/errors/NewVersionPrompt";
export { default as RouteErrorFallback } from "./components/errors/RouteErrorFallback";
export { withRouteErrorBoundary } from "./components/errors/withRouteErrorBoundary";
export { announceCaughtError, announceUnlessReloading } from "./lib/caught-error";
export { CAUGHT_ERROR_EVENT } from "./constants/caught-error-event";
export type { CaughtErrorDetail } from "./types/caught-error-detail";

// Data components
export { default as DataTable } from "./components/data/DataTable";
export type { DataTableProps } from "./types/data-table-props";
export type { ColumnDef } from "./types/data-table-column-def";
export type { SortingState, PaginationState } from "@tanstack/react-table";
export { default as RowPrimaryAction } from "./components/data/RowPrimaryAction";
export type { RowPrimaryActionProps } from "./types/row-primary-action-props";
export { default as DataTableHeaderCell } from "./components/data/DataTableHeaderCell";
export type { DataTableHeaderCellProps } from "./types/data-table-header-cell-props";
export { default as Pagination } from "./components/data/Pagination";
export type { PaginationProps } from "./components/data/Pagination";

// Upload components
export { default as FileUploadDropzone } from "./components/upload/FileUploadDropzone";
export type { FileUploadDropzoneProps } from "./components/upload/FileUploadDropzone";

// Settings page for apps with no app-specific settings (shared)
export { default as SettingsPage } from "./pages/SettingsPage";
export type { SettingsPageProps } from "./types/settings-page-props";

// Support / donation page (shared across all apps)
export { default as Support } from "./pages/Support";
export { default as TransparencyWidget } from "./components/widgets/TransparencyWidget";
export { default as KofiButton } from "./components/widgets/KofiButton";
export { default as YouTubeEmbed } from "./components/embed/YouTubeEmbed";

// Hooks
export { useRadioGroup } from "./hooks/useRadioGroup";
export type { RadioItemProps } from "./types/RadioItemProps";
export { useDebouncedValue } from "./hooks/useDebouncedValue";
export { useForgetMutationArgs } from "./hooks/useForgetMutationArgs";
export { useMediaQuery } from "./hooks/useMediaQuery";
export { useLiveLocation } from "./hooks/useLiveLocation";
export { useLiveSearchParams } from "./hooks/useLiveSearchParams";
export { useUrlToken } from "./hooks/useUrlToken";
export { useScrollTopOnNavigate } from "./hooks/useScrollTopOnNavigate";
export type { ScrollTopOnNavigateOptions } from "./types/scroll-top-on-navigate-options";
export { useDismissable } from "./hooks/useDismissable";
export { useTheme } from "./hooks/useTheme";
export { useToast } from "./hooks/useToast";
export { useCooldown } from "./hooks/useCooldown";
export type { Cooldown } from "./hooks/useCooldown";
export { RATE_LIMIT_COOLDOWN_SECONDS } from "./constants/rate-limit-cooldown";
export { useUnsavedChangesGuard } from "./hooks/useUnsavedChangesGuard";
export { useRestoreFocusOnClose } from "./hooks/useRestoreFocusOnClose";
export type { UnsavedChangesGuard } from "./types/unsaved-changes-guard";
export type { UnsavedChangesGuardOptions } from "./types/unsaved-changes-guard-options";
export { useWarnBeforeUnload } from "./hooks/useWarnBeforeUnload";
