import { db } from "./client.ts";

/**
 * Counts one login attempt for each key in a single atomic statement and returns the new counts.
 * A window starts on the first attempt and lasts windowMs; later attempts don't extend it.
 */
export async function recordLoginAttempts(keys: string[], now: number, windowMs: number): Promise<number[]> {
  const client = await db();
  const results = await client.batch(
    keys.map((key) => ({
      sql: `INSERT INTO login_attempts (key, count, until) VALUES (?, 1, ?)
            ON CONFLICT(key) DO UPDATE SET
              count = CASE WHEN until > ? THEN count + 1 ELSE 1 END,
              until = CASE WHEN until > ? THEN until ELSE excluded.until END
            RETURNING count`,
      args: [key, now + windowMs, now, now],
    })),
    "write",
  );
  return results.map((r) => Number(r.rows[0].count));
}

export async function clearLoginAttempt(key: string, globalKey: string): Promise<void> {
  const client = await db();
  await client.batch(
    [
      { sql: "DELETE FROM login_attempts WHERE key = ?", args: [key] },
      { sql: "UPDATE login_attempts SET count = MAX(count - 1, 0) WHERE key = ?", args: [globalKey] },
    ],
    "write",
  );
}
