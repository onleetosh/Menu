import Link from "next/link";
import { notFound } from "next/navigation";
import SendToTripleseat from "@/components/SendToTripleseat";
import { getFormByEventId, listSubmissions, listTripleseatSends } from "@/lib/db";
import {
  GoogleFormsError,
  choiceCategory,
  listGoogleFormResponses,
  type GoogleFormResponse,
} from "@/lib/google-forms";
import type { EventForm, MenuItem } from "@/types/menu";

export const dynamic = "force-dynamic";

function byCategory(items: MenuItem[]): [string, MenuItem[]][] {
  const groups = new Map<string, MenuItem[]>();
  for (const it of items) {
    const key = it.category || "Menu";
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  return [...groups];
}

const questionLabel = (title: string) => choiceCategory(title) ?? title;

/** Per-response Tripleseat result plus the "Send to Tripleseat" button (hidden once written). */
function TripleseatStatus({
  eventId,
  responseId,
  send,
}: {
  eventId: string;
  responseId: string;
  send?: { status: string; detail: string; sentAt: string };
}) {
  const label: Record<string, string> = {
    updated: "Sent to Tripleseat",
    dry_run: "Dry run (nothing written to Tripleseat)",
    failed: "Send failed",
    sending: "Sending...",
  };
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-t border-stone-100 pt-3">
      <div className="text-xs text-stone-500">
        {send ? (
          <>
            <span className={send.status === "failed" ? "text-red-600" : send.status === "updated" ? "text-emerald-700" : ""}>
              Tripleseat: {label[send.status] ?? send.status}
            </span>{" "}
            · {send.sentAt} UTC
            {send.detail && <pre className="mt-1 max-w-xl whitespace-pre-wrap font-mono">{send.detail}</pre>}
          </>
        ) : (
          "Tripleseat: not sent yet"
        )}
      </div>
      {send?.status !== "updated" && <SendToTripleseat eventId={eventId} responseId={responseId} />}
    </div>
  );
}

/** Responses for forms made with Google Forms, read live from the Forms API on every page load. */
async function GoogleResponses({ form }: { form: EventForm & { googleFormId: string } }) {
  const editUrl = `https://docs.google.com/forms/d/${encodeURIComponent(form.googleFormId)}/edit#responses`;
  let responses: GoogleFormResponse[];
  try {
    responses = await listGoogleFormResponses(form.googleFormId);
  } catch (err) {
    if (!(err instanceof GoogleFormsError)) throw err;
    return (
      <div className="card space-y-2 text-sm">
        <p className="text-red-700">Could not load responses from Google Forms: {err.message}</p>
        <a className="underline" href={editUrl} target="_blank" rel="noopener noreferrer">
          Open responses in Google Forms
        </a>
      </div>
    );
  }

  const sends = await listTripleseatSends(form.id);

  return (
    <>
      <p className="text-sm text-stone-500">
        {responses.length} response{responses.length === 1 ? "" : "s"} ·{" "}
        <a className="underline" href={editUrl} target="_blank" rel="noopener noreferrer">
          Open in Google Forms
        </a>
      </p>
      {responses.length === 0 ? (
        <p className="card text-sm text-stone-500">No guest has submitted this form yet.</p>
      ) : (
        responses.map((r, i) => (
          <article key={r.id} className="card space-y-3" data-testid="submission">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Response #{responses.length - i}</h2>
              <span className="text-xs text-stone-500">
                {r.submittedAt ? new Date(r.submittedAt).toISOString().slice(0, 16).replace("T", " ") : ""} UTC
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {r.answers.map((a) => (
                <div key={a.question}>
                  <h3 className="text-xs font-semibold uppercase text-stone-500">{questionLabel(a.question)}</h3>
                  {a.values.length === 1 && !a.question.startsWith("Choose ") ? (
                    <p className="whitespace-pre-wrap text-sm">{a.values[0]}</p>
                  ) : (
                    <ul className="list-disc pl-5 text-sm">
                      {a.values.map((v) => (
                        <li key={v}>{v}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <TripleseatStatus eventId={form.eventId} responseId={r.id} send={sends.get(r.id)} />
          </article>
        ))
      )}
    </>
  );
}

export default async function EventSubmissionsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const form = await getFormByEventId(eventId);
  if (!form) notFound();
  const googleFormId = form.googleFormId;
  if (googleFormId) {
    return (
      <div className="space-y-6">
        <Link href="/team/forms" className="text-sm underline">
          ← Back to forms
        </Link>
        <header>
          <h1 className="text-2xl font-semibold">{form.title}</h1>
          <p className="text-sm text-stone-500">
            Tripleseat event <span className="font-mono">{form.eventId}</span> · Google Form
          </p>
        </header>
        <GoogleResponses form={{ ...form, googleFormId }} />
      </div>
    );
  }
  const submissions = await listSubmissions(form.id);

  return (
    <div className="space-y-6">
      <Link href="/team/forms" className="text-sm underline">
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
              <h2 className="font-semibold">Submission #{s.id}</h2>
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
