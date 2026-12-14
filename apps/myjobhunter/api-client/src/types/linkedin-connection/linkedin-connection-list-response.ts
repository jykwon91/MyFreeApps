import type { LinkedInConnection } from "./linkedin-connection";

export interface LinkedInConnectionListResponse {
  items: LinkedInConnection[];
  total: number;
}
