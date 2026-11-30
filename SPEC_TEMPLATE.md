

# [Product Name]

A small internal web tool that helps event teams streamline guest menu selections, collect and review responses, and submit finalized menus to TripleSeat.

**Partner:** Relentless Restaurant Consulting  · **Partner's role:** Owner
**Team:** Solo· **Course:** CMP 464/343 Product 2 · **Last updated:** November 30, 2026
**Live demo:** [deployment URL, video link, or "see Demo section"]

---

## 1. About the Partner

A New York–based hospitality consulting venture specializing in event planning and coordination for private and corporate events, including rehearsal dinners, birthday celebrations, corporate dinners, cocktail receptions, and weddings. The team uses TripleSeat to manage event details and is looking to streamline the process of reconciling, and retrieving guest menu selections to improve efficiency and the overall event planning experience.

---

## 2. Discovery Log

*One entry per conversation. Use the notes template from the Discovery Guide.*

### Conversation #1 · Nov 24, 2026 · text message· with Owner + Team
- **Their goals:** " Would love this for menu purpose, have send clients a form where they make selections and send back to us. Ideally it would integrate with their event on Triple Seat" 
- **How the work happens today:** "Inquires are received in TripleSeat. We email selection over and the client emails us back. Then we manually enter the menu items to TripleSeat"
- **Pain points** (how often · what it costs):
  [Would pain points be Back and forth email, having to manually enter menu items?]?
- **Tools they use now:** TripleSeat, Email.  
- **What they've tried / wish existed:** Google forms for other things and Direct Book Triple Seat service. 
- **Best quote:** "..."

### Conversation #2 · Nov 28 2026 · …

--- 

## 3. Workflow Map (today)

*Show how the work happens now, step by step. Mark 🔴 slow · 🔁 repetitive · ❌ error-prone · 🕳️ falls through the cracks. Use a Mermaid diagram or a photo.*

```mermaid
flowchart TD
  A["Event booked in Tripleseat"] --> B["Coordinator emails menu options to Client 🔁"]
  B --> C["Client replies by email / marked-up PDF 🕳️"]
  C --> D["Team chases missing or unclear picks 🔴"]
  D --> E["Team manually edit Tripleseat menu/BEO ❌🔁"]
```

---

## 4. Problem Statement

When a large group event reaches the menu selection stage, the partner struggles to reconcile the client's menu preferences with the full menu already entered into TripleSeat. This creates frustrating manual work because clients return their selections in different formats, such as highlighting items, using abbreviated names, or crossing out menu options. The partner must interpret each response, identify the selected items, and manually edit the event's menu in TripleSeat to match the client's request.

Currently, the partner sends menu offerings to clients by email and receives their selections through email. Because responses are not submitted in a consistent format, the partner must manually review and interpret each client's selections before updating the event record. This process falls short because it requires the partner to repeatedly reconcile the full menu with the client's actual selections rather than receiving a clear, organized list of chosen items.

The partner needs a standardized menu selection form that allows clients to select their preferred menu items and provide dietary information, with the submitted selections ideally integrated into the corresponding event in TripleSeat.

The business will know the problem is solved when clients can submit menu selections in a standardized format, allowing the partner to accurately reconcile and update event menus in TripleSeat with less manual effort and time.

---

## 5. Existing vs Desired Solutions

| Area | Today (existing) | Desired | Gap |
|---|---|---|---|
| Sending the menu | PDF attached to an email | A link with the event's menu as checkboxes | No structured form |
| Collecting choices | Free-form email/phone replies | One submission with exact item names | Answers are inconsistent |
| Updating Tripleseat | Coordinator retypes the picks | Picks written to the event automatically | Manual re-entry |

**Solution type:**
A mix : A menu purpose tool, that helps event teams streamline guest menu selections, review responses, and submit finalized menus to TripleSeat. This fit because it would sync with TripleSeat. 
[use an existing tool better / automation / custom app / a mix]. *Why does this fit your partner?*


---

## 6. Features & Benefits

| Feature (what it does) | Benefit for the partner | MVP or Later? |
|---|---|---|
|Access PIN |Authenticates team members before granting access to the internal web tool |MVP|
| Menu form builder | Allows staff to create event menus by uploading a PDF or Excel workbook, reviewing and editing parsed menu items, or selecting a saved template | MVP |
| Public Google Form | Generates a unique, shareable Google Form for each event, allowing guests to select their preferred menu items without accessing the internal tool | MVP |
| Review Forms | Allows staff to review guest selections directly within the web tool, with access to the corresponding Google Form responses | MVP |
| Automated menu entry| Automatically adds selected menu items to the appropriate TripleSeat event, reducing manual data entry | Later |
| Send selections to TripleSeat| Allows staff to submit finalized guest menu selections to the corresponding event in TripleSeat | Later |




**MVP (2–3 features):**
- Access Pin: Authenticates team members before granting access to the internal web tool
- Menu form builder: Staff can upload a menu PDF or Excel workbook, review and edit the extracted menu items, or reuse a saved menu template.
- Google Form generation: The tool generates a unique, shareable Google Form link for each event, allowing guests to select menu items using checkboxes.
- Response review: Staff can review guest selections within the web tool and access the corresponding responses in Google Forms.


**Later:**
- Manual submission to TripleSeat: Staff review and finalize selections, then click Send to TripleSeat for each response. Menu selections will not be automatically submitted in the MVP.
- Home page: Provides direct access to the team's primary workflows, form creation and response review
- Add direct link to Triple Seat 

**Not doing:**
- Event booking or reservation management.
- Payment processing.
- Automated email notifications or follow-up emails.

---

## 7. Tech Stack & Architecture

### Surface
- **Surface:** [Web / Mobile / Desktop / CLI / Chat / Automation (+ simple interface)]
- **Why:** *Where and how will your partner (or their customers) use it?*

### Stack
| Piece | Choice | Why |
|---|---|---|
| Front end / interface | | |
| Back end / automation logic | | |
| Data | | |
| Outside services / APIs | | |
| Hosting / where it runs | | |

### Architecture
*Show how a trigger or request flows through the system.*

```mermaid
flowchart LR
  T["Trigger / user"] --> L["Logic: ..."] --> D[("Data: ...")]
  L --> A["Action: ..."]
```

---

## 8. Solution Brief

The problem being addressed is that the events team needs an easier way to collect menu choices from clients and remove unwanted items from event menus in TripleSeat. To help with this, we’re building a simple web tool that lets the team create a menu form and share a link with each client. Clients can use the link to choose their menu items, and the team can review their choices and add the final selections to the correct event in TripleSeat. This will save time, reduce manual work, and help prevent mistakes. To get started, we’ll set up access to Google Forms, create an OAuth 2.0 application in TripleSeat, and test the tool using two or three sample menus and a test event in TripleSeat. The first version will focus only on menu selection and submission. It will not send guests email confirmations or include other features unrelated to menu selection.

---

## 9. Demo

*Screenshots, a GIF, a video (under 2 min), or a live link. For automations, show the whole flow from trigger to result.*

![Screenshot](screenshot.png)

---

## 10. Partner Feedback

**Date and format:** [in person / video call]

- "Quote 1"
- "Quote 2"

**What worked:**
**What didn't / was confusing:**
**What they'd want next:**

---

## 11. What We Learned

*What you didn't know at first, how you figured it out (which tools, tutorials and AI), where the AI got it wrong, and what you'd do differently.*

I didnt know how to  intergrate API into an application ( like with Google Form API and Triple Seat API ). To figured it out I had to review the docutation and AI filled in the gaps.
