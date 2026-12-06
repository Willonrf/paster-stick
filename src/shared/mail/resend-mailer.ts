import type { Mailer } from "./types";

/** Adapter da API HTTP do Resend (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer({
  apiKey,
  from,
  fetch: fetchImpl = fetch,
}: {
  apiKey: string;
  from: string;
  fetch?: typeof fetch;
}): Mailer {
  return {
    async send(message) {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, ...message }),
      });
      if (!response.ok) {
        throw new Error(
          `Resend respondeu ${response.status}: ${await response.text()}`,
        );
      }
    },
  };
}
