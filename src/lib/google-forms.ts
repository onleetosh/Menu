import type { MenuItem } from "./types";

type GoogleForm = {
  formId?: unknown;
  responderUri?: unknown;
};

/** Checkbox option text for a menu item; responses are matched back to items by this text. */
export const googleOptionValue = (item: MenuItem) =>
  item.description ? `${item.name} — ${item.description}` : item.name;

export const NOTES_QUESTION = "Notes for the event team (optional)";

/** Checkbox questions are titled "Choose <category> items"; returns the category, or null for other questions. */
export const choiceCategory = (title: string) => title.match(/^Choose (.+) items$/)?.[1] ?? null;

export class GoogleFormsError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "GoogleFormsError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function requestGoogle(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store" });
  } catch (err) {
    throw new GoogleFormsError(`${label} request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiError = isRecord(data) && isRecord(data.error) ? data.error.message : undefined;
    const oauthCode = isRecord(data) && typeof data.error === "string" ? data.error : undefined;
    const oauthError = isRecord(data) ? data.error_description : undefined;
    const detail = [
      typeof apiError === "string" ? apiError : undefined,
      oauthCode,
      typeof oauthError === "string" ? oauthError : undefined,
    ]
      .filter(Boolean)
      .join(": ") || response.statusText;
    throw new GoogleFormsError(`${label} failed (${response.status}): ${detail}`);
  }
  if (!isRecord(data)) throw new GoogleFormsError(`${label} returned an invalid response`);
  return data;
}

async function getAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new GoogleFormsError(
      "Google Forms is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN.",
      503,
    );
  }

  const data = await requestGoogle(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    },
    "Google OAuth token refresh",
  );
  if (typeof data.access_token !== "string") {
    throw new GoogleFormsError("Google OAuth did not return an access token");
  }
  return data.access_token;
}

function createTextQuestion(title: string, paragraph: boolean, required: boolean, index: number) {
  return {
    createItem: {
      item: {
        title,
        questionItem: {
          question: {
            required,
            textQuestion: { paragraph },
          },
        },
      },
      location: { index },
    },
  };
}

export async function createGoogleMenuForm(input: {
  eventId: string;
  title: string;
  items: MenuItem[];
}): Promise<{ formId: string; responderUrl: string; editUrl: string }> {
  const accessToken = await getAccessToken();
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  const created = (await requestGoogle(
    "https://forms.googleapis.com/v1/forms?unpublished=false",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ info: { title: input.title, documentTitle: input.title } }),
    },
    "Google Form creation",
  )) as GoogleForm;

  if (
    typeof created.formId !== "string" ||
    !created.formId ||
    typeof created.responderUri !== "string" ||
    !created.responderUri
  ) {
    throw new GoogleFormsError("Google Forms API did not return a form ID and responder URL");
  }

  const groups = new Map<string, MenuItem[]>();
  for (const item of input.items) {
    const category = item.category?.trim() || "Menu";
    groups.set(category, [...(groups.get(category) ?? []), item]);
  }

  const partySizeItems = groups.get("Party Size");
  const addonEntry = [...groups.entries()].find(([category]) => /4[\s-–]*course.*add[\s-]?on/i.test(category));
  const fourCourseItem = partySizeItems?.find((item) =>
    /4[\s-–]*course.*family style/i.test(googleOptionValue(item)),
  );
  const showAddonConditionally = Boolean(partySizeItems && addonEntry && fourCourseItem);

  const requests: Record<string, unknown>[] = [
    { updateFormInfo: { info: { description: `Menu selections for Tripleseat event ${input.eventId}.` }, updateMask: "description" } },
    { updateSettings: { settings: { emailCollectionType: "DO_NOT_COLLECT" }, updateMask: "emailCollectionType" } },
  ];

  let itemIndex = 0;
  const addItem = (item: Record<string, unknown>, index = itemIndex) => {
    requests.push({ createItem: { item, location: { index } } });
    itemIndex += 1;
  };
  const addTextQuestion = (title: string, paragraph: boolean, required: boolean) => {
    requests.push(createTextQuestion(title, paragraph, required, itemIndex));
    itemIndex += 1;
  };
  const createChoiceItem = (
    category: string,
    items: MenuItem[],
    routeSectionIds?: { addon: string; menu: string },
  ) => {
    const singleChoice = category === "Party Size" || /\(Choose\s+1\)/i.test(category);
    const options = items.map((item) => {
      const value = googleOptionValue(item);
      if (!routeSectionIds) return { value };
      return {
        value,
        goToSectionId: /4[\s-–]*course.*family style/i.test(value)
          ? routeSectionIds.addon
          : routeSectionIds.menu,
      };
    });
    return {
      title: `Choose ${category} items`,
      questionItem: {
        question: {
          required: category === "Party Size",
          choiceQuestion: {
            type: singleChoice ? "RADIO" : "CHECKBOX",
            shuffle: false,
            options,
          },
        },
      },
    };
  };
  const addChoiceQuestion = (category: string, items: MenuItem[]) => {
    addItem(createChoiceItem(category, items));
  };

  addTextQuestion("Guest name", false, true);
  addTextQuestion("Guest email", false, true);

  if (showAddonConditionally && partySizeItems && addonEntry) {
    addItem({
      title: "4-Course Add-on",
      pageBreakItem: {},
    });
    addChoiceQuestion(addonEntry[0], addonEntry[1]);
    addItem({
      title: "Menu selections",
      pageBreakItem: {},
    });
    for (const [category, items] of groups) {
      if (category !== "Party Size" && category !== addonEntry[0]) {
        addChoiceQuestion(category, items);
      }
    }
  } else {
    for (const [category, items] of groups) {
      addChoiceQuestion(category, items);
    }
  }

  addTextQuestion(NOTES_QUESTION, true, false);
  const configured = await requestGoogle(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        requests,
        ...(showAddonConditionally ? { includeFormInResponse: true } : {}),
      }),
    },
    "Google Form configuration",
  );
  if (showAddonConditionally && partySizeItems) {
    const formItems = isRecord(configured.form) && Array.isArray(configured.form.items)
      ? configured.form.items.filter(isRecord)
      : [];
    const getSectionId = (title: string) => {
      const section = formItems.find((item) => item.title === title && isRecord(item.pageBreakItem));
      return isRecord(section) && typeof section.itemId === "string" ? section.itemId : null;
    };
    const addonSectionId = getSectionId("4-Course Add-on");
    const menuSectionId = getSectionId("Menu selections");
    if (!addonSectionId || !menuSectionId) {
      throw new GoogleFormsError("Google Forms API did not return the generated section IDs");
    }

    await requestGoogle(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          requests: [
            {
              createItem: {
                item: createChoiceItem("Party Size", partySizeItems, {
                  addon: addonSectionId,
                  menu: menuSectionId,
                }),
                location: { index: 2 },
              },
            },
          ],
        }),
      },
      "Google Form section routing",
    );
  }
  await requestGoogle(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(created.formId)}/permissions`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ type: "anyone", role: "reader" }),
    },
    "Google Form public sharing",
  );

  return {
    formId: created.formId,
    responderUrl: created.responderUri,
    editUrl: `https://docs.google.com/forms/d/${encodeURIComponent(created.formId)}/edit`,
  };
}

export type GoogleFormResponse = {
  id: string;
  submittedAt: string;
  answers: { question: string; values: string[] }[];
};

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
    if (typeof id === "string") questions.push({ id, title: typeof item.title === "string" ? item.title : "Question" });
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

/** Maps a response's checked options back to the form's menu items; unknown options are returned by text. */
export function responseSelections(
  response: GoogleFormResponse,
  items: MenuItem[],
): { selections: MenuItem[]; unmatched: string[]; notes?: string } {
  const selections: MenuItem[] = [];
  const unmatched: string[] = [];
  let notes: string | undefined;
  for (const answer of response.answers) {
    if (answer.question === NOTES_QUESTION) {
      notes = answer.values.join("\n").trim() || undefined;
      continue;
    }
    const category = choiceCategory(answer.question);
    if (category === null) continue;
    for (const value of answer.values) {
      const item =
        items.find((it) => (it.category?.trim() || "Menu") === category && googleOptionValue(it) === value) ??
        items.find((it) => googleOptionValue(it) === value);
      if (item) selections.push(item);
      else unmatched.push(value);
    }
  }
  return { selections, unmatched, notes };
}
