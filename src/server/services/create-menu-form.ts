import "server-only";
import { DuplicateFormError, createForm, getFormByEventId, getTemplate, listForms } from "../db/index.ts";
import { GoogleFormsError, createGoogleMenuForm } from "../google/index.ts";
import { cleanItems } from "../../features/menus/lib/clean-items.ts";
import { ServiceError } from "./service-error.ts";

/** Saved forms with their guest link (Google Form, or the legacy in-app form) and Google edit link. */
export async function listMenuForms(baseUrl: string) {
  return (await listForms()).map((f) => ({
    ...f,
    url: f.googleFormUrl ?? `${baseUrl}/f/${f.slug}`,
    editUrl: f.googleFormId ? `https://docs.google.com/forms/d/${encodeURIComponent(f.googleFormId)}/edit` : null,
  }));
}

export type CreateMenuFormInput = {
  eventId?: string;
  title?: string;
  source?: string;
  templateId?: number;
  items?: unknown;
};

/** Creates the event's Google Form from the reviewed items (or a saved template) and stores it. */
export async function createMenuForm(input: CreateMenuFormInput) {
  const eventId = String(input.eventId ?? "").trim();
  if (!/^\d+$/.test(eventId)) throw new ServiceError("Tripleseat event ID must be numeric", 400);
  const source = input.source === "template" ? "template" : "pdf";

  let items = cleanItems(input.items);
  if (source === "template" && items.length === 0 && input.templateId) {
    items = (await getTemplate(Number(input.templateId)))?.items ?? [];
  }
  if (items.length === 0) throw new ServiceError("Add at least one menu item", 400);
  if (await getFormByEventId(eventId)) throw new ServiceError(`A form already exists for event ${eventId}`, 409);

  try {
    const title = String(input.title ?? "").trim() || `Event ${eventId} menu`;
    const googleForm = await createGoogleMenuForm({ eventId, title, items });
    const form = await createForm({
      eventId,
      title,
      items,
      source,
      googleFormId: googleForm.formId,
      googleFormUrl: googleForm.responderUrl,
    });
    return { form, url: googleForm.responderUrl, editUrl: googleForm.editUrl };
  } catch (err) {
    if (err instanceof DuplicateFormError) throw new ServiceError(err.message, 409);
    if (err instanceof GoogleFormsError) throw new ServiceError(err.message, err.status);
    throw err;
  }
}
