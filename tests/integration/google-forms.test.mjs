import assert from "node:assert/strict";
import test from "node:test";
import { createGoogleMenuForm } from "../../src/server/google/index.ts";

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

function itemsInSection(formItems, title) {
  const start = formItems.findIndex((item) => item.title === title && item.pageBreakItem);
  const nextSection = formItems.findIndex((item, index) => index > start && item.pageBreakItem);
  return formItems.slice(start + 1, nextSection < 0 ? formItems.length : nextSection);
}

function menuQuestionTitles(sectionItems) {
  return sectionItems.filter((item) => item.title.startsWith("Choose ")).map((item) => item.title);
}

test("routes each package through its ordered menu and skips other package paths", async (t) => {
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
      { id: "dessert", name: "Chocolate Cake", category: "Desserts (Choose 1)" },
      { id: "sides", name: "Roasted Potatoes", category: "Shared Sides (Choose 2)" },
      { id: "main", name: "Roast Chicken", category: "Mains (Choose 1)" },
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

  const sectionId = (name) =>
    mock.formItems.find((item) => item.title === `Menu selections: ${name}`).itemId;
  const twoCourseSectionId = sectionId("2-Course Family Style");
  const fourCourseSectionId = sectionId("4-Course Family Style");
  const notesSectionId = mock.formItems.find((item) => item.title === "Notes").itemId;
  const routedPartySize = routing.requests[0].createItem;
  const options = routedPartySize.item.questionItem.question.choiceQuestion.options;
  assert.equal(routedPartySize.location.index, 0);
  const firstSectionIndex = mock.formItems.findIndex((item) => item.pageBreakItem);
  assert.deepEqual(mock.formItems.slice(0, firstSectionIndex).map((item) => item.title), ["Choose Party Size items"]);
  assert.equal(routedPartySize.item.questionItem.question.choiceQuestion.type, "RADIO");
  assert.equal(options.find((option) => option.value.startsWith("4-Course")).goToSectionId, fourCourseSectionId);
  assert.equal(options.find((option) => option.value.startsWith("2-Course")).goToSectionId, twoCourseSectionId);

  const fourCourseItems = itemsInSection(mock.formItems, "Menu selections: 4-Course Family Style");
  const fourCourseQuestions = menuQuestionTitles(fourCourseItems);
  const dessertIndex = fourCourseQuestions.findIndex((title) => title.startsWith("Choose Desserts"));
  for (const category of ["Starters", "Mains", "Shared Sides"]) {
    assert.ok(fourCourseQuestions.findIndex((title) => title.startsWith(`Choose ${category}`)) < dessertIndex);
  }
  assert.equal(fourCourseItems.at(-1).title, "Continue to guest details");
  const twoCourseItems = itemsInSection(mock.formItems, "Menu selections: 2-Course Family Style");
  const twoCourseQuestions = menuQuestionTitles(twoCourseItems);
  assert.equal(twoCourseItems.at(-1).title, "Continue to guest details");
  assert.equal(twoCourseQuestions.some((title) => title.startsWith("Choose Desserts")), false);
  assert.equal(twoCourseQuestions.some((title) => title.startsWith("Choose 4-Course Family Style Add-on")), false);
  const continueQuestions = routing.requests
    .map((request) => request.createItem?.item)
    .filter((item) => item?.title === "Continue to guest details");
  assert.equal(continueQuestions.length, 2);
  assert.ok(
    continueQuestions.every(
      (item) => item.questionItem.question.choiceQuestion.options[0].goToSectionId === notesSectionId,
    ),
  );
  assert.equal(fourCourseQuestions.some((title) => title.startsWith("Choose Desserts")), true);
  assert.equal(fourCourseQuestions.some((title) => title.startsWith("Choose 4-Course Family Style Add-on")), true);
  assert.ok(
    mock.formItems.findIndex((item) => item.title === "Guest name") >
      mock.formItems.findIndex((item) => item.title === "Notes"),
  );
  assert.equal(result.editUrl, "https://docs.google.com/forms/d/test-form-id/edit");
});

test("shows package-specific courses in order and routes each menu to guest details", async (t) => {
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
      { id: "dessert", name: "Chocolate Cake", category: "Desserts (Choose 1)" },
      { id: "sides", name: "Roasted Potatoes", category: "Shared Sides (Choose 2)" },
      { id: "main", name: "Roast Chicken", category: "Mains (Choose 1)" },
      { id: "starter", name: "Hamachi Crudo", category: "Starters (Choose 3)" },
    ],
  });

  const [configuration, routing] = mock.batchRequests;
  assert.equal(mock.batchRequests.length, 2);
  assert.equal(configuration.includeFormInResponse, true);

  const sectionId = (name) =>
    mock.formItems.find((item) => item.title === `Menu selections: ${name}`).itemId;
  const twoCourseSectionId = sectionId("2-Course Family Style");
  const threeCourseSectionId = sectionId("3-Course Family Style");
  const fourCourseSectionId = sectionId("4-Course Family Style");
  const partySize = routing.requests[0].createItem.item;
  const options = partySize.questionItem.question.choiceQuestion.options;
  assert.equal(options.find((option) => option.value.startsWith("2-Course")).goToSectionId, twoCourseSectionId);
  assert.equal(options.find((option) => option.value.startsWith("3-Course")).goToSectionId, threeCourseSectionId);
  assert.equal(options.find((option) => option.value.startsWith("4-Course")).goToSectionId, fourCourseSectionId);

  const packageQuestions = new Map([
    ["2-Course Family Style", menuQuestionTitles(itemsInSection(mock.formItems, "Menu selections: 2-Course Family Style"))],
    ["3-Course Family Style", menuQuestionTitles(itemsInSection(mock.formItems, "Menu selections: 3-Course Family Style"))],
    ["4-Course Family Style", menuQuestionTitles(itemsInSection(mock.formItems, "Menu selections: 4-Course Family Style"))],
  ]);
  assert.equal(packageQuestions.get("2-Course Family Style").some((title) => title.startsWith("Choose Desserts")), false);
  assert.equal(packageQuestions.get("2-Course Family Style").some((title) => title.startsWith("Choose 4-Course Family Style Add-on")), false);
  assert.equal(packageQuestions.get("3-Course Family Style").some((title) => title.startsWith("Choose Desserts")), true);
  assert.equal(packageQuestions.get("3-Course Family Style").some((title) => title.startsWith("Choose 4-Course Family Style Add-on")), false);
  assert.equal(packageQuestions.get("4-Course Family Style").some((title) => title.startsWith("Choose Desserts")), true);
  assert.equal(packageQuestions.get("4-Course Family Style").some((title) => title.startsWith("Choose 4-Course Family Style Add-on")), true);
  for (const questions of packageQuestions.values()) {
    const dessertIndex = questions.findIndex((title) => title.startsWith("Choose Desserts"));
    if (dessertIndex < 0) continue;
    for (const category of ["Starters", "Mains", "Shared Sides"]) {
      assert.ok(questions.findIndex((title) => title.startsWith(`Choose ${category}`)) < dessertIndex);
    }
  }

  const notesSectionId = mock.formItems.find((item) => item.title === "Notes").itemId;
  const continueQuestions = routing.requests
    .map((request) => request.createItem?.item)
    .filter((item) => item?.title === "Continue to guest details");
  assert.equal(continueQuestions.length, 3);
  assert.ok(
    continueQuestions.every(
      (item) => item.questionItem.question.choiceQuestion.options[0].goToSectionId === notesSectionId,
    ),
  );
  const notesItems = itemsInSection(mock.formItems, "Notes");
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

test("uses a single menu section when all packages include the same categories", async (t) => {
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
  const commonSection = mock.formItems.find((item) => item.title === "Menu selections");
  const initialItems = configuration.requests
    .filter((request) => request.createItem)
    .map((request) => request.createItem.item);
  assert.equal(configuration.includeFormInResponse, true);
  assert.equal(initialItems[0].title, commonSection.title);

  const partySize = routing.requests[0].createItem.item;
  const options = partySize.questionItem.question.choiceQuestion.options;
  assert.ok(options.every((option) => !("goToSectionId" in option)));
  assert.equal(mock.formItems[0].title, "Choose Party Size items");
  assert.equal(mock.formItems.some((item) => item.title === "Continue to guest details"), false);
  assert.equal(
    menuQuestionTitles(itemsInSection(mock.formItems, commonSection.title)).some((title) =>
      title.startsWith("Choose Starters"),
    ),
    true,
  );
});
