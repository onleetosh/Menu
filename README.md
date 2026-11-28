# Event Menu Selections

> A small web tool that collects a guest's event menu choices through a link and writes them straight onto the event in Tripleseat, so the events team stops retyping menus.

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
| Team page: build a form for an event from a menu PDF (auto-extracted, then reviewed/edited) or a saved template | Reuses the menus they already have; no retyping item lists | MVP |
| Guest link: menu items as checkboxes, one form per event | Hosts give clear, exact answers in one place | MVP |
| On submit: write picks to the Tripleseat event, email the team a summary, log in SQLite | No re-entry, nothing lost, an audit trail | MVP |
| Auto-create the form when an event is booked (Tripleseat webhook) | Zero manual steps | Later |
| Quantities / per-guest counts, choice limits per course | Fits plated dinners with counts | Later |

**MVP (2–3 features):**
- Team form builder (PDF upload with review screen, or saved template), PIN-protected
- Public guest form with checkboxes
- Submission pipeline: Tripleseat update + team email + SQLite log

**Later:**
- Auto-trigger on booking, quantities/limits, multiple forms per event

**Not doing:**
- Payments, user accounts, parsing email replies

---

## 7. Tech Stack & Architecture

### Surface
- **Surface:** Web (Next.js), with a server-side automation on submit
- **Why:** the team works at a desk in Tripleseat; guests open a link on their phone. No install for anyone.

### Stack
| Piece | Choice | Why |
|---|---|---|
| Front end / interface | Next.js 15 (App Router) + React + Tailwind | One codebase for team page, guest page and API routes |
| Back end / automation logic | Next.js API routes (Node runtime) | Submission handler runs Tripleseat update + email in one request |
| Data | SQLite via `@libsql/client`: Turso in production, local file `data/app.db` in development | Same schema and queries everywhere; Turso persists data on serverless hosts |
| PDF extraction | `pdf-parse` v2 + heuristic parser (`src/lib/menu-parse.ts`) | Turns their existing menu PDFs into editable items |
| Outside services / APIs | Tripleseat REST API v1 (OAuth 2.0), Resend (SendGrid fallback) | Write picks to the event; send the team summary |
| Hosting / where it runs | Vercel + Turso (or Render with a disk via `render.yaml`) | Free tiers; no server to manage |
| Access control | Shared team PIN → signed httpOnly cookie (middleware) | "Private but simple", no accounts |

### Architecture

```mermaid
flowchart LR
  subgraph Team["Events team (PIN)"]
    T1["/team: upload PDF or pick template"] --> T2["Review / edit items"] --> T3["Create Menu Form → /f/:slug"]
  end
  T1 -- "POST /api/team/parse-pdf" --> P["pdf-parse + menu parser"]
  T3 -- "POST /api/team/forms" --> D[("Turso / SQLite: templates, forms, submissions")]
  G["Guest opens /f/:slug"] --> GF["Checkbox form"]
  GF -- "POST /api/forms/:slug/submit" --> S["Submission handler"]
  S --> D
  S -- "OAuth 2.0 · GET + PUT /v1/events/:id.json" --> TS["Tripleseat event menu"]
  S -- "Resend / SendGrid" --> E["Team inbox: summary email"]
```

#### How the Tripleseat write works
- Token: `TRIPLESEAT_ACCESS_TOKEN`, or refresh-token grant (rotated token stored in the database), or `client_credentials`.
- `applySelectionsToEvent` (`src/lib/tripleseat.ts`) reads the event, replaces a delimited `--- Guest menu selections ---` block in the configured event field (`TRIPLESEAT_MENU_FIELD`), `PUT`s it back, then re-reads the event to confirm the change.
- Menu Selections mode (`TRIPLESEAT_WRITE_MODE=menu_selections`): staff enter each item's Tripleseat item ID (from Settings → Menus) in the review editor; on submit, each selected item is `POST`ed to the event's Menu Selections (`TRIPLESEAT_MENU_SELECTIONS_PATH`). The endpoint and body shape are unconfirmed until checked against the account's API docs; submissions with unmapped items are rejected with a clear status rather than partially written.
- Safety: when `TRIPLESEAT_TEST_EVENT_ID` is set, writes to any other event are refused. `TRIPLESEAT_DRY_RUN=1` logs the payload instead of calling Tripleseat.
- Tripleseat's full endpoint reference is only inside the account (Settings → API → Documentation). New OAuth apps are read-only until Tripleseat approves write scopes ("Request Expanded Access").

### Run it locally

```bash
npm install
cp .env.example .env.local   # fill in TEAM_PIN, Tripleseat and email values
npm run db:seed              # optional: two sample menu templates
npm run dev                  # http://localhost:3000/team
```

`samples/sample-menu.pdf` is a test menu for the PDF upload path.

### Deploy on Vercel + Turso

1. Create a free Turso database and token (Turso CLI; on Windows use WSL, or create them in the Turso web dashboard):
   ```bash
   turso db create menu-selections
   turso db show menu-selections --url      # TURSO_DATABASE_URL (libsql://…)
   turso db tokens create menu-selections   # TURSO_AUTH_TOKEN
   ```
2. In Vercel, **Add New → Project**, import this repo, choose the `devin` branch for Production (or merge first). `vercel.json` sets the framework to Next.js (Vercel can't detect it when the production branch has no app code).
3. Under **Settings → Environment Variables** set `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `TEAM_PIN`, `SESSION_SECRET` (`openssl rand -hex 32`), `TRIPLESEAT_DRY_RUN=1`, and optionally `APP_BASE_URL` (your Vercel domain), the Tripleseat values and the email values (`RESEND_API_KEY` or `SENDGRID_API_KEY`, `EMAIL_FROM` on a verified domain, `TEAM_EMAIL`). Then deploy.
4. Tables are created on the first request. To add the sample templates, run once from your machine with the Turso values set: `TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… npm run db:seed`.

Menu PDF uploads are capped at 4 MB because Vercel functions reject request bodies over 4.5 MB. PIN-lockout counters are stored in the database too, so they hold across Vercel's serverless instances.

### Deploy on Render

`render.yaml` is a Render Blueprint: in Render, **New → Blueprint**, pick this repo and the `devin` branch. It creates one Node web service (Starter plan, since SQLite needs the 1 GB persistent disk at `/var/data`). Render generates `SESSION_SECRET` and prompts for `TEAM_PIN` and the Tripleseat/email secrets. Tripleseat starts in dry-run (`TRIPLESEAT_DRY_RUN=1`). Guest links use Render's URL unless `APP_BASE_URL` is set. To load the sample templates, run `npm run db:seed` once from the service's Shell tab.

### Project layout
| Path | What |
|---|---|
| `src/app/team` | Team page + PIN login |
| `src/app/f/[slug]` | Guest form page |
| `src/app/api/team/*` | PIN-protected APIs: parse PDF, templates, forms |
| `src/app/api/forms/[slug]/submit` | Guest submission → Tripleseat + email + log |
| `src/lib` | SQLite, Tripleseat client, email, PDF parser |
| `src/middleware.ts` | PIN gate for `/team` and `/api/team` |

---

## 8. Solution Brief (for your partner)

**The problem we heard:** getting a host's menu picks means emailing a PDF, chasing a reply, and retyping it into Tripleseat for every event.

**What we're building:** a link you send the host. They tick their menu choices and press submit; the choices land on the event in Tripleseat and in your inbox.

**How it will help:** no retyping, no digging through email threads, and the kitchen sees the exact item names the host chose.

**What you'll need to do:** for each event, enter the Tripleseat event number, upload the menu PDF (or pick a saved menu), check the items, and send the link.

**What it won't do (yet):** start automatically when an event is booked, take payments, handle more than one form per event, or read email replies.

---

## 9. Demo

*Full loop: create form → guest submits → menu updated in Tripleseat + email arrives.* Screenshots in `docs/demo/`.

1. Team creates a form from the menu PDF and reviews the items
2. Guest opens the link and submits selections
3. Tripleseat test event shows the selections block
4. Team inbox receives the summary email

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
