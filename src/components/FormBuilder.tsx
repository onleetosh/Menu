"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ItemEditor from "./ItemEditor";
import type { MenuItem, MenuTemplate } from "@/lib/types";

type Step = "source" | "review" | "done";
type MenuSource = "pdf" | "excel" | "template";

export default function FormBuilder({ templates }: { templates: MenuTemplate[] }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("source");
  const [eventId, setEventId] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState<MenuSource>("pdf");
  const [templateId, setTemplateId] = useState<number | "">(templates[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loadedFrom, setLoadedFrom] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [link, setLink] = useState("");
  const [editLink, setEditLink] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadItems(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d+$/.test(eventId.trim())) return setError("Enter the numeric Tripleseat event ID.");
    const sourceKey =
      source === "template"
        ? `template:${templateId}`
        : file
          ? `${source}:${file.name}:${file.size}:${file.lastModified}`
          : "";
    if (sourceKey && sourceKey === loadedFrom) {
      setStep("review");
      return;
    }
    if (source === "template") {
      const t = templates.find((t) => t.id === templateId);
      if (!t) return setError("Pick a template.");
      setItems(t.items);
      setLoadedFrom(sourceKey);
      if (!title) setTitle(t.name);
      setStep("review");
      return;
    }
    if (!file) return setError(source === "pdf" ? "Choose a menu PDF." : "Choose an Excel workbook.");
    // Hosting (Vercel) rejects uploads over 4.5 MB before they reach the app; use a 4 MB cap.
    if (file.size > 4 * 1024 * 1024) return setError("File is larger than 4 MB.");
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    const endpoint = source === "excel" ? "/api/team/parse-excel" : "/api/team/parse-pdf";
    const res = await fetch(endpoint, { method: "POST", body: fd });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? `Could not read ${source === "excel" ? "Excel workbook" : "PDF"}`);
    if (data.items.length === 0) setNotice("No items found automatically. Add them below.");
    setItems(data.items);
    setLoadedFrom(sourceKey);
    if (!title) setTitle(file.name.replace(/\.(pdf|xlsx?)$/i, ""));
    setStep("review");
  }

  async function publish() {
    setError("");
    const clean = items.filter((i) => i.name.trim());
    if (clean.length === 0) return setError("Add at least one item before creating the form.");
    setBusy(true);
    const res = await fetch("/api/team/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId: eventId.trim(), title, source: source === "template" ? "template" : "pdf", items: clean }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not create menu form");
    setLink(data.url);
    setEditLink(data.editUrl ?? "");
    setStep("done");
    router.refresh();
  }

  async function saveTemplate() {
    setError("");
    setNotice("");
    const res = await fetch("/api/team/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: templateName, items }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "Could not save template");
    setNotice(`Saved template "${data.template.name}".`);
    router.refresh();
  }

  function reset() {
    setStep("source");
    setEventId("");
    setTitle("");
    setFile(null);
    setItems([]);
    setLoadedFrom("");
    setTemplateName("");
    setLink("");
    setEditLink("");
    setNotice("");
    setError("");
  }

  return (
    <section className="card space-y-5">
      <h2 className="text-lg font-semibold">Create a guest menu form</h2>

      {step === "source" && (
        <form onSubmit={loadItems} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="eventId">Tripleseat event ID</label>
              <input id="eventId" className="input" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="e.g. 123456" />
            </div>
            <div>
              <label className="label" htmlFor="title">Form title (shown to guests)</label>
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Rehearsal Dinner Menu" />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="label">Menu source</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="source" checked={source === "pdf"} onChange={() => { setSource("pdf"); setFile(null); }} />
              Upload a menu PDF
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="source" checked={source === "excel"} onChange={() => { setSource("excel"); setFile(null); }} />
              Upload an Excel workbook (.xlsx or .xls)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="source" checked={source === "template"} onChange={() => { setSource("template"); setFile(null); }} disabled={templates.length === 0} />
              Use a saved template {templates.length === 0 && "(none saved yet)"}
            </label>
          </fieldset>

          {source === "template" ? (
            <select className="input" value={templateId} onChange={(e) => setTemplateId(Number(e.target.value))} aria-label="Template">
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.items.length} items)
                </option>
              ))}
            </select>
          ) : (
            <div className="space-y-2">
              <label className="flex w-fit cursor-pointer items-center gap-2 text-sm" title={source === "pdf" ? "Choose a menu PDF" : "Choose an Excel workbook"}>
                <input
                  type="file"
                  accept={source === "pdf" ? "application/pdf,.pdf" : ".xlsx,.xls"}
                  aria-label={source === "pdf" ? "Menu PDF" : "Excel workbook"}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
                <span className="flex h-10 w-10 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-50">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path strokeLinejoin="round" d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.06.44L11.5 7h8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
                  </svg>
                </span>
                <span className="text-stone-600">
                  {file ? file.name : source === "pdf" ? "Choose a menu PDF" : "Choose an Excel workbook"}
                </span>
              </label>
              {source === "excel" && (
                <p className="text-xs text-stone-500">
                  Imports all rows under Category and Menu Item headers, including package prices and selection rules.
                </p>
              )}
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary" disabled={busy}>
            {busy ? `Reading ${source === "excel" ? "Excel workbook" : "PDF"}...` : "Next: review items"}
          </button>
        </form>
      )}

      {step === "review" && (
        <div className="space-y-4">
          <p className="text-sm text-stone-600">
            Review the items for event <strong>{eventId}</strong>. Fix names, add missing items, or remove anything guests should not choose.
          </p>
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}
          <ItemEditor items={items} onChange={setItems} />
          <div className="flex flex-wrap items-end gap-2 border-t border-stone-200 pt-4">
            <input className="input max-w-xs" value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="Template name" aria-label="Template name" />
            <button type="button" className="btn-secondary" onClick={saveTemplate} disabled={!templateName.trim()}>
              Save as template
            </button>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => setStep("source")}>Back</button>
            <button type="button" className="btn-primary" onClick={publish} disabled={busy}>
              {busy ? "Creating..." : `Create Google Form (${items.filter((i) => i.name.trim()).length} items)`}
            </button>
          </div>
        </div>
      )}

      {step === "done" && (
        <div className="space-y-3">
          <p className="text-sm text-emerald-700">Google Form created for event {eventId}. Send this public link to the guest:</p>
          <div className="flex gap-2">
            <input readOnly className="input font-mono" value={link} aria-label="Guest link" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn-secondary" onClick={() => navigator.clipboard.writeText(link)}>Copy</button>
          </div>
          {editLink && (
            <a className="block text-sm underline" href={editLink} target="_blank" rel="noopener noreferrer">
              Review responses in Google Forms
            </a>
          )}
          <button type="button" className="btn-secondary" onClick={reset}>Create another</button>
        </div>
      )}
    </section>
  );
}
