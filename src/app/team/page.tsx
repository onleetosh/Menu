import Link from "next/link";
import { headers } from "next/headers";
import FormBuilder from "@/components/FormBuilder";
import { listForms, listSubmissions, listTemplates } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const forms = listForms();
  const submissions = listSubmissions();
  const h = await headers();
  const base = process.env.APP_BASE_URL?.replace(/\/$/, "") || `http://${h.get("host")}`;

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Guest menu forms</h1>
      </header>

      <FormBuilder templates={listTemplates()} />

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Published forms</h2>
        {forms.length === 0 ? (
          <p className="text-sm text-stone-500">No forms yet.</p>
        ) : (
          <table className="w-full text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2">Event</th>
                <th>Title</th>
                <th>Items</th>
                <th>Submissions</th>
                <th>Guest link</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => {
                const subs = submissions.filter((s) => s.formId === f.id);
                const last = subs[0];
                return (
                  <tr key={f.id} className="border-t border-stone-100 align-top">
                    <td className="py-2 font-mono">{f.eventId}</td>
                    <td>{f.title}</td>
                    <td>{f.items.length}</td>
                    <td>
                      <Link href={`/team/events/${f.eventId}`} className="underline">
                        {subs.length} · View
                      </Link>
                      {last && (
                        <span className="block text-xs text-stone-500">
                          Tripleseat: {last.tripleseatStatus} · Email: {last.emailStatus}
                        </span>
                      )}
                    </td>
                    <td>
                      <a className="font-mono text-xs underline" href={`/f/${f.slug}`} target="_blank">
                        {`${base}/f/${f.slug}`}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
