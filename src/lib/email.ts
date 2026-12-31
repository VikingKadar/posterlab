import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { cutoffSnapshot, expectedDeliveryWindow } from "@/lib/cutoff";
import { SUPPORT_EMAIL } from "@/lib/site-config";
import { formatUsd, getFrame, quoteOrder } from "@/lib/product";
import { posterlabOrderId } from "@/lib/ids";
import { paidSessionFor } from "@/lib/jobs";
import { getStyle } from "@/lib/styles";
import type { PreviewJob } from "@/lib/types";

export type OrderEmailResult = {
  status: "sent" | "stored" | "skipped" | "failed";
  provider: "resend" | "local" | "none";
  path?: string;
};

export function orderEmailEnabled(): boolean {
  return process.env.ORDER_EMAIL_ENABLED === "true";
}

export function buildOrderConfirmationEmail(job: PreviewJob): { subject: string; text: string; html: string } {
  const selection = job.checkout?.selection;
  const style = getStyle(job.styleId);
  // Only an unpaid draft may use the current catalog. Receipts include any tax and shipping paid.
  const checkout = job.checkout;
  const amountCents = checkout && job.paidAt
    ? paidSessionFor(job, checkout.sessionId)?.amountCents ?? checkout.amountCents
    : selection ? quoteOrder(selection, style?.name).amountCents : undefined;
  const orderId = posterlabOrderId(job.id);
  const email = job.shipping?.email ?? "";
  const cutoff = cutoffSnapshot(job.paidAt ? new Date(job.paidAt) : new Date());
  const window = expectedDeliveryWindow(job.paidAt ? new Date(job.paidAt) : new Date());
  const digitalOnly = Boolean(selection?.digitalOnly);
  const frameName = selection && !digitalOnly ? getFrame(selection.frame).name : null;
  const total = amountCents !== undefined && Number.isSafeInteger(amountCents) && amountCents > 0
    ? formatUsd(amountCents) : "—";
  const deliveryLine = digitalOnly
    ? "Download your digital file and printable Gift Reveal on the confirmation page once they are ready."
    : `Estimated arrival ${window.text}. ${cutoff.deliveryNote}`;

  const subject = `Posterlab order ${orderId} is confirmed`;
  const text = [
    `Thank you. Order ${orderId} is confirmed.`,
    `A copy of this note is for ${email}.`,
    "",
    `${style?.name ?? "Portrait"}${frameName ? ` · ${frameName} frame` : ""}`,
    selection?.pack === "two_pack" ? "Two matching 12×16 framed copies, one US address." : digitalOnly ? "Digital portrait file." : 'One 12×16" framed portrait.',
    selection?.digitalBump ? "High-resolution digital file included." : "",
    `Total: ${total}`,
    deliveryLine,
    "",
    `Questions: ${SUPPORT_EMAIL}`,
    digitalOnly ? "Made with AI from your photo." : "Printed & framed in the USA. Made with AI from your photo.",
  ]
    .filter(Boolean)
    .join("\n");

  const html = `<!doctype html>
<html lang="en-US"><body style="font-family:Georgia,serif;color:#1c1c1c;background:#faf9f6;padding:24px">
  <h1 style="font-weight:500">Order confirmed</h1>
  <p>Order <strong>${escapeHtml(orderId)}</strong> is confirmed. A copy is on its way to ${escapeHtml(email)}.</p>
  <p>${escapeHtml(style?.name ?? "Portrait")}${frameName ? ` · ${escapeHtml(frameName)} frame` : ""}<br>
  ${digitalOnly ? "Digital portrait file." : selection?.pack === "two_pack" ? "Two matching 12×16 framed copies, one US address." : "One 12×16 framed portrait."}
  ${selection?.digitalBump ? "<br>High-resolution digital file included." : ""}</p>
  <p>Total: ${escapeHtml(total)}</p>
  <p>${escapeHtml(deliveryLine)}</p>
  <p>Questions: <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}">${escapeHtml(SUPPORT_EMAIL)}</a></p>
  <p style="color:#5a5651">Made with AI from your photo.${digitalOnly ? "" : " Printed &amp; framed in the USA."}</p>
</body></html>`;

  return { subject, text, html };
}

export async function sendOrderConfirmationEmail(job: PreviewJob): Promise<OrderEmailResult> {
  if (!job.paidAt || !job.shipping?.email) return { status: "skipped", provider: "none" };
  if (job.orderEmail?.status === "sent" || job.orderEmail?.status === "stored") {
    return { status: job.orderEmail.status, provider: job.orderEmail.provider, path: job.orderEmail.path };
  }

  const message = buildOrderConfirmationEmail(job);
  const dataDir = process.env.DATA_DIR || ".data";
  const relative = path.join("emails", `${posterlabOrderId(job.id)}.json`);
  const full = path.join(dataDir, relative);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(
    full,
    JSON.stringify({ to: job.shipping.email, ...message, storedAt: new Date().toISOString() }, null, 2),
  );

  if (!orderEmailEnabled()) {
    return { status: "stored", provider: "local", path: relative };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return { status: "stored", provider: "local", path: relative };
  }

  try {
    const from = process.env.ORDER_EMAIL_FROM?.trim() || `Posterlab <${SUPPORT_EMAIL}>`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Idempotency-Key": `order-confirmation/${posterlabOrderId(job.id)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [job.shipping.email],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { status: "failed", provider: "resend", path: relative };
    return { status: "sent", provider: "resend", path: relative };
  } catch {
    return { status: "failed", provider: "resend", path: relative };
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
