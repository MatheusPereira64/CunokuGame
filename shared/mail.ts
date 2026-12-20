/**
 * Envio de e-mail pela API da Brevo (Worker e Node, só com fetch).
 * Sem BREVO_API_KEY e MAIL_FROM nada é enviado, e o jogo não oferece a recuperação de senha.
 */
export type MailConfig = { apiKey: string; from: string };
export type MailMessage = { to: string; subject: string; text: string };

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export function mailConfigFromEnv(env: { BREVO_API_KEY?: string; MAIL_FROM?: string }): MailConfig | null {
  const apiKey = env.BREVO_API_KEY?.trim();
  const from = env.MAIL_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

/** Só texto: sem imagem de rastreio nem links medidos. Falha lança erro sem o endereço de quem recebe. */
export async function sendMail(config: MailConfig, message: MailMessage, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(BREVO_URL, {
    method: "POST",
    headers: { "api-key": config.apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Cunoku", email: config.from },
      to: [{ email: message.to }],
      subject: message.subject,
      textContent: message.text,
    }),
  });
  if (!res.ok) throw new Error(`mail provider answered ${res.status}`);
}
