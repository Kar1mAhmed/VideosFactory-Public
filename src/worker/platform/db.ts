// Thin typed helpers over D1 for the repos, and reading JSON columns. SQL always uses `?`
// bindings; never build SQL from input.

export const first = <T>(db: D1Database, sql: string, ...binds: unknown[]): Promise<T | null> =>
  db
    .prepare(sql)
    .bind(...binds)
    .first<T>();

export const all = async <T>(db: D1Database, sql: string, ...binds: unknown[]): Promise<T[]> =>
  (
    await db
      .prepare(sql)
      .bind(...binds)
      .all<T>()
  ).results;

export const run = (db: D1Database, sql: string, ...binds: unknown[]): Promise<D1Result> =>
  db
    .prepare(sql)
    .bind(...binds)
    .run();

/** Several writes that belong together, in one transaction. */
export const batch = (db: D1Database, statements: D1PreparedStatement[]): Promise<D1Result[]> => db.batch(statements);

/** A JSON column read back, or `fallback` when it is empty or not valid JSON. */
export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

/** A trivial query, to tell whether the database answers (the health check). */
export const pingDatabase = (db: D1Database): Promise<unknown> => db.prepare("SELECT 1").first();
