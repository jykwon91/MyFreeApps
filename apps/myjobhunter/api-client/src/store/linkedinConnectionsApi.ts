import { UPLOAD_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { baseApi } from "@platform/core/store/baseApi";
import { DISCOVERED_JOB_TAG } from "../constants/discoverTags";
import { LINKEDIN_CONNECTIONS_LIST_ID, LINKEDIN_CONNECTIONS_TAG } from "../constants/linkedInConnectionTags";
import { PEOPLE_LIST_ID, PEOPLE_TAG } from "../constants/peopleTag";
import type { LinkedInConnectionListResponse } from "../types/linkedin-connection/linkedin-connection-list-response";
import type { LinkedInImportResponse } from "../types/linkedin-connection/linkedin-import-response";
import type { LinkedInSummary } from "../types/linkedin-connection/linkedin-summary";
import type { LinkedInTrackRequest } from "../types/linkedin-connection/linkedin-track-request";
import type { Person } from "../types/person/person";

const connections = { type: LINKEDIN_CONNECTIONS_TAG, id: LINKEDIN_CONNECTIONS_LIST_ID } as const;
const people = { type: PEOPLE_TAG, id: PEOPLE_LIST_ID } as const;
/** Importing or deleting changes the badges on people and on discovered jobs too. */
const EVERYTHING_THAT_SHOWS_CONNECTIONS = [
  connections,
  { type: PEOPLE_TAG } as const,
  { type: DISCOVERED_JOB_TAG } as const,
];

const linkedinConnectionsApi = baseApi
  .enhanceEndpoints({ addTagTypes: [LINKEDIN_CONNECTIONS_TAG, PEOPLE_TAG, DISCOVERED_JOB_TAG] })
  .injectEndpoints({
    endpoints: (build) => ({
      getLinkedInSummary: build.query<LinkedInSummary, void>({
        query: () => ({ url: "/linkedin-connections/summary", method: "GET" }),
        providesTags: [connections],
      }),

      /** POST /linkedin-connections/import: the form's `file` replaces what was imported before. */
      importLinkedInConnections: build.mutation<LinkedInImportResponse, FormData>({
        query: (formData) => ({
          url: "/linkedin-connections/import",
          method: "POST",
          data: formData,
          timeout: UPLOAD_REQUEST_TIMEOUT_MS,
        }),
        invalidatesTags: EVERYTHING_THAT_SHOWS_CONNECTIONS,
      }),

      deleteLinkedInConnections: build.mutation<void, void>({
        query: () => ({ url: "/linkedin-connections", method: "DELETE" }),
        invalidatesTags: EVERYTHING_THAT_SHOWS_CONNECTIONS,
      }),

      /** Also tagged with people: adding or removing one changes which connections are tracked. */
      listCompanyConnections: build.query<LinkedInConnectionListResponse, string>({
        query: (companyId) => ({ url: `/companies/${companyId}/connections`, method: "GET" }),
        providesTags: [connections, people],
      }),

      trackLinkedInConnection: build.mutation<Person, { id: string; request: LinkedInTrackRequest }>({
        query: ({ id, request }) => ({ url: `/linkedin-connections/${id}/track`, method: "POST", data: request }),
        invalidatesTags: [people],
      }),
    }),
  });

export const {
  useGetLinkedInSummaryQuery,
  useImportLinkedInConnectionsMutation,
  useDeleteLinkedInConnectionsMutation,
  useListCompanyConnectionsQuery,
  useTrackLinkedInConnectionMutation,
} = linkedinConnectionsApi;

export { linkedinConnectionsApi };
