/** How one raid supply stands: ticked or not, and why. */
export interface SupplyTickState {
  checked: boolean;
  /** Ticked by the player. */
  manual: boolean;
  /** Ticked for the player because it is in the bags: false once they unticked it. */
  auto: boolean;
}
