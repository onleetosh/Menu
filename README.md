# Relentless Tool

A web app for event teams to collect and review client menu selections and submit finalized selections to Tripleseat.

**Partner:** Relentless Restaurant Consulting  · **Partner's role:** Owner
**Team:** Solo · **Course:** CMP 464/343 Product 2 · **Last updated:** November 30, 2026
**Live demo:** [menu-tool-dev.vercel.app](https://menu-tool-dev.vercel.app)

---

## 1. About the Partner

A New York–based hospitality consulting business specializing in planning and coordinating private and corporate events, including rehearsal dinners, birthday celebrations, corporate dinners, cocktail receptions, and weddings.

The team uses Tripleseat to manage event details and is looking to streamline how client menu selections are collected, reviewed, and transferred to event records. Improving this process will reduce manual work, increase efficiency, and create a smoother overall event planning experience.

---

## 2. Discovery Log

### Conversation #1 · Nov 24, 2026 · text message · with owner and team
- **Their goals:** "We would love a tool for menu purposes where we can send clients a form to make their selections and submit them back to us. Ideally, it would integrate with their event in TripleSeat."
- **How the work happens today:** Inquiries are received through Tripleseat. The team emails menu options to clients, who reply with their selections. Staff then manually review the responses and enter the selected menu items into Tripleseat.
- **Pain points:**
  - Back-and-forth emails make it difficult to collect and confirm menu selections efficiently.
  - Clients submit selections in different formats, requiring staff to manually interpret and reconcile responses.
  - Staff must manually update menu selections in Tripleseat, adding time and repetitive work to the process.
- **Tools they use now:** Tripleseat and email.
- **What they've tried / wish existed:** The team has tried Tripleseat's Direct Booking service. However, the service has been less effective because its emails are flagged as spam, making it harder to reach clients reliably.
- **Best quote:** "Functionality is the most important thing, who cares how it looks". This highlights the partner's priority: Practical functionality and efficiency are more important than visual design.

### Conversation #2 · Nov 25 2026 · Proposed Solution
After discussing the team's needs with the owner and staff, I presented a proposed solution and workflow for the partner's review and approval before beginning development.

**Problem Heard:**
When an event is booked, menu options are sent to the client by email. The client replies with their selections, and a team member reviews the response and manually enters the selected items into Tripleseat.

**Proposed Tool:**
A simple, web-based application integrated with Tripleseat to streamline menu selection, reduce manual work, and improve accuracy.

**Current implementation:**
- Team access: A team member enters the shared PIN to open protected team pages and APIs.
- Form setup: A team member enters the numeric Tripleseat event ID, uploads an Excel workbook or selects a saved template, then reviews and edits the menu items.
- Form sharing: The app creates a public Google Form and provides a shareable client link.
- Response review and submission: Google Forms stores client responses. A team member reviews them in the app and manually clicks **Send to Tripleseat** for each response; submissions are not sent automatically when a client submits the form.

**Out of Scope for the MVP:**
- Functionality unrelated to collecting and managing client menu selections.

**What I Needed to Get Started:**
- Tripleseat API credentials.
- A test event to develop and test the integration.
- A sample menu to use as test data.


## 3. Workflow Map (before the app)

```mermaid
flowchart TD
  A["Event booked in Tripleseat"] --> B["Coordinator emails menu options to Client 🔁"]
  B --> C["Client replies by email / marked-up PDF 🕳️"]
  C --> D["Team chases missing or unclear picks 🔴"]
  D --> E["Team manually edits Tripleseat menu/BEO ❌🔁"]
```

---

## 4. Problem Statement

Before this app, when a client reached the menu selection stage, the partner had to review the client's menu preferences and update the event's menu in Tripleseat.

Clients sent their selections through email in different formats. Some highlighted menu items, used shortened names, or crossed out options they did not want. This made it difficult for the partner to identify exactly what the client selected and match those choices with the full menu already entered in Tripleseat.

The partner needs a standardized menu selection form where clients can easily select their preferred menu items and provide dietary information. The current MVP lets staff manually send those selections to the corresponding Tripleseat event; automatic transfer when a client submits the form is not implemented.

The business will know the problem is solved when clients can submit their selections in a clear, consistent format, reducing the time and manual effort required to review preferences and update event menus in Tripleseat.

---

## 5. Existing vs Desired Solutions

| Area | Before the app | Desired | Gap |
|---|---|---|---|
| Sending the menu | PDF attached to an email | A link with the event's menu as checkboxes | No structured form |
| Collecting choices | Free-form email/phone replies | One submission with exact item names | Answers are inconsistent |
| Updating Tripleseat | Coordinator retypes the picks | Picks written to the event automatically | Manual re-entry |

**Solution type: A Mix**

A custom menu management tool that helps team members simplify guest menu selections, review submitted responses, and transfer finalized menu choices to Tripleseat.

This approach is a good fit because it streamlines the existing menu selection process while integrating with Tripleseat, reducing manual work and making it easier to keep event menus accurate and up to date.


---

## 6. Features & Benefits

| Feature (what it does) | Benefit for the partner | Status |
|---|---|---|
| Menu form builder | Staff upload an Excel workbook or select a saved template, then review and edit the menu items | MVP |
| Public Google Form | Creates a shareable form for each event; clients submit their menu choices and contact details | MVP |
| Response review | Reads Google Forms responses live in the team app | MVP |
| PIN access | A shared team PIN gates team pages and APIs; team members can log out | MVP |
| Package-based section routing | Routes each package to its own page with its courses in menu order (desserts last, only for 3- and 4-Course packages); choice counts are shown but not enforced | Later |
| Manual Tripleseat submission | Staff review and send each response to the corresponding Tripleseat event | Later |
| Automatic Tripleseat submission | Sends selections to Tripleseat automatically when a client submits a form | Later |

**Implemented MVP:**
- Create forms from Excel workbooks or saved templates and review/edit the imported menu items.
- Create public Google Forms and share their client links.
- Review responses in the app; response data is read from Google Forms.
- Protect team pages and APIs with the shared PIN; rate-limit failed login attempts and allow team members to log out.

**Planned / Later:**
- Manually send an individual response to Tripleseat and view its send status.
- Automatic Tripleseat submission when a client submits a Google Form.
- Package-Based Menu Selection Form

**Not doing:**
- Event booking or reservation management.
- Payment processing.
- Automated email notifications or follow-up emails.

---

## 7. Tech Stack & Architecture

### Surface
- **Surface:** A browser-based Next.js application for the team, with public Google Forms for clients.
- **Access control:** A shared `TEAM_PIN` and `SESSION_SECRET` protect the home page (`/`, the PIN screen is shown first), `/team/*`, `/api/team/*`, and `/api/tripleseat/connect` with an HTTP-only session cookie. Login attempts are rate-limited; there are no individual user accounts.
- **Why:** Team members create forms, review responses, and manually submit finalized selections to Tripleseat. Clients use a shareable Google Forms link without accessing the team app.

### Stack
| Piece | Choice | Why |
|---|---|---|
| Front end / interface | Next.js 15 App Router, React 19, TypeScript, and Tailwind CSS 4 | One application serves the team UI and API routes |
| Back end / menu parsing | Node.js route handlers and middleware; `xlsx` parses Excel workbooks; Google Forms helpers create forms, read responses, and match answers to menu items | Staff routes are protected by the shared PIN; imported items can be reviewed before form creation |
| Data | `@libsql/client`; local SQLite at `data/app.db` by default, or Turso when configured | Stores templates, form metadata and menu items, Tripleseat connection tokens, and Tripleseat send status. Google Forms stores current client responses |
| Outside services / APIs | Google Forms and Drive APIs with OAuth; Tripleseat REST API with OAuth 2.0 | Creates and shares forms, reads responses, and sends selections to Tripleseat when staff request it |
| Hosting / where it runs | Vercel deployment and local Next.js development server; Node.js 24 | Supports the hosted app and local development |
| Testing / quality | Node.js test runner and ESLint | Tests menu parsing, database behavior, and Google Forms logic; checks code style |

### Architecture
1. A team member enters the shared PIN, then enters the Tripleseat event ID, uploads an Excel workbook or chooses a saved template, and reviews the menu items.
2. The app creates and shares a public Google Form, then stores the event ID, responder URL, and menu items in SQLite or Turso.
3. Clients submit responses to Google Forms. The team response page fetches those responses from the Forms API when opened.
4. A team member manually clicks **Send to Tripleseat** for a response. The app matches answers to menu items, calls the Tripleseat API, and records the result.

```mermaid
flowchart LR
  Staff["Events team"] -->|Shared PIN| Login["/team/login"]
  Login -->|httpOnly session cookie| Gate
  Gate["Middleware protects team routes and Tripleseat connect"] -.-> Builder["Next.js form builder"]
  Gate -.-> Review["Team event response page"]
  Staff -->|Event ID + Excel workbook or template| Builder
  Builder -->|Excel upload| Parse["Excel parsing route"]
  Parse --> Builder
  Builder -->|Create form| FormsRoute["/api/team/forms"]
  FormsRoute -->|Forms API + Drive API| GoogleAPI["Google APIs"]
  GoogleAPI -->|Create and share| GoogleForm["Public Google Form"]
  FormsRoute --> DB[("SQLite locally / Turso when configured")]
  Guest["Guest"] -->|Menu responses| GoogleForm
  Review -->|Fetch responses| GoogleAPI
  Staff -->|Manual send| SendRoute["Tripleseat response route"]
  SendRoute -->|OAuth 2.0 REST API| Tripleseat["Tripleseat event"]
  SendRoute --> DB
```

---

## 8. Solution Brief

The events team needs an easier way to collect client menu choices and add finalized selections to the correct Tripleseat event. The app lets team members sign in with a shared PIN, create a menu form from an Excel workbook or saved template, review the items, and share a public Google Form link. Google Forms stores client responses; the team reviews them in the app and manually sends each response to Tripleseat. This reduces retyping while keeping a team member in control of each submission. Automatic sending when a client submits is planned but not implemented. The app does not send email confirmations.

---

## 9. Partner Feedback

**Date and format:** Nov 30, 2026 (phone)

- "I like that clients can just open a link, select their menu items, and submit everything without having to go back and forth over email. It makes the process much easier for everyone."
- "The most important thing for us is being able to get those selections into Tripleseat without having to manually go through everything and rely on Nicole."

**What worked:**
- Clients can easily access a public Google Form, select their preferred menu items, and submit their responses without needing access to the team app.
- Using a structured menu template produced more consistent results and made the form creation process easier.

**What didn't / was confusing:**
- In an earlier prototype, PDF uploads needed a clear and consistent format. PDF import has since been removed; the current app accepts Excel workbooks or saved templates.

- An earlier Vercel deployment required sign-in for app-hosted links, which complicated sharing. Current client response links lead directly to public Google Forms.

**What they'd want next (at the time of feedback):**
- Direct submission of finalized menu selections to Tripleseat has since been implemented as a staff-triggered action. Automatically sending on form submission remains planned.
- Fewer setup steps for creating and sharing a form from an event ID. The current app still requires a team member to enter the ID, select or upload a menu, review it, and create the form.

---

## 10. What We Learned

I had limited experience integrating APIs into an application, particularly the Tripleseat API. To learn how the integration worked, I reviewed the official documentation and used AI tools to explain unfamiliar concepts, troubleshoot issues, and help fill gaps in my understanding.

I also learned the importance of asking specific, well-thought-out questions and seeking clarification when requirements are unclear. Since people are busy and may not have much time to respond, it's important to ask focused questions that get to the point. Clear communication helps avoid misunderstandings, keeps everyone on the same page, and ensures the solution meets the partner's actual needs.

**What I'd Do Differently:** I would spend more time clarifying the partner's requirements and understanding the technical limitations of the APIs before beginning development.
