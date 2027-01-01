import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import { MODEL_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { baseApi } from "@platform/core/store/baseApi";
import { PEOPLE_LIST_ID, PEOPLE_TAG } from "../constants/peopleTag";
import type { OutreachDraft } from "../types/person/outreach-draft";
import type { OutreachDraftRequest } from "../types/person/outreach-draft-request";
import type { Person } from "../types/person/person";
import type { PersonCreateRequest } from "../types/person/person-create-request";
import type { PersonListResponse } from "../types/person/person-list-response";
import type { PersonUpdateArgs } from "../types/person/person-update-args";
import type { PeopleState } from "../types/people-state";
import { dueListWithPerson } from "../utils/dueListWithPerson";
import { listWithPerson } from "../utils/listWithPerson";
import { personChangedCurrent } from "../utils/personChangedCurrent";
import { draftKind, noteDraft } from "../utils/personDrafts";
import { noteWrite } from "../utils/personWrites";
import { removalIsDone } from "../utils/removalIsDone";
import { withoutListItem } from "../utils/withoutListItem";

const peopleApi = baseApi.enhanceEndpoints({ addTagTypes: [PEOPLE_TAG] }).injectEndpoints({
  endpoints: (build) => ({
    /** GET /people?company_id=: everyone saved at one company, with or without an application. */
    listCompanyPeople: build.query<PersonListResponse, string>({
      query: (companyId) => ({ url: "/people", method: "GET", params: { company_id: companyId } }),
      providesTags: [{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }],
    }),

    /** GET /people: everyone saved, for the People page. */
    listPeople: build.query<PersonListResponse, void>({
      query: () => ({ url: "/people", method: "GET" }),
      providesTags: [{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }],
    }),

    /** GET /people?due=true: who to follow up with today, for the Dashboard's count. */
    listDuePeople: build.query<PersonListResponse, void>({
      query: () => ({ url: "/people", method: "GET", params: { due: true } }),
      providesTags: [{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }],
    }),

    /** GET /people/{id}: one person, wherever they are (to open an already saved one). */
    getPerson: build.query<Person, string>({
      query: (id) => ({ url: `/people/${id}`, method: "GET" }),
      providesTags: (_result, _err, id) => [{ type: PEOPLE_TAG, id }],
    }),

    createPerson: build.mutation<Person, PersonCreateRequest>({
      query: (body) => ({ url: "/people", method: "POST", data: body }),
      invalidatesTags: [{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }],
    }),

    /**
     * PATCH /people/{id}, sent with the version the change was decided on. A person changed since (on another device or
     * screen) is a 409 whose `current` is put in place of the cached one, so the screen shows them as they are now.
     */
    updatePerson: build.mutation<Person, PersonUpdateArgs>({
      query: ({ id, patch, expectedUpdatedAt }) => ({
        url: `/people/${id}`,
        method: "PATCH",
        data: { ...patch, expected_updated_at: expectedUpdatedAt },
      }),
      invalidatesTags: (_result, _err, { id }) => [
        { type: PEOPLE_TAG, id: PEOPLE_LIST_ID },
        { type: PEOPLE_TAG, id },
      ],
      // The saved person replaces the old one in every list that holds them at once, so a screen never
      // shows the old status between the save and the reload, or after a reload that fails.
      async onQueryStarted({ id }, { dispatch, queryFulfilled, requestId }) {
        noteWrite(id, requestId);
        try {
          dispatch(cachedPerson((await queryFulfilled).data));
        } catch (rejection) {
          const current = typeof rejection === "object" && rejection !== null && "error" in rejection ? personChangedCurrent(rejection.error) : null;
          if (current !== null) dispatch(cachedPerson(current));
        }
      },
    }),

    /** POST /people/{id}/draft: Claude writes a message, which the server saves on the person. */
    draftPersonMessage: build.mutation<OutreachDraft, { id: string; request: OutreachDraftRequest }>({
      query: ({ id, request }) => ({ url: `/people/${id}/draft`, method: "POST", data: request, timeout: MODEL_REQUEST_TIMEOUT_MS }),
      invalidatesTags: (_result, _err, { id }) => [
        { type: PEOPLE_TAG, id: PEOPLE_LIST_ID },
        { type: PEOPLE_TAG, id },
      ],
      // The person as saved with the draft replaces the cached one as the answer arrives, so a screen opened before the
      // reload reads the new message, not the one before it. Not when a newer request has started since: its answer is the one that stays.
      async onQueryStarted({ id, request }, { dispatch, queryFulfilled, requestId }) {
        noteDraft(id, requestId, request.kind);
        let answer: OutreachDraft;
        try {
          answer = (await queryFulfilled).data;
        } catch {
          return;
        }
        if (draftKind(id, requestId) === null) return;
        dispatch(cachedPerson(answer.person));
      },
    }),

    deletePerson: build.mutation<void, { id: string; companyId: string }>({
      query: ({ id }) => ({ url: `/people/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: PEOPLE_TAG, id: PEOPLE_LIST_ID }],
      // Once the person is gone (deleted, or a 404), they leave the cached list at once, so they
      // drop off the screen even if the reload that follows fails.
      async onQueryStarted({ id, companyId }, { dispatch, queryFulfilled }) {
        if (!(await removalIsDone(queryFulfilled))) return;
        dispatch(peopleApi.util.updateQueryData("listCompanyPeople", companyId, (list) => withoutListItem(list, id)));
        dispatch(peopleApi.util.updateQueryData("listPeople", undefined, (list) => withoutListItem(list, id)));
        dispatch(peopleApi.util.updateQueryData("listDuePeople", undefined, (list) => withoutListItem(list, id)));
      },
    }),
  }),
});

/** The person as the server has them, in place of the cached one in every list that holds them. */
function cachedPerson(person: Person): ThunkAction<void, PeopleState, unknown, UnknownAction> {
  return (dispatch) => {
    dispatch(peopleApi.util.updateQueryData("listPeople", undefined, (list) => listWithPerson(list, person)));
    dispatch(peopleApi.util.updateQueryData("listDuePeople", undefined, (list) => dueListWithPerson(list, person)));
    dispatch(peopleApi.util.updateQueryData("listCompanyPeople", person.company_id, (list) => listWithPerson(list, person)));
    dispatch(peopleApi.util.updateQueryData("getPerson", person.id, () => person));
  };
}

export const {
  useListCompanyPeopleQuery,
  useListPeopleQuery,
  useListDuePeopleQuery,
  useLazyGetPersonQuery,
  useCreatePersonMutation,
  useUpdatePersonMutation,
  useDeletePersonMutation,
  useDraftPersonMessageMutation,
} = peopleApi;

export { peopleApi };
