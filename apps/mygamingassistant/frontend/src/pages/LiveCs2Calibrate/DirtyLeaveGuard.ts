export interface DirtyLeaveGuard {
  /** True while the router has blocked a navigation and the confirm dialog should show. */
  confirmOpen: boolean;
  /** The operator chose to discard edits and leave. */
  confirmLeave: () => void;
  /** The operator chose to stay. */
  cancelLeave: () => void;
}
