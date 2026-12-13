/** Where a vendor stands: an open-world spot, or the instance they are inside. */
export type VendorPlace =
  | { kind: "spot"; zoneId: number; zoneName: string; subzone: string; x: number; y: number }
  | { kind: "instance"; name: string };
