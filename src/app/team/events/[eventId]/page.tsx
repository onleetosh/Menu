import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormByEventId, listSubmissions } from "@/lib/db";
import type { MenuItem } from "@/lib/types";

export const dynamic = "force-dynamic";

function byCategory(items: MenuItem[]): [string, MenuItem[]][] {
  const groups = new Map<string, MenuItem[]>();
  for (const it of items) {
    const key = it.category || "Menu";
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  return [...groups];
}

export default async function EventSubmissionsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const form = getFormByEventId(eventId);
  if (!form) notFound();
  const submissions = listSubmissions(form.id);

  return (
    <div className="space-y-6">
      <Link href="/team" className="text-sm underline">
        ← Back to forms
      </Link>
      <header>
        <h1 className="text-2xl font-semibold">{form.title}</h1>
        <p className="text-sm text-stone-500">
          Tripleseat event <span className="font-mono">{form.eventId}</span> · {submissions.length} submission
          {submissions.length === 1 ? "" : "s"}
        </p>
      </header>

      {submissions.length === 0 ? (
        <p className="card text-sm text-stone-500">No guest has submitted this form yet.</p>
      ) : (
        submissions.map((s) => (
          <article key={s.id} className="card space-y-3" data-testid="submission">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-semibold">{s.guestName}</h2>
                <a href={`mailto:${s.guestEmail}`} className="text-sm underline">
                  {s.guestEmail}
                </a>
              </div>
              <span className="text-xs text-stone-500">{s.createdAt} UTC</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {byCategory(s.selections).map(([category, items]) => (
                <div key={category}>
                  <h3 className="text-xs font-semibold uppercase text-stone-500">{category}</h3>
                  <ul className="list-disc pl-5 text-sm">
                    {items.map((it) => (
                      <li key={it.id}>{it.name}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {s.notes && (
              <p className="text-sm">
                <span className="font-semibold">Notes:</span> {s.notes}
              </p>
            )}
            <p className="text-xs text-stone-500">
              Tripleseat: {s.tripleseatStatus} · Email: {s.emailStatus}
            </p>
          </article>
        ))
      )}
    </div>
  );
}
