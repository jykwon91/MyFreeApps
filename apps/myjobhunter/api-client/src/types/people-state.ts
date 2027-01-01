import type { peopleApi } from "../store/peopleApi";

/** The store state the people cache selectors read: the base api's own state type doesn't know this app's tag type. */
export type PeopleState = Parameters<typeof peopleApi.util.selectCachedArgsForQuery>[0];
