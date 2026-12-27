import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { AxiosAdapter } from "axios";
import { aProperty } from "./propertiesVendorsServer";

export const LEASE_HOUSES: readonly Property[] = [aProperty({ id: "h1", name: "Test House 1" }), aProperty({ id: "h2", name: "Test House 2" })];

/** Answers the houses a lease screen asks for, and leaves every other request to the suite's own server. */
export function withLeaseHouses(adapter: AxiosAdapter, houses: readonly Property[] = LEASE_HOUSES): AxiosAdapter {
  return (config) => (config.url === "/properties" ? Promise.resolve({ data: houses, status: 200, statusText: "", headers: {}, config }) : adapter(config));
}
