import type { MenuItem } from "../../types/menu.ts";
import {
  BLOCK_START,
  buildMenuSelectionsPayload,
  formatMenuBlock,
  mergeMenuBlock,
} from "../../features/integrations/tripleseat/lib/menu-block.ts";
import { TripleseatError, request } from "./client.ts";

export type TripleseatEvent = Record<string, unknown> & { id: number; name?: string };

export async function getEvent(eventId: string): Promise<TripleseatEvent> {
  const json = await request<{ event?: TripleseatEvent } & TripleseatEvent>("GET", `/v1/events/${eventId}.json`);
  return json.event ?? json;
}

export type ApplyResult = { status: "updated" | "dry_run"; detail: string };

const DEFAULT_MENU_SELECTIONS_PATH = "/v1/events/{eventId}/menu_selections.json";

async function applyToMenuSelections(
  eventId: string,
  items: MenuItem[],
  notes?: string,
): Promise<ApplyResult> {
  const path = (process.env.TRIPLESEAT_MENU_SELECTIONS_PATH || DEFAULT_MENU_SELECTIONS_PATH).replace(
    "{eventId}",
    eventId,
  );
  const { unmapped, body } = buildMenuSelectionsPayload(items, notes);
  if (unmapped.length) {
    throw new TripleseatError(`No Tripleseat item ID set for: ${unmapped.join(", ")}`);
  }
  if (process.env.TRIPLESEAT_DRY_RUN === "1") {
    return { status: "dry_run", detail: `POST ${path}\n${JSON.stringify(body, null, 2)}` };
  }
  await request("POST", path, body);
  return {
    status: "updated",
    detail: `Added ${body.menu_selections.length} items to Menu Selections on event ${eventId}`,
  };
}

/**
 * Writes the guest's selections to the event in Tripleseat.
 * TRIPLESEAT_WRITE_MODE=menu_selections adds each item (by Tripleseat item ID) to the event's Menu Selections;
 * otherwise a text block is kept in TRIPLESEAT_MENU_FIELD on the event (PUT /v1/events/:id.json).
 */
export async function applySelectionsToEvent(
  eventId: string,
  items: MenuItem[],
  notes?: string,
): Promise<ApplyResult> {
  const testEventId = process.env.TRIPLESEAT_TEST_EVENT_ID;
  if (testEventId && testEventId !== eventId) {
    throw new TripleseatError(`Refusing to write to event ${eventId}: only test event ${testEventId} is allowed`);
  }
  if (process.env.TRIPLESEAT_WRITE_MODE === "menu_selections") {
    return applyToMenuSelections(eventId, items, notes);
  }

  const field = process.env.TRIPLESEAT_MENU_FIELD || "description";
  const block = formatMenuBlock(items, notes);

  const event = await getEvent(eventId);
  if (!(field in event)) {
    throw new TripleseatError(`Event ${eventId} has no "${field}" field; set TRIPLESEAT_MENU_FIELD`);
  }
  if (process.env.TRIPLESEAT_DRY_RUN === "1") {
    return { status: "dry_run", detail: `PUT /v1/events/${eventId}.json { event: { ${field}: ... } }\n${block}` };
  }

  const current = typeof event[field] === "string" ? (event[field] as string) : "";
  const value = mergeMenuBlock(current, block);
  await request("PUT", `/v1/events/${eventId}.json`, { event: { [field]: value } });

  const after = await getEvent(eventId);
  const saved = typeof after[field] === "string" && (after[field] as string).includes(BLOCK_START);
  if (!saved) {
    throw new TripleseatError(`Tripleseat accepted the update but field "${field}" did not change`);
  }
  return { status: "updated", detail: `Event ${eventId} field "${field}" updated with ${items.length} items` };
}
