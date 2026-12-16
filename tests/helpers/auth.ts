// Signing in through the real flows: the first admin through /api/auth/setup, a member
// through an admin's invite (POST /api/users, then the invite link's password form).
import { TEST_SETUP_CODE } from "./test-env";
import { api, apiOk, cookieFrom, str } from "./http";

export type Role = "admin" | "member";

export const TEST_PASSWORD = "correct-horse-battery";
export const ADMIN = { name: "Ada Admin", email: "admin@videos.test" } as const;
export const MEMBER = { name: "Max Member", email: "member@videos.test" } as const;

const cache = new Map<string, string>();

async function login(email: string, password = TEST_PASSWORD): Promise<string> {
  const res = await api("POST", "/api/auth/login", { body: { email, password } });
  if (res.status !== 200) throw new Error(`Login for ${email} failed with ${res.status}: ${res.text}`);
  return cookieFrom(res.headers);
}

async function setupAdmin(): Promise<string> {
  const state = await apiOk("GET", "/api/auth/state");
  if (state.needsSetup !== true) return login(ADMIN.email);
  const res = await api("POST", "/api/auth/setup", { body: { code: TEST_SETUP_CODE, name: ADMIN.name, email: ADMIN.email, password: TEST_PASSWORD } });
  if (res.status !== 200) throw new Error(`Setup failed with ${res.status}: ${res.text}`);
  return cookieFrom(res.headers);
}

/** Takes an invite link from the API and sets the password through it; returns the new session cookie. */
export async function acceptInvite(inviteUrl: string, password = TEST_PASSWORD): Promise<string> {
  const token = new URL(inviteUrl).pathname.split("/").pop() ?? "";
  const res = await api("POST", `/api/auth/invite/${token}`, { body: { password } });
  if (res.status !== 200) throw new Error(`Accepting the invite failed with ${res.status}: ${res.text}`);
  return cookieFrom(res.headers);
}

/** Adds a person through the admin API and signs them in through their invite link. */
export async function inviteAndSignIn(person: { name: string; email: string; role?: Role }): Promise<{ id: string; cookie: string }> {
  const admin = await signIn("admin");
  const created = await apiOk("POST", "/api/users", { cookie: admin, body: { name: person.name, email: person.email, role: person.role ?? "member" } });
  return { id: str(created.id), cookie: await acceptInvite(str(created.inviteUrl)) };
}

/** A session cookie header for the test admin or the test member. Safe to call many times in a file. */
export async function signIn(role: Role): Promise<string> {
  const cached = cache.get(role);
  if (cached) {
    const state = await apiOk("GET", "/api/auth/state", { cookie: cached });
    if (state.user) return cached;
  }
  let cookie: string;
  if (role === "admin") cookie = await setupAdmin();
  else {
    const admin = await signIn("admin");
    const users = await apiOk("GET", "/api/users", { cookie: admin });
    const exists = Array.isArray(users.users) && users.users.some((u) => typeof u === "object" && u !== null && !Array.isArray(u) && u.email === MEMBER.email);
    cookie = exists ? await login(MEMBER.email) : (await inviteAndSignIn(MEMBER)).cookie;
  }
  cache.set(role, cookie);
  return cookie;
}
