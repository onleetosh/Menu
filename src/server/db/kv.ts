import { first, query } from "./client.ts";

export async function kvGet(key: string): Promise<string | undefined> {
  return (await first<{ value: string }>("SELECT value FROM kv WHERE key = ?", [key]))?.value;
}

export async function kvSet(key: string, value: string): Promise<void> {
  await query("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [
    key,
    value,
  ]);
}
