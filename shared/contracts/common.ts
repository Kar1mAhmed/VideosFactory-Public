// Wire types every feature shares. Pure types, used by the Worker's routes and the dashboard's calls.

/** The answer of an endpoint that only confirms it did what was asked (a delete, a sign-out, a save). */
export interface OkResponse {
  ok: true;
}

/** What every refused request answers (the error handler in src/worker/platform/http.ts writes it). */
export interface ErrorResponse {
  error: string;
}
