import assert from "node:assert/strict";
import test from "node:test";
import { createGoogleMenuForm } from "../src/lib/google-forms.ts";

const credentials = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];

function installGoogleApiMock(t) {
  const previousFetch = globalThis.fetch;
  const previousEnv = Object.fromEntries(credentials.map((key) => [key, process.env[key]]));
  const formItems = [];
  const batchRequests = [];
  let nextItemId = 100;

  for (const key of credentials) process.env[key] = `test-${key.toLowerCase()}`;

  const json = (body) => new Response(JSON.stringify(body), { status: 200 });
  globalThis.fetch = async (url, init = {}) => {
    if (url === "https://oauth2.googleapis.com/token") return json({ access_token: "test-access-token" });
    if (url === "https://forms.googleapis.com/v1/forms?unpublished=false") {
      return json({ formId: "test-form-id", responderUri: "https://forms.google.test/respond" });
    }
    if (url.includes(":batchUpdate")) {
      const request = JSON.parse(init.body);
      batchRequests.push(request);
      for (const itemRequest of request.requests) {
        if (!itemRequest.createItem) continue;
        const item = { ...itemRequest.createItem.item, itemId: String(nextItemId++) };
        formItems.splice(itemRequest.createItem.location.index, 0, item);
      }
      return json(request.includeFormInResponse ? { form: { items: formItems } } : {});
    }
    if (url.includes("/permissions")) return json({});
    throw new Error(`Unexpected Google API request: ${url}`);
  };

  t.after(() => {
    globalThis.fetch = previousFetch;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  return { batchRequests, formItems };
}

test("creates separate sections and routes only the 4-Course package through its add-on", async (t) => {
  const mock = installGoogleApiMock(t);
  const result = await createGoogleMenuForm({
    eventId: "123",
    title: "Test dinner",
    items: [
      { id: "two-course", name: "2-Course Family Style", category: "Party Size" },
      { id: "four-course", name: "4-Course Family Style", category: "Party Size" },
      {
        id: "add-on",
        name: "Raw Bar Selection",
        category: "4-Course Family Style Add-on (Choose 1)",
      },
      { id: "starter", name: "Hamachi Crudo", category: "Starters (Choose 3)" },
    ],
  });

  assert.equal(result.formId, "test-form-id");
  assert.equal(result.responderUrl, "https://forms.google.test/respond");
  assert.equal(mock.batchRequests.length, 2);

  const [configuration, routing] = mock.batchRequests;
  assert.equal(configuration.includeFormInResponse, true);
  const initialItems = configuration.requests
    .filter((request) => request.createItem)
    .map((request) => request.createItem.item);
  assert.equal(initialItems.some((item) => item.title === "Choose Party Size items"), false);
  assert.equal(
    initialItems.some((item) => item.title === "4-Course Family Style Add-on" && item.pageBreakItem),
    true,
  );

  const menuSectionId = mock.formItems.find((item) => item.title === "Menu selections").itemId;
  const addonSectionId = mock.formItems.find((item) => item.title === "4-Course Family Style Add-on").itemId;
  const routedPartySize = routing.requests[0].createItem;
  const options = routedPartySize.item.questionItem.question.choiceQuestion.options;
  assert.equal(routedPartySize.location.index, 0);
  const firstSectionIndex = mock.formItems.findIndex((item) => item.pageBreakItem);
  assert.deepEqual(mock.formItems.slice(0, firstSectionIndex).map((item) => item.title), ["Choose Party Size items"]);
  assert.equal(routedPartySize.item.questionItem.question.choiceQuestion.type, "RADIO");
  assert.equal(options.find((option) => option.value.startsWith("4-Course")).goToSectionId, addonSectionId);
  assert.equal(options.find((option) => option.value.startsWith("2-Course")).goToSectionId, menuSectionId);
  assert.ok(
    mock.formItems.findIndex((item) => item.title === "Guest name") >
      mock.formItems.findIndex((item) => item.title === "Notes"),
  );
  assert.equal(result.editUrl, "https://docs.google.com/forms/d/test-form-id/edit");
});

test("shows dessert choices only in the 3- and 4-course menu path", async (t) => {
  const mock = installGoogleApiMock(t);
  await createGoogleMenuForm({
    eventId: "789",
    title: "Course-specific dinner",
    items: [
      { id: "two-course", name: "2-Course Family Style", category: "Party Size" },
      { id: "three-course", name: "3-Course Family Style", category: "Party Size" },
      { id: "four-course", name: "4-Course Family Style", category: "Party Size" },
      {
        id: "add-on",
        name: "Raw Bar Selection",
        category: "4-Course Family Style Add-on (Choose 1)",
      },
      { id: "starter", name: "Hamachi Crudo", category: "Starters (Choose 3)" },
      { id: "dessert", name: "Chocolate Cake", category: "Desserts (Choose 1)" },
    ],
  });

  const [configuration, routing] = mock.batchRequests;
  assert.equal(mock.batchRequests.length, 2);
  assert.equal(configuration.includeFormInResponse, true);

  const sectionId = (title) => mock.formItems.find((item) => item.title === title).itemId;
  const addonSectionId = sectionId("4-Course Family Style Add-on");
  const dessertMenuSectionId = sectionId("Desserts");
  const commonMenuSectionId = sectionId("Menu selections");
  const partySize = routing.requests[0].createItem.item;
  const options = partySize.questionItem.question.choiceQuestion.options;
  assert.equal(options.find((option) => option.value.startsWith("2-Course")).goToSectionId, commonMenuSectionId);
  assert.equal(options.find((option) => option.value.startsWith("3-Course")).goToSectionId, dessertMenuSectionId);
  assert.equal(options.find((option) => option.value.startsWith("4-Course")).goToSectionId, addonSectionId);

  const addonIndex = mock.formItems.findIndex((item) => item.title === "4-Course Family Style Add-on");
  const dessertMenuIndex = mock.formItems.findIndex((item) => item.title === "Desserts");
  const commonMenuIndex = mock.formItems.findIndex((item) => item.title === "Menu selections");
  const notesIndex = mock.formItems.findIndex((item) => item.title === "Notes");
  const addonItems = mock.formItems.slice(addonIndex + 1, dessertMenuIndex);
  const dessertMenuItems = mock.formItems.slice(dessertMenuIndex + 1, commonMenuIndex);
  const commonMenuItems = mock.formItems.slice(commonMenuIndex + 1, notesIndex);
  const notesItems = mock.formItems.slice(notesIndex + 1);
  assert.equal(addonItems.some((item) => item.title === "Choose 4-Course Family Style Add-on (Choose 1) items"), true);
  assert.equal(dessertMenuItems.some((item) => item.title === "Choose Desserts (Choose 1) items"), true);
  assert.equal(commonMenuItems.some((item) => item.title === "Choose Starters (Choose 3) items"), true);
  assert.equal(addonItems.some((item) => item.title === "Choose Desserts (Choose 1) items"), false);
  assert.equal(notesItems.some((item) => item.title === "Choose Desserts (Choose 1) items"), false);
  assert.equal(notesItems.some((item) => item.title === "Guest name"), true);
  assert.equal(notesItems.some((item) => item.title === "Notes for the event team (optional)"), true);
});

test("does not add conditional sections when no matching add-on category exists", async (t) => {
  const mock = installGoogleApiMock(t);
  await createGoogleMenuForm({
    eventId: "456",
    title: "Simple dinner",
    items: [
      { id: "package", name: "2-Course Family Style", category: "Party Size" },
      { id: "starter", name: "Hamachi Crudo", category: "Starters (Choose 3)" },
    ],
  });

  assert.equal(mock.batchRequests.length, 2);
  const [configuration, routing] = mock.batchRequests;
  const items = configuration.requests
    .filter((request) => request.createItem)
    .map((request) => request.createItem.item);
  assert.equal(items[0].title, "Menu selections");
  const partySize = routing.requests[0].createItem.item;
  const options = partySize.questionItem.question.choiceQuestion.options;
  assert.equal(options.every((option) => !("goToSectionId" in option)), true);
  assert.equal(routing.requests[0].createItem.location.index, 0);
  assert.equal(items.filter((item) => item.pageBreakItem).length, 2);
});

test("shows common menu options after package selection when all packages include the same categories", async (t) => {
  const mock = installGoogleApiMock(t);
  await createGoogleMenuForm({
    eventId: "999",
    title: "Shared menu dinner",
    items: [
      { id: "two-course", name: "2-Course Family Style", category: "Party Size" },
      { id: "four-course", name: "4-Course Family Style", category: "Party Size" },
      { id: "starter", name: "Hamachi Crudo", category: "Starters (Choose 3)" },
    ],
  });

  const [configuration, routing] = mock.batchRequests;
  const sectionId = mock.formItems.find((item) => item.title === "Menu selections").itemId;
  const initialItems = configuration.requests
    .filter((request) => request.createItem)
    .map((request) => request.createItem.item);
  assert.equal(configuration.includeFormInResponse, true);
  assert.equal(initialItems[0].title, "Menu selections");

  const partySize = routing.requests[0].createItem.item;
  const options = partySize.questionItem.question.choiceQuestion.options;
  assert.ok(options.every((option) => option.goToSectionId === sectionId));
  assert.equal(mock.formItems[0].title, "Choose Party Size items");
  assert.equal(mock.formItems[1].itemId, sectionId);
});
