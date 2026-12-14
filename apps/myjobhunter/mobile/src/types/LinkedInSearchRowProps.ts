import type { LinkedInSearch } from "@myjobhunter/api-client/types/linkedin/linkedin-search";

export interface LinkedInSearchRowProps {
  search: LinkedInSearch;
  onChangeKeywords: (id: string, keywords: string) => void;
}
