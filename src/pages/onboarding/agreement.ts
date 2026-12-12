export interface AgreementFields { agency: string; client: string; plan: string; setupFee: number; monthlyFee: number; startDate: string }

const usd = (n: number) => `$${Math.round(n || 0).toLocaleString("en-US")}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const blank = (s: string, w = "________________") => (s.trim() ? esc(s.trim()) : w);

/** Sections of the client services agreement (plain HTML so Word / Google Docs open it as an editable document). */
export function agreementSections(f: AgreementFields): Array<{ title: string; body: string }> {
  const agency = blank(f.agency, "[Agency name]"), client = blank(f.client, "[Client name]");
  return [
    { title: "1. Parties", body: `This Content Services Agreement ("Agreement") is entered into between <b>${agency}</b> ("Agency") and <b>${client}</b> ("Client"), effective <b>${blank(f.startDate)}</b> ("Start Date").` },
    { title: "2. Services", body: `Agency will provide YouTube channel management services under the <b>${blank(f.plan, "[Plan]")}</b> plan, which may include: channel strategy, video ideation and titling, long-form and short-form editing, thumbnail design, upload management and performance reporting. The exact scope and monthly volume are agreed in writing (email is sufficient) during onboarding.` },
    { title: "3. Fees and payment", body: `Client will pay a one-time setup fee of <b>${usd(f.setupFee)}</b> on the Start Date, and a monthly retainer of <b>${usd(f.monthlyFee)}</b>, due on the same day of each following month. Payments more than 7 days late may pause production until the account is current.` },
    { title: "4. 30-day results guarantee", body: `If the Client's channel does not show an increase in views within the first 30 days from the Start Date, provided the Client has supplied footage and approvals on time, Agency will refund the fees paid for that first month in full upon written request made within 7 days after day 30.` },
    { title: "5. Client responsibilities", body: `Client will provide raw footage, brand assets and timely feedback (within 48 hours of each review request), grant the channel access needed to upload and read analytics, and keep Agency informed of sponsorships or restrictions that affect content.` },
    { title: "6. Ownership", body: `Upon payment, all final deliverables (edited videos, thumbnails, titles and descriptions) belong to the Client. Agency may show non-confidential work in its portfolio unless the Client opts out in writing.` },
    { title: "7. Confidentiality", body: `Each party will keep the other's non-public information (including analytics, revenue and unreleased content) confidential, during and after this Agreement.` },
    { title: "8. Term and termination", body: `This Agreement runs month to month from the Start Date. Either party may end it with 30 days' written notice. Fees for work already delivered remain payable. Setup fees are non-refundable except under section 4.` },
    { title: "9. Limitation of liability", body: `Agency does not guarantee specific view, subscriber or revenue numbers beyond section 4. Neither party is liable for indirect or consequential losses, and Agency's total liability is limited to the fees paid in the previous three months.` },
    { title: "10. Signatures", body: `<table style="width:100%;margin-top:24px"><tr><td style="width:50%;padding-right:24px">Agency: ${agency}<br><br>Signature: ____________________<br>Name: ____________________<br>Date: ____________________</td><td>Client: ${client}<br><br>Signature: ____________________<br>Name: ____________________<br>Date: ____________________</td></tr></table>` },
  ];
}

export function downloadAgreement(f: AgreementFields) {
  const sections = agreementSections(f).map((s) => `<h2>${s.title}</h2><p>${s.body}</p>`).join("\n");
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Client Services Agreement</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111}h1{font-size:20pt;margin-bottom:4pt}h2{font-size:13pt;margin:16pt 0 4pt}p{margin:0 0 8pt}.muted{color:#666}</style></head>
<body><h1>Client Services Agreement</h1><p class="muted">${esc(f.agency || "Agency")} × ${esc(f.client || "Client")}</p>${sections}
<p class="muted" style="margin-top:24pt">This template is provided for convenience and is not legal advice. Have it reviewed for your jurisdiction before use.</p></body></html>`;
  const blob = new Blob(["﻿", html], { type: "application/msword" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Client-Agreement${f.client ? `-${f.client.replace(/[^\w-]+/g, "_")}` : ""}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
