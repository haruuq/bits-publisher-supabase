import { getAccessSettings } from "../supabase";
import { ORG } from "../data/org";

/**
 * Tells editors that someone asked for access. Needs no server:
 *  - If EmailJS is configured (free tier; see README) the browser asks EmailJS to send the email.
 *  - Otherwise the person is shown a ready-made "email an editor" link instead.
 * The request itself is stored in the database either way, so editors always see it on the Team page.
 */
const env = import.meta.env;
const EMAILJS = {
  serviceId: env.VITE_EMAILJS_SERVICE_ID as string | undefined,
  templateId: env.VITE_EMAILJS_TEMPLATE_ID as string | undefined,
  publicKey: env.VITE_EMAILJS_PUBLIC_KEY as string | undefined,
};

export const emailNotificationsConfigured = Boolean(EMAILJS.serviceId && EMAILJS.templateId && EMAILJS.publicKey);

export type NotifyResult = "sent" | "not-configured" | "failed";

/** Addresses to notify: those the editors chose on the Team page, else the organization's public contact email. */
export async function getNotifyEmails(): Promise<string[]> {
  try {
    const { notifyEmails } = await getAccessSettings();
    const valid = notifyEmails.map((e) => e.trim()).filter((e) => /^\S+@\S+\.\S+$/.test(e));
    if (valid.length) return valid;
  } catch {
    // Fall through to the default.
  }
  return [ORG.email];
}

export const reviewLink = (uid: string) => `${window.location.origin}/admin/team?request=${encodeURIComponent(uid)}`;

/** A pre-written email the person can send themselves. */
export function mailtoFor(recipients: string[], person: { name: string; email: string; uid: string }): string {
  const subject = `BITS content studio access request: ${person.name}`;
  const body = `Hi,\n\n${person.name} (${person.email}) asked for editor access to the BITS content studio. Their email address is verified.\n\nApprove or decline here (sign in first): ${reviewLink(person.uid)}\n`;
  return `mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function notifyAccessRequest(person: { name: string; email: string; uid: string }, recipients: string[]): Promise<NotifyResult> {
  if (!emailNotificationsConfigured) return "not-configured";
  try {
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS.serviceId,
        template_id: EMAILJS.templateId,
        user_id: EMAILJS.publicKey,
        template_params: {
          to_email: recipients.join(","),
          requester_name: person.name,
          requester_email: person.email,
          review_link: reviewLink(person.uid),
        },
      }),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
