import assert from "node:assert/strict";
import test from "node:test";

test("persists templates, forms, and submissions in an isolated SQLite database", async (t) => {
  const environment = ["DATABASE_PATH", "TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"];
  const previousEnv = Object.fromEntries(environment.map((key) => [key, process.env[key]]));
  const previousClient = globalThis.__menuDb;
  process.env.DATABASE_PATH = ":memory:";
  process.env.TURSO_DATABASE_URL = "";
  process.env.TURSO_AUTH_TOKEN = "";

  t.after(async () => {
    if (globalThis.__menuDb && globalThis.__menuDb !== previousClient) {
      const client = await globalThis.__menuDb;
      await client.close();
    }
    globalThis.__menuDb = previousClient;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const database = await import("../../src/server/db/index.ts");
  const items = [
    { id: "starter", name: "Hamachi Crudo", category: "Starters", description: "yuzu, citrus" },
  ];

  const template = await database.upsertTemplate("Dinner menu", items);
  assert.deepEqual(await database.getTemplate(template.id), template);

  const form = await database.createForm({
    eventId: "123",
    title: "Rehearsal dinner",
    items,
    source: "pdf",
    googleFormId: "google-form-123",
    googleFormUrl: "https://forms.google.test/respond",
  });
  assert.equal((await database.getFormByEventId("123"))?.googleFormId, "google-form-123");
  assert.equal((await database.getFormBySlug(form.slug))?.googleFormUrl, "https://forms.google.test/respond");
  assert.equal((await database.listForms())[0].id, form.id);
  await assert.rejects(
    database.createForm({
      eventId: "123",
      title: "Duplicate",
      items,
      source: "pdf",
      googleFormId: "duplicate-form",
      googleFormUrl: "https://forms.google.test/duplicate",
    }),
    database.DuplicateFormError,
  );

  const submissionId = await database.createSubmission({
    formId: form.id,
    eventId: form.eventId,
    selections: items,
    notes: "No nuts",
  });
  await database.updateSubmissionStatus(submissionId, "tripleseat", "failed", "Temporary failure");
  const [submission] = await database.listSubmissions(form.id);
  assert.equal(submission.id, submissionId);
  assert.equal(submission.notes, "No nuts");
  assert.deepEqual(submission.selections, items);
  assert.equal(submission.tripleseatStatus, "failed");
  assert.equal(submission.tripleseatDetail, "Temporary failure");
});
