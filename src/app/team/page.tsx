import Link from "next/link";
import { headers } from "next/headers";
import FormBuilder from "@/components/FormBuilder";
import { listForms, listSubmissions, listTemplates } from "@/lib/db";
import { countGoogleFormResponses } from "@/lib/google-forms";
import { tripleseatConnected } from "@/lib/tripleseat";

export const dynamic = "force-dynamic";

// Menu Forms pagination: the table shows FORMS_PER_PAGE forms at a time (newest first).
// The current page comes from the URL (?page=2), so Previous/Next are plain links and
// out-of-range values are clamped to the first/last page.
const FORMS_PER_PAGE = 10;

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ page?: string; tripleseat?: string; tripleseat_error?: string }> }) {
  const query = await searchParams;
  const connected = await tripleseatConnected();
  const allForms = await listForms();
  const pageCount = Math.max(1, Math.ceil(allForms.length / FORMS_PER_PAGE));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const forms = allForms.slice((page - 1) * FORMS_PER_PAGE, page * FORMS_PER_PAGE);
  const submissions = await listSubmissions();
  const googleCounts = await countGoogleFormResponses(
    forms.flatMap((f) => (f.googleFormId ? [f.googleFormId] : [])),
  );
  const h = await headers();
  const base = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, "") || `http://${h.get("host")}`;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Guest menu forms</h1>
        {/* Tripleseat connection: staff log in to Tripleseat once; the refresh token is kept in the database. */}
        <div className="flex items-center gap-3 text-sm">
          {connected ? (
            <span className="text-emerald-700">Tripleseat connected</span>
          ) : (
            <span className="text-stone-500">Tripleseat not connected</span>
          )}
          <a href="/api/tripleseat/connect" className="btn-secondary">
            {connected ? "Reconnect" : "Connect Tripleseat"}
          </a>
        </div>
      </header>
      {query.tripleseat === "connected" && (
        <p className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Tripleseat connected.</p>
      )}
      {query.tripleseat_error && (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Tripleseat connection failed: {query.tripleseat_error}
        </p>
      )}
      {process.env.TRIPLESEAT_DRY_RUN === "1" && (
        <p className="text-xs text-stone-500">Tripleseat dry run is on (TRIPLESEAT_DRY_RUN=1): sends are previewed, not written.</p>
      )}

      <FormBuilder templates={await listTemplates()} />

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Menu Forms</h2>
        {allForms.length === 0 ? (
          <p className="text-sm text-stone-500">No forms yet.</p>
        ) : (
          <table className="w-full text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2">Event</th>
                <th>Title</th>
                <th>Items</th>
                <th>Responses</th>
                <th>Guest link</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => {
                const subs = submissions.filter((s) => s.formId === f.id);
                const last = subs[0];
                const guestUrl = f.googleFormUrl ?? `${base}/f/${f.slug}`;
                const editUrl = f.googleFormId
                  ? `https://docs.google.com/forms/d/${encodeURIComponent(f.googleFormId)}/edit`
                  : null;
                return (
                  <tr key={f.id} className="border-t border-stone-100 align-top">
                    <td className="py-2 font-mono">{f.eventId}</td>
                    <td>{f.title}</td>
                    <td>{f.items.length}</td>
                    <td>
                      {editUrl ? (
                        <>
                          <Link href={`/team/events/${f.eventId}`} className="underline">
                            {googleCounts.get(f.googleFormId!) ?? "?"} · View
                          </Link>
                          <a
                            className="block text-xs text-stone-500 underline"
                            href={editUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open in Google Forms
                          </a>
                        </>
                      ) : (
                        <>
                          <Link href={`/team/events/${f.eventId}`} className="underline">
                            {subs.length} · View
                          </Link>
                          {last && (
                            <span className="block text-xs text-stone-500">
                              Tripleseat: {last.tripleseatStatus} · Email: {last.emailStatus}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td>
                      <a className="font-mono text-xs underline" href={guestUrl} target="_blank" rel="noopener noreferrer">
                        {guestUrl}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {/* Menu Forms pagination controls: only shown when there are more than FORMS_PER_PAGE forms. */}
        {pageCount > 1 && (
          <nav className="flex items-center justify-between text-sm" aria-label="Menu Forms pages">
            <span className="text-stone-500">
              Showing {(page - 1) * FORMS_PER_PAGE + 1}–{(page - 1) * FORMS_PER_PAGE + forms.length} of {allForms.length}
            </span>
            <span className="flex gap-3">
              {page > 1 ? (
                <Link href={`/team?page=${page - 1}`} className="underline">← Previous</Link>
              ) : (
                <span className="text-stone-300">← Previous</span>
              )}
              <span>
                Page {page} of {pageCount}
              </span>
              {page < pageCount ? (
                <Link href={`/team?page=${page + 1}`} className="underline">Next →</Link>
              ) : (
                <span className="text-stone-300">Next →</span>
              )}
            </span>
          </nav>
        )}
      </section>
    </div>
  );
}
