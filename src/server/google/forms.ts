import type { MenuItem } from "../../types/menu.ts";
import { packageSections } from "../../features/packages/lib/package-sections.ts";
import { CONTINUE_QUESTION, NOTES_QUESTION, googleOptionValue } from "../../features/integrations/google/lib/form-values.ts";
import { GoogleFormsError, getAccessToken, isRecord, requestGoogle } from "./client.ts";

type GoogleForm = {
  formId?: unknown;
  responderUri?: unknown;
};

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

  const plan = packageSections(groups);
  const packages = groups.get("Party Size") ?? [];
  const routed = plan !== null && plan.pages.length > 1;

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
  const createChoiceItem = (category: string, items: MenuItem[], goToSectionId?: (item: MenuItem) => string) => {
    const singleChoice = category === "Party Size" || /\(Choose\s+1\)/i.test(category);
    const options = items.map((item) => ({
      value: googleOptionValue(item),
      ...(goToSectionId ? { goToSectionId: goToSectionId(item) } : {}),
    }));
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
  const addChoiceQuestion = (category: string) => {
    addItem(createChoiceItem(category, groups.get(category) ?? []));
  };

  if (plan) {
    for (const page of plan.pages) {
      addItem({ title: page.title, pageBreakItem: {} });
      page.categories.forEach(addChoiceQuestion);
    }
    addItem({ title: "Notes", pageBreakItem: {} });
    addTextQuestion("Guest name", false, true);
    addTextQuestion("Guest email", false, true);
    addTextQuestion(NOTES_QUESTION, true, false);
  } else {
    addTextQuestion("Guest name", false, true);
    addTextQuestion("Guest email", false, true);
    [...groups.keys()].forEach(addChoiceQuestion);
    addTextQuestion(NOTES_QUESTION, true, false);
  }

  const configured = await requestGoogle(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ requests, ...(plan ? { includeFormInResponse: true } : {}) }),
    },
    "Google Form configuration",
  );
  if (plan) {
    const formItems = isRecord(configured.form) && Array.isArray(configured.form.items)
      ? configured.form.items.filter(isRecord)
      : [];
    const sections = formItems
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => isRecord(item.pageBreakItem) && typeof item.itemId === "string")
      .map(({ item, index }) => ({ id: item.itemId as string, index }));
    if (sections.length !== plan.pages.length + 1) {
      throw new GoogleFormsError("Google Forms API did not return the generated section IDs");
    }
    const notes = sections[sections.length - 1];
    const pageOf = (item: MenuItem) => plan.pages.findIndex((page) => page.packages.includes(item));

    // Party Size goes first (index 0), shifting every existing item by one. Each package page then ends with a
    // required question that jumps to Notes, inserted from the last page back so earlier indexes stay valid.
    const routingRequests: Record<string, unknown>[] = [
      {
        createItem: {
          item: createChoiceItem("Party Size", packages, routed ? (item) => sections[pageOf(item)].id : undefined),
          location: { index: 0 },
        },
      },
    ];
    if (routed) {
      for (let page = plan.pages.length - 1; page >= 0; page--) {
        routingRequests.push({
          createItem: {
            item: {
              title: CONTINUE_QUESTION,
              questionItem: {
                question: {
                  required: true,
                  choiceQuestion: { type: "RADIO", options: [{ value: "Continue", goToSectionId: notes.id }] },
                },
              },
            },
            location: { index: sections[page + 1].index + 1 },
          },
        });
      }
    }

    await requestGoogle(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ requests: routingRequests }),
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
