/** A route param as one string: expo-router gives an array when the link repeats the name. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
