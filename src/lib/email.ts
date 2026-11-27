import type { EventForm, MenuItem } from "./types";

export type EmailResult = { status: "sent" | "skipped"; detail: string };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function buildSummary(input: {
  form: EventForm;
  guestName: string;
  guestEmail: string;
  notes?: string;
  selections: MenuItem[];
  tripleseatStatus: string;
  tripleseatDetail: string;
}) {
  const { form, guestName, guestEmail, notes, selections, tripleseatStatus, tripleseatDetail } = input;
  const groups = new Map<string, MenuItem[]>();
  for (const it of selections) groups.set(it.category || "Menu", [...(groups.get(it.category || "Menu") ?? []), it]);

  const subject = `Menu selections for event ${form.eventId}: ${form.title}`;
  const textLines = [
    `${guestName} <${guestEmail}> submitted menu selections for event ${form.eventId} (${form.title}).`,
    "",
  ];
  let html = `<h2 style="margin:0 0 8px">${esc(form.title)}</h2>
<p style="margin:0 0 16px;color:#555">Tripleseat event <b>${esc(form.eventId)}</b> · submitted by ${esc(guestName)} (${esc(guestEmail)})</p>`;
  for (const [cat, list] of groups) {
    textLines.push(`${cat}:`, ...list.map((i) => `  - ${i.name}`), "");
    html += `<h3 style="margin:16px 0 4px">${esc(cat)}</h3><ul style="margin:0">${list
      .map((i) => `<li>${esc(i.name)}${i.description ? ` <span style="color:#777">(${esc(i.description)})</span>` : ""}</li>`)
      .join("")}</ul>`;
  }
  if (notes) {
    textLines.push(`Guest notes: ${notes}`, "");
    html += `<p><b>Guest notes:</b> ${esc(notes)}</p>`;
  }
  const tsLine = `Tripleseat: ${tripleseatStatus}${tripleseatStatus === "failed" ? ` (${tripleseatDetail})` : ""}`;
  textLines.push(tsLine);
  html += `<p style="margin-top:16px;color:${tripleseatStatus === "failed" ? "#b91c1c" : "#15803d"}">${esc(tsLine)}</p>`;

  return { subject, text: textLines.join("\n"), html };
}

export async function sendTeamEmail(msg: { subject: string; text: string; html: string }): Promise<EmailResult> {
  const to = process.env.TEAM_EMAIL;
  const from = process.env.EMAIL_FROM || "Menu Selections <onboarding@resend.dev>";
  if (!to) return { status: "skipped", detail: "TEAM_EMAIL not set" };

  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: to.split(",").map((s) => s.trim()), ...msg }),
    });
    const body = await res.text();
    if (!res.ok) throw new Error(`Resend failed (${res.status}): ${body}`);
    return { status: "sent", detail: `Resend id ${JSON.parse(body).id}` };
  }

  if (process.env.SENDGRID_API_KEY) {
    const match = from.match(/^(.*)<(.+)>$/);
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        personalizations: [{ to: to.split(",").map((email) => ({ email: email.trim() })) }],
        from: match ? { name: match[1].trim(), email: match[2].trim() } : { email: from },
        subject: msg.subject,
        content: [
          { type: "text/plain", value: msg.text },
          { type: "text/html", value: msg.html },
        ],
      }),
    });
    if (!res.ok) throw new Error(`SendGrid failed (${res.status}): ${await res.text()}`);
    return { status: "sent", detail: `SendGrid message ${res.headers.get("x-message-id") ?? "accepted"}` };
  }

  return { status: "skipped", detail: "No RESEND_API_KEY or SENDGRID_API_KEY set" };
}
