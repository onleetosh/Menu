import { CONTINUE_QUESTION, type GoogleFormResponse } from "../../features/integrations/google/lib/form-values.ts";
import { getAccessToken, isRecord, requestGoogle } from "./client.ts";

/** Reads a form's responses (newest first), with answers in the form's question order. */
export async function listGoogleFormResponses(formId: string): Promise<GoogleFormResponse[]> {
  const accessToken = await getAccessToken();
  const init = { headers: { Authorization: `Bearer ${accessToken}` } };
  const base = `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}`;

  const form = await requestGoogle(base, init, "Google Form lookup");
  const questions: { id: string; title: string }[] = [];
  for (const item of Array.isArray(form.items) ? form.items : []) {
    if (!isRecord(item) || !isRecord(item.questionItem) || !isRecord(item.questionItem.question)) continue;
    const id = item.questionItem.question.questionId;
    if (typeof id === "string" && item.title !== CONTINUE_QUESTION) questions.push({ id, title: typeof item.title === "string" ? item.title : "Question" });
  }

  const raw: Record<string, unknown>[] = [];
  let pageToken = "";
  do {
    const page = await requestGoogle(
      `${base}/responses${pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      init,
      "Google Form responses",
    );
    if (Array.isArray(page.responses)) raw.push(...page.responses.filter(isRecord));
    pageToken = typeof page.nextPageToken === "string" ? page.nextPageToken : "";
  } while (pageToken);

  return raw
    .map((r) => {
      const answers = isRecord(r.answers) ? r.answers : {};
      return {
        id: String(r.responseId ?? ""),
        submittedAt: String(r.lastSubmittedTime ?? r.createTime ?? ""),
        answers: questions
          .map((q) => {
            const answer = answers[q.id];
            const text = isRecord(answer) && isRecord(answer.textAnswers) ? answer.textAnswers.answers : [];
            const values = (Array.isArray(text) ? text : [])
              .map((a) => (isRecord(a) && typeof a.value === "string" ? a.value : ""))
              .filter(Boolean);
            return { question: q.title, values };
          })
          .filter((a) => a.values.length > 0),
      };
    })
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** Response count per form ID; null where Google could not be read (e.g. not configured or no access). */
export async function countGoogleFormResponses(formIds: string[]): Promise<Map<string, number | null>> {
  const counts = new Map<string, number | null>(formIds.map((id) => [id, null]));
  if (formIds.length === 0) return counts;
  let accessToken: string;
  try {
    accessToken = await getAccessToken();
  } catch {
    return counts;
  }
  const init = { headers: { Authorization: `Bearer ${accessToken}` } };
  await Promise.all(
    formIds.map(async (formId) => {
      try {
        let total = 0;
        let pageToken = "";
        do {
          const page = await requestGoogle(
            `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}/responses${pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""}`,
            init,
            "Google Form responses",
          );
          total += Array.isArray(page.responses) ? page.responses.length : 0;
          pageToken = typeof page.nextPageToken === "string" ? page.nextPageToken : "";
        } while (pageToken);
        counts.set(formId, total);
      } catch {
        counts.set(formId, null);
      }
    }),
  );
  return counts;
}
