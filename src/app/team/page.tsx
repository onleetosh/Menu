import Link from "next/link";
import { headers } from "next/headers";
import FormBuilder from "@/components/FormBuilder";
import { listForms, listSubmissions, listTemplates } from "@/lib/db";
import { countGoogleFormResponses } from "@/lib/google-forms";

export const dynamic = "force-dynamic";

// Menu Forms pagination: the table shows FORMS_PER_PAGE forms at a time (newest first).
// The current page comes from the URL (?page=2), so Previous/Next are plain links and
// out-of-range values are clamped to the first/last page.
const FORMS_PER_PAGE = 10;

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const allForms = await listForms();
  const pageCount = Math.max(1, Math.ceil(allForms.length / FORMS_PER_PAGE));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1));
  const forms = allForms.slice((page - 1) * FORMS_PER_PAGE, page * FORMS_PER_PAGE);
  const submissions = await listSubmissions();
  const googleCounts = await countGoogleFormResponses(
    forms.flatMap((f) => (f.googleFormId ? [f.googleFormId] : [])),
  );
  const h = await headers();
  const base = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, "") || `http://${h.get("host")}`;

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Guest menu forms</h1>
      </header>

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
