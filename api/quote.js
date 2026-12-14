// Coach Hire Direct: quote request handler (Vercel serverless function at /api/quote).
// Emails each quote request to the office through Resend (resend.com).
//
// Settings, added in Vercel under Project > Settings > Environment Variables:
//   RESEND_API_KEY      required. The API key from your Resend account.
//   QUOTE_TO_EMAIL      where requests go. Default: info@nolancoaches.ie
//   QUOTE_FROM_EMAIL    the sender. Must be on a domain verified in Resend,
//                       e.g. "Coach Hire Direct <quotes@coachhiredirect.ie>"
//   CUSTOMER_CONFIRMATION   set to "on" to also email the customer a confirmation.

const REQUIRED = ["pickup", "dropoff", "date", "time", "passengers", "occasion", "name", "email", "phone"];
const FIELDS = ["tripType", "pickup", "dropoff", "date", "time", "returnDate", "returnTime",
  "passengers", "occasion", "name", "email", "phone", "notes", "reference"];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const irishDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : s);

async function sendEmail(payload) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Use POST" });
  }

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }

  // Spam trap: real visitors never fill the hidden "company" field.
  if (body.company) return res.status(200).json({ ok: true });

  const d = {};
  for (const k of FIELDS) d[k] = String(body[k] ?? "").trim().slice(0, k === "notes" ? 2000 : 200);

  const missing = REQUIRED.filter((k) => !d[k]);
  if (missing.length) return res.status(400).json({ ok: false, error: `Missing: ${missing.join(", ")}` });
  if (!/^\S+@\S+\.\S+$/.test(d.email)) return res.status(400).json({ ok: false, error: "Bad email" });
  if (!process.env.RESEND_API_KEY) return res.status(500).json({ ok: false, error: "Email not set up" });

  const ref = /^CHD-[\d-]+$/.test(d.reference) ? d.reference : `CHD-${Date.now().toString().slice(-6)}`;
  const isReturn = d.tripType === "Return";
  const rows = [
    ["Reference", ref],
    ["Trip", d.tripType || "One way"],
    ["From", d.pickup],
    ["To", d.dropoff],
    ["Date", `${irishDate(d.date)} at ${d.time}`],
    ...(isReturn ? [["Return", `${irishDate(d.returnDate)} at ${d.returnTime}`]] : []),
    ["Passengers", d.passengers],
    ["Occasion", d.occasion],
    ["Name", d.name],
    ["Email", d.email],
    ["Phone", d.phone],
    ["Notes", d.notes || "None"],
  ];

  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  const html = `<h2 style="font-family:Arial,sans-serif;color:#0a2350">New quote request ${esc(ref)}</h2>
<table style="font-family:Arial,sans-serif;font-size:15px;border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="padding:6px 14px 6px 0;color:#53627a;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;white-space:pre-wrap"><b>${esc(v)}</b></td></tr>`).join("\n")}
</table>
<p style="font-family:Arial,sans-serif;font-size:13px;color:#53627a">Sent from the quote form on coachhiredirect.ie. Reply to this email to answer the customer.</p>`;

  const from = process.env.QUOTE_FROM_EMAIL || "Coach Hire Direct <quotes@coachhiredirect.ie>";
  const to = process.env.QUOTE_TO_EMAIL || "info@nolancoaches.ie";

  try {
    await sendEmail({
      from,
      to: [to],
      reply_to: d.email,
      subject: `Quote request ${ref}: ${d.pickup} to ${d.dropoff}, ${irishDate(d.date)}, ${d.passengers} passengers`,
      text,
      html,
    });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ ok: false, error: "Could not send" });
  }

  if ((process.env.CUSTOMER_CONFIRMATION || "").toLowerCase() === "on") {
    const summary = rows.filter(([k]) => !["Name", "Email", "Phone"].includes(k));
    try {
      await sendEmail({
        from,
        to: [d.email],
        reply_to: to,
        subject: `We've got your quote request (${ref})`,
        text: `Hi ${d.name},\n\nThanks for your quote request. Our office team will reply with a price during office hours (Mon–Fri, 09:00–17:00).\n\n${summary.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nIf anything changes, just reply to this email or call 01 847 3487.\n\nCoach Hire Direct by Nolan Coaches\nMoving Ireland Forward`,
      });
    } catch (e) {
      console.error("Customer confirmation failed", e); // the office still has the request
    }
  }

  return res.status(200).json({ ok: true, reference: ref });
};
