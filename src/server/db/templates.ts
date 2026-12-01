import type { MenuItem, MenuTemplate } from "../../types/menu.ts";
import { first, query } from "./client.ts";

type TemplateRow = { id: number; name: string; items_json: string; created_at: string };

const toTemplate = (r: TemplateRow): MenuTemplate => ({
  id: r.id,
  name: r.name,
  items: JSON.parse(r.items_json),
  createdAt: r.created_at,
});

export async function listTemplates(): Promise<MenuTemplate[]> {
  return (await query<TemplateRow>("SELECT * FROM templates ORDER BY name")).map(toTemplate);
}

export async function getTemplate(id: number): Promise<MenuTemplate | null> {
  const row = await first<TemplateRow>("SELECT * FROM templates WHERE id = ?", [id]);
  return row ? toTemplate(row) : null;
}

export async function upsertTemplate(name: string, items: MenuItem[]): Promise<MenuTemplate> {
  const row = await first<TemplateRow>(
    `INSERT INTO templates (name, items_json) VALUES (?, ?)
     ON CONFLICT(name) DO UPDATE SET items_json = excluded.items_json RETURNING *`,
    [name, JSON.stringify(items)],
  );
  return toTemplate(row!);
}
