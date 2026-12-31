type WhatsAppResult = { accepted: boolean; reason?: string };

const API_VERSION = process.env.META_WHATSAPP_API_VERSION || "v26.0";

function normalizePhone(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}

async function sendTemplate(to: string, name: string, params: string[], authCode?: string): Promise<WhatsAppResult> {
  const token = process.env.META_WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return { accepted: false, reason: "whatsapp_not_configured" };
  const components: Array<Record<string, unknown>> = [];
  if (authCode) {
    components.push({ type: "body", parameters: [{ type: "text", text: authCode }] });
    components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: authCode }] });
  } else {
    components.push({ type: "body", parameters: [{ type: "text", text: params[0] ?? "" }] });
  }
  try {
    const response = await fetch(`https://graph.facebook.com/${API_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizePhone(to),
        type: "template",
        template: { name, language: { code: "pt_BR" }, components },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.warn(`[WhatsApp] Template request rejected (${response.status}).`);
      return { accepted: false, reason: `provider_http_${response.status}` };
    }
    // A 2xx means Meta accepted the message request, not that it was delivered.
    return { accepted: true };
  } catch (error) {
    console.warn("[WhatsApp] Provider request failed.", error instanceof Error ? error.name : "unknown_error");
    return { accepted: false, reason: "provider_unavailable" };
  }
}

export async function sendClientOtp(phone: string, code: string): Promise<WhatsAppResult> {
  return sendTemplate(phone, process.env.META_WHATSAPP_OTP_TEMPLATE || "nail_client_otp", [], code);
}

export async function sendAdminAlert(message: string): Promise<WhatsAppResult> {
  const recipient = process.env.NAIL_ADMIN_WHATSAPP;
  if (!recipient) return { accepted: false, reason: "admin_recipient_not_configured" };
  return sendTemplate(recipient, process.env.META_WHATSAPP_ALERT_TEMPLATE || "nail_admin_alert", [message.slice(0, 900)]);
}

export async function sendDailySummary(message: string): Promise<WhatsAppResult> {
  const recipient = process.env.NAIL_ADMIN_WHATSAPP;
  if (!recipient) return { accepted: false, reason: "admin_recipient_not_configured" };
  return sendTemplate(recipient, process.env.META_WHATSAPP_DAILY_TEMPLATE || "nail_daily_summary", [message.slice(0, 900)]);
}
