"use client";

import type { MenuItem } from "@/types/menu";

type Props = {
  items: MenuItem[];
  onChange: (items: MenuItem[]) => void;
};

export default function ItemEditor({ items, onChange }: Props) {
  const update = (i: number, patch: Partial<MenuItem>) =>
    onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () =>
    onChange([
      ...items,
      { id: "", name: "", category: items[items.length - 1]?.category ?? "", description: "" },
    ]);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_1.4fr_1.6fr_0.8fr_auto] gap-2 text-xs font-medium uppercase text-stone-500">
        <span>Category</span>
        <span>Item</span>
        <span>Description</span>
        <span title="Item ID from Tripleseat Settings → Menus, for Menu Selections">Tripleseat ID</span>
        <span />
      </div>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_1.6fr_0.8fr_auto] items-center gap-2" data-testid="item-row">
          <input
            className="input"
            value={it.category ?? ""}
            onChange={(e) => update(i, { category: e.target.value })}
            placeholder="Category"
            aria-label={`Category for item ${i + 1}`}
          />
          <input
            className="input"
            value={it.name}
            onChange={(e) => update(i, { name: e.target.value, id: "" })}
            placeholder="Item name"
            aria-label={`Name for item ${i + 1}`}
          />
          <input
            className="input"
            value={it.description ?? ""}
            onChange={(e) => update(i, { description: e.target.value })}
            placeholder="Description (optional)"
            aria-label={`Description for item ${i + 1}`}
          />
          <input
            className="input font-mono"
            inputMode="numeric"
            value={it.tripleseatItemId ?? ""}
            onChange={(e) => update(i, { tripleseatItemId: e.target.value.replace(/\D/g, "") })}
            placeholder="optional"
            aria-label={`Tripleseat item ID for item ${i + 1}`}
          />
          <div className="flex gap-1">
            <button type="button" className="btn-secondary px-2" onClick={() => move(i, -1)} aria-label="Move up">
              ↑
            </button>
            <button type="button" className="btn-secondary px-2" onClick={() => move(i, 1)} aria-label="Move down">
              ↓
            </button>
            <button
              type="button"
              className="btn-secondary px-2 text-red-600"
              onClick={() => remove(i)}
              aria-label={`Remove item ${i + 1}`}
            >
              ✕
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn-secondary" onClick={add}>
        + Add item
      </button>
    </div>
  );
}
