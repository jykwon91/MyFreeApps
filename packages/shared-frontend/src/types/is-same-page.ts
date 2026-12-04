/** Whether the address bar's path still shows the page that rendered at `rendered`. */
export type IsSamePage = (live: string, rendered: string) => boolean;
