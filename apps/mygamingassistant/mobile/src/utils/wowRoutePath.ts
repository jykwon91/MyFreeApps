import type { RouteBelow } from "../types/RouteBelow";

/** The website's path for a screen of the WoW stack, from its route: "races/[race]" with `race` is "/wow-forever/races/orc". */
export function wowRoutePath({ name, params }: RouteBelow): string {
  const filled = name.replace(/\[(\w+)\]/g, (_match, key: string) => String((params as Record<string, unknown> | undefined)?.[key]));
  return `/wow-forever/${filled}`.replace(/\/index$/, "");
}
