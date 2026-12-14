/** One row of the client item data, with its columns named. */
export interface ClientItem {
  readonly id: number;
  readonly name: string;
  readonly quality: number;
  readonly itemLevel: number;
  readonly requiredLevel: number;
  readonly inventoryType: string;
  readonly subclass: string | null;
  readonly classes: readonly string[] | null;
  readonly armor: number | null;
  /** min, max, speed, dps */
  readonly weapon: readonly [number, number, number, number] | null;
  readonly stats: Readonly<Record<string, number>>;
  readonly resistances: Readonly<Record<string, number>>;
  /** kind, text */
  readonly effects: readonly (readonly [string, string])[];
  readonly set: number;
  /** Why a sim must refuse the item; empty when it may use it. */
  readonly missing: readonly string[];
  readonly notes: readonly string[];
}
