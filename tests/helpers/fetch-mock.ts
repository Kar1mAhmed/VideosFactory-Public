// Outbound fetch guard for integration tests. The Worker runs in the same isolate as the
// tests, so replacing globalThis.fetch covers every call it makes to an outside service
// (YouTube, Meta, TikTok, ElevenLabs, Modal, Google Drive...). Nothing unmocked gets out:
// an unmatched request fails and is recorded in `blockedRequests()`.

export interface MockedRequest {
  url: string;
  method: string;
  /** The request body when it was sent as a string (JSON payloads). */
  body?: string;
}

type Matcher = (request: MockedRequest) => boolean;
type Responder = (request: MockedRequest) => Response | Promise<Response>;

interface Mock {
  matches: Matcher;
  respond: Responder;
}

const mocks: Mock[] = [];
const blocked: MockedRequest[] = [];
let installed = false;

function describeRequest(input: RequestInfo | URL, init?: RequestInit): MockedRequest {
  if (input instanceof Request) return { url: input.url, method: input.method.toUpperCase() };
  return { url: String(input), method: (init?.method ?? "GET").toUpperCase(), body: typeof init?.body === "string" ? init.body : undefined };
}

export function blockOutsideFetch(): void {
  if (installed) return;
  installed = true;
  const guarded = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = describeRequest(input, init);
    const mock = mocks.find((m) => m.matches(request));
    if (mock) return mock.respond(request);
    blocked.push(request);
    throw new Error(`Outside request blocked in a test: ${request.method} ${request.url}`);
  };
  globalThis.fetch = guarded as typeof fetch;
}

/** Answers outbound requests whose URL starts with `prefix` (and, if given, use `method`). */
export function mockFetch(prefix: string, respond: Responder, method?: string): void {
  mocks.push({ matches: (r) => r.url.startsWith(prefix) && (!method || r.method === method.toUpperCase()), respond });
}

export const blockedRequests = (): readonly MockedRequest[] => blocked;

export function resetFetchMocks(): void {
  mocks.length = 0;
  blocked.length = 0;
}
