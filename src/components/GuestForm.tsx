"use client";

import { useMemo, useState } from "react";
import type { MenuItem } from "@/lib/types";

export default function GuestForm({ slug, items }: { slug: string; items: MenuItem[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<MenuItem[] | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const it of items) {
      const key = it.category || "Menu";
      map.set(key, [...(map.get(key) ?? []), it]);
    }
    return [...map.entries()];
  }, [items]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (selected.size === 0) return setError("Select at least one item.");
    setBusy(true);
    const res = await fetch(`/api/forms/${slug}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestName: name, guestEmail: email, notes, itemIds: [...selected] }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Something went wrong. Please try again.");
    setDone(items.filter((i) => selected.has(i.id)));
  }

  if (done) {
    return (
      <div className="card space-y-3" data-testid="confirmation">
        <h2 className="text-lg font-semibold">Thank you! We received your selections. The events team will follow up if anything is unclear.</h2>
        <ul className="list-disc pl-5 text-sm">
          {done.map((i) => (
            <li key={i.id}>{i.name}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {groups.map(([category, list]) => (
        <fieldset key={category} className="card space-y-3">
          <legend className="px-1 text-sm font-semibold uppercase tracking-wide text-stone-500">{category}</legend>
          {list.map((it) => (
            <label key={it.id} className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-stone-50">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4"
                checked={selected.has(it.id)}
                onChange={() => toggle(it.id)}
                name="items"
                value={it.id}
              />
              <span>
                <span className="font-medium">{it.name}</span>
                {it.description && <span className="block text-sm text-stone-500">{it.description}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ))}

      <div className="card grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="guestName">Your name</label>
          <input id="guestName" required className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="guestEmail">Email</label>
          <input id="guestEmail" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="notes">Notes for the team (allergies, etc.)</label>
          <textarea id="notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? "Submitting..." : `Submit ${selected.size} selection${selected.size === 1 ? "" : "s"}`}
      </button>
    </form>
  );
}
