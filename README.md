# Event Menu Selections

> A small web tool that turns an event menu into a public Google Form link, so guests can choose items and the events team can review responses in Google Forms.

**Partner:** a multi-location NYC restaurant group (private events team) · **Partner's role:** events manager
**Team:** Tosh Sun · **Course:** CMP 464/343 Product 2 · **Last updated:** 2026-11-27
**Live demo:** see [Demo](#9-demo)

---

## 1. About the Partner

A restaurant group with several locations that hosts private events (rehearsal dinners, corporate dinners, birthdays, cocktail receptions). Events are booked and managed in **Tripleseat**. For most events the host has to pick the menu (starters, entrees, desserts) from a set menu before the event, and the events team must get those choices onto the event's menu/BEO so the kitchen can prep. The group wants to handle more private events without adding coordinator hours.

---

## 2. Discovery Log

*Fill in from your conversation notes.*

### Conversation #1 · [date] · [in person / phone] · with events manager
- **Their goals:** book more private events without more admin time
- **How the work happens today:** menu PDF emailed to the host → host replies by email/phone with picks → coordinator retypes picks into the Tripleseat event menu
- **Pain points** (how often · what it costs): [from notes]
- **Tools they use now:** Tripleseat, email, PDF menus
- **What they've tried / wish existed:** [from notes]
- **Best quote:** "[from notes]"

### Conversation #2 · [date] · …

---

## 3. Workflow Map (today)

🔴 slow · 🔁 repetitive · ❌ error-prone · 🕳️ falls through the cracks

```mermaid
flowchart TD
  A["Event booked in Tripleseat"] --> B["Coordinator emails menu PDF to host 🔁"]
  B --> C["Host replies by email / phone / marked-up PDF 🕳️"]
  C --> D["Coordinator chases missing or unclear picks 🔴"]
  D --> E["Coordinator retypes picks into Tripleseat menu/BEO ❌🔁"]
  E --> F["Kitchen preps from BEO"]
```

---

## 4. Problem Statement

> **When** a private event is booked and the host needs to choose from a set menu,
> **the events team struggles to** collect the host's choices in one clear format and get them onto the event in Tripleseat,
> **which costs them** coordinator time on back-and-forth emails and retyping for every event, plus the risk of a wrong item reaching the kitchen.
> **This happens because** menus go out as PDFs and answers come back as free-form replies that a person has to read and re-enter.
> **Right now they** email the PDF and copy the reply into Tripleseat by hand, **but** replies are inconsistent, get lost in inboxes, and retyping causes mistakes.

**They'll know this is solved when:** a host's menu picks show up on the Tripleseat event and in the team inbox without anyone retyping them.

---

## 5. Existing vs Desired Solutions

| Area | Today (existing) | Desired | Gap |
|---|---|---|---|
| Sending the menu | PDF attached to an email | A link with the event's menu as checkboxes | No structured form |
| Collecting choices | Free-form email/phone replies | One submission with exact item names | Answers are inconsistent |
| Updating Tripleseat | Coordinator retypes the picks | Picks written to the event automatically | Manual re-entry |
| Team awareness | Searching inboxes | One clean summary email per submission | Easy to miss replies |

**Solution type:** a mix: a small custom web app plus automation against tools they already use (Tripleseat API + email). It keeps Tripleseat as the system of record and only removes the copy/paste step.

---

## 6. Features & Benefits

| Feature (what it does) | Benefit for the partner | MVP or Later? |
|---|---|---|
| Home page shortcuts to separate form creation and review screens | Direct entry to the team's main workflows | MVP |
| Create page: build a form for an event from a menu PDF or Excel workbook (parsed, then reviewed/edited), or a saved template | Reuses the menus they already have; no retyping item lists | MVP |
| Guest link: a public Google Form with menu checkboxes, one form per event; guests choose a package first and then see its included courses | Hosts can respond without visiting the deployed app | MVP |
| Review responses in Google Forms | The events team can see each guest's selections in the form owner's Google account | MVP |
| Automatically write picks to Tripleseat, email the team, and log in SQLite | Removes manual follow-up | Later |
| Auto-create the form when an event is booked (Tripleseat webhook) | Zero manual steps | Later |
| Quantities / per-guest counts, choice limits per course | Fits plated dinners with counts | Later |

**MVP (2–3 features):**
- Team form builder (PDF/Excel upload with review screen, or saved template); no app-level login, so keep the staff deployment protected
- Public Google Form with checkboxes, generated for each event
- Responses reviewed in the app (event View page); staff click **Send to Tripleseat** per response. No automatic email for these forms
- Each Party Size package only shows the courses it includes, read from its description ("Select 3 Desserts", "Includes everything from the 3-Course menu") and add-on categories named after it. E.g. 2-Course skips Desserts and 3-Course skips the 4-Course add-on. If packages don't nest this way, every course is shown
- When a package menu is present, the first page contains only the package choice; guests click **Next** to see the applicable menu options, then provide their name, email, and notes

**Later:**
- Automatically process Google Form responses, auto-trigger on booking, quantities/limits

**Not doing:**
- Payments, parsing email replies

---

## 7. Tech Stack & Architecture

### Surface
- **Surface:** Web (Next.js) for staff; Google Forms for public guest responses
- **Why:** the team works at a desk in Tripleseat; guests open a link on their phone. No install for anyone.

### Stack
| Piece | Choice | Why |
|---|---|---|
| Front end / interface | Next.js 15 (App Router) + React + Tailwind | Team form builder and API routes |
| Back end / form generation | Next.js API route + Google Forms API (OAuth) | Creates a public responder link per event |
| Data | SQLite via `@libsql/client`: Turso in production, local file `data/app.db` in development | Stores form metadata; guest responses are reviewed in Google Forms |
| PDF extraction | `pdf-parse` v2 + heuristic parser (`src/lib/menu-parse.ts`) | Turns their existing menu PDFs into editable items |
| Excel extraction | SheetJS (`xlsx`) | Imports `.xlsx` and `.xls` menu workbooks by Category and Menu Item columns |
| Outside services / APIs | Google Forms API (OAuth); legacy Tripleseat and email integrations | Google Forms owns the public form and its responses |
| Hosting / where it runs | Vercel + Turso (or Render with a disk via `render.yaml`) | Free tiers; no server to manage |
| Access control | Shared team PIN (`TEAM_PIN`) → signed httpOnly cookie checked by `src/middleware.ts` for `/team`, `/api/team` and Connect Tripleseat; 5 wrong PINs per client (20 overall) lock login for 15 minutes; guests use Google Forms links | Private but simple, no accounts; guests never need the app |

### Architecture

```mermaid
flowchart LR
  subgraph Team["Events team"]
    T1["/team: upload PDF/Excel or pick template"] --> T2["Review / edit items"] --> T3["Create Google Form"]
  end
  T1 -- "POST /api/team/parse-pdf" --> P["pdf-parse + menu parser"]
  T1 -- "POST /api/team/parse-excel" --> X["SheetJS workbook parser"]
  T3 -- "POST /api/team/forms · OAuth" --> API["Google Forms API"]
  API --> GF["Public Google Form · unique responder URL"]
  GF --> R["Team reviews responses in Google Forms"]
  T3 --> D[("Turso / SQLite: templates and form metadata")]
```

#### Connect Tripleseat

Tripleseat uses the OAuth 2.0 authorization code flow: a staff member clicks **Connect Tripleseat** on the team page, logs in at `login.tripleseat.com`, and is sent back to `/api/tripleseat/callback`. The app exchanges the code at `api.tripleseat.com/oauth2/token` and stores the refresh token in the database (access tokens last 2 hours and are refreshed automatically).

- Set `TRIPLESEAT_CLIENT_ID` and `TRIPLESEAT_CLIENT_SECRET` (and `TRIPLESEAT_SCOPES` if your app requires explicit scopes).
- Register `<app URL>/api/tripleseat/callback` as a redirect URI in the Tripleseat OAuth app, e.g. `http://localhost:3000/api/tripleseat/callback` and your Vercel URL. Set `APP_BASE_URL` if the app runs behind a proxy that hides its public address.

#### Send to Tripleseat (Google Form responses)

On the event View page each Google Form response has a **Send to Tripleseat** button. `POST /api/team/events/:eventId/responses/:responseId/tripleseat` re-reads the response from Google, maps each checked option back to the form's menu items, and calls `applySelectionsToEvent` (below). The result is stored in `tripleseat_sends`; a response that was written (`updated`) can't be sent again, while dry runs and failures can be retried. In event-field mode each send replaces the previous selections block on the event.

#### Tripleseat client (also used by the legacy in-app form)

Forms created before the Google Forms integration still use the in-app guest form, which sends to Tripleseat on submit.

- Token: `TRIPLESEAT_ACCESS_TOKEN`, or refresh-token grant (rotated token stored in the database), or `client_credentials`.
- `applySelectionsToEvent` (`src/lib/tripleseat.ts`) reads the event, replaces a delimited `--- Guest menu selections ---` block in the configured event field (`TRIPLESEAT_MENU_FIELD`, default `description`; events have no `menu_notes` field), `PUT`s it back, then re-reads the event to confirm the change.
- Menu Selections mode (`TRIPLESEAT_WRITE_MODE=menu_selections`): staff enter each item's Tripleseat item ID (from Settings → Menus) in the review editor; on submit, each selected item is `POST`ed to the event's Menu Selections (`TRIPLESEAT_MENU_SELECTIONS_PATH`). The endpoint and body shape are unconfirmed until checked against the account's API docs; submissions with unmapped items are rejected with a clear status rather than partially written.
- Safety: when `TRIPLESEAT_TEST_EVENT_ID` is set, writes to any other event are refused. `TRIPLESEAT_DRY_RUN=1` still reads the event (so a wrong event ID or missing field fails) but logs the payload instead of writing it.
- Tripleseat's full endpoint reference is only inside the account (Settings → API → Documentation). New OAuth apps are read-only until Tripleseat approves write scopes ("Request Expanded Access").

### Run it locally

```bash
npm install
# Create .env.local with the Google OAuth values and any optional integration settings.
npm run db:seed              # optional: two sample menu templates
npm run dev                  # http://localhost:3000
```

`samples/sample-menu.pdf` is a test menu for the PDF upload path.

### Deploy on Vercel + Turso

1. Create a free Turso database and token (Turso CLI; on Windows use WSL, or create them in the Turso web dashboard):
   ```bash
   turso db create menu-selections
   turso db show menu-selections --url      # TURSO_DATABASE_URL (libsql://…)
   turso db tokens create menu-selections   # TURSO_AUTH_TOKEN
   ```
2. In Vercel, **Add New → Project**, import this repo, choose the `devin` branch for Production (or merge first). `vercel.json` sets the framework to Next.js (Vercel can't detect it when the production branch has no app code). `package.json` pins deployments to Node.js 24.x, which is verified with the PDF parser.
3. In Google Cloud Console, enable the Google Forms API and Google Drive API, configure the OAuth consent screen, and create a Web application OAuth client. For OAuth Playground, add `https://developers.google.com/oauthplayground` as an allowed redirect URI. In OAuth Playground settings, select **Use your own OAuth credentials**, then authorize the `https://www.googleapis.com/auth/drive.file` scope and exchange the code for a refresh token.
4. Under **Settings → Environment Variables** set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REFRESH_TOKEN` for Production (and Preview if you test there), using the Google account that should own generated forms. Also set `TEAM_PIN` (the staff PIN), `SESSION_SECRET` (a random string, e.g. `openssl rand -hex 32`), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and optionally `APP_BASE_URL` (your Vercel domain). The account that authorizes the OAuth client owns the forms.
5. Tables are created on the first request. To add the sample templates, run once from your machine with the Turso values set: `TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… npm run db:seed`.

Menu PDF and Excel uploads are capped at 4 MB because Vercel functions reject request bodies over 4.5 MB. Excel workbooks need Category and Menu Item columns. Package rows become Party Size options with their prices and selection rules in the description; detailed menu rows become category questions, with additional prices included in item descriptions.

Generated forms are published and shared with anyone as responders; Google Workspace policies may block public sharing, in which case form creation reports an error. Forms ask guests for required name and email text fields; email is not verified by Google, and guests do not need to sign in. Test the responder link in a private browser window. OAuth consent apps left in Testing mode can have refresh tokens expire after seven days.

### Deploy on Render

`render.yaml` is a Render Blueprint: in Render, **New → Blueprint**, pick this repo and the `devin` branch. It creates one Node web service (Starter plan, since SQLite needs the 1 GB persistent disk at `/var/data`). Render prompts for the Tripleseat/email secrets. Tripleseat starts in dry-run (`TRIPLESEAT_DRY_RUN=1`). Guest links use Render's URL unless `APP_BASE_URL` is set. To load the sample templates, run `npm run db:seed` once from the service's Shell tab.

### Project layout
| Path | What |
|---|---|
| `src/app/team/login` | Team PIN login |
| `src/app/team/create` | Form builder |
| `src/app/team/forms` | Form review and response counts |
| `src/app/f/[slug]` | Legacy in-app guest forms |
| `src/app/api/team/*` | Team APIs: parse PDF, templates, Google Forms creation |
| `src/app/api/forms/[slug]/submit` | Legacy guest submission → Tripleseat + email + log |
| `src/lib` | SQLite, Google Forms API, Tripleseat client, email, PDF parser |

---

## 8. Solution Brief (for your partner)

**The problem we heard:** getting a host's menu picks means emailing a PDF, chasing a reply, and retyping it into Tripleseat for every event.

**What we're building:** the events team uploads a menu PDF or Excel workbook, or selects a template, then generates a public Google Form link for the host. The team reviews responses in the Google Forms account that created the form.

**How it will help:** guests can respond without accessing the Vercel app, and the event team can review each response in Google Forms.

**What you'll need to do:** configure Google Forms OAuth once; for each event, enter the event number, upload a menu PDF or Excel workbook (or pick a saved menu), review the parsed items, and send the generated Google Form link.

**What it won't do (yet):** send responses to Tripleseat without a staff click, send response-summary emails, start when an event is booked, take payments, or read email replies.

---

## 9. Demo

*Current flow: create a Google Form → guest submits → team reviews responses in the app (or in Google Forms).*

1. Team creates a Google Form from a menu PDF, Excel workbook, or saved template
2. Guest opens the public Google Forms link and submits selections
3. Team sees the response count in **Menu Forms** and reviews each response on the event's View page

Screenshots:
- `docs/demo/current/`: the Google Forms flow (form builder, review, Google Form link, response counts, responses view). Google API calls were stubbed with sample responses.
- `docs/demo/previous/`: the earlier in-app guest form flow (PIN login, in-app guest form and confirmation).

| Step | Screenshot |
|---|---|
| Create a form from a PDF | ![](docs/demo/current/01-create-form-pdf.png) |
| Or from a saved template | ![](docs/demo/current/02-create-form-template.png) |
| Review items | ![](docs/demo/current/03-review-items.png) |
| Google Form link | ![](docs/demo/current/04-google-form-link.png) |
| Response counts in Menu Forms | ![](docs/demo/current/05-menu-forms-response-count.png) |
| Responses view | ![](docs/demo/current/06-guest-responses.png) |

---

## 10. Partner Feedback

**Date and format:** [in person / video call]

- "[Quote 1]"
- "[Quote 2]"

**What worked:**
**What didn't / was confusing:**
**What they'd want next:**

---

## 11. Team *(pairs only)*

Solo project.

---

## 12. What We Learned

- Tripleseat moved to OAuth 2.0 and new apps are read-only by default; write access must be requested, which affects timelines for any integration.
- Menu PDFs are not structured data: extraction gets most items, but a human review step before publishing is essential.
- [Add your own reflections: what the AI got wrong, what you'd do differently.]
