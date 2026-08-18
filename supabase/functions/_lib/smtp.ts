// supabase/functions/_lib/smtp.ts
import { SmtpClient } from "https://deno.land/x/smtp@v0.7.0/mod.ts";

type SendOptions = {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  attachments?: { filename: string; content: Uint8Array; contentType?: string }[];
};

export async function sendMail(opts: SendOptions) {
  const client = new SmtpClient();

  const host = Deno.env.get("SMTP_HOST")!;
  const port = Number(Deno.env.get("SMTP_PORT") ?? "587");
  const user = Deno.env.get("SMTP_USER")!;
  const pass = Deno.env.get("SMTP_PASS")!;
  const from = Deno.env.get("SMTP_FROM")!; // "DigitizerX <contact@digitizerx.space>"

  // Try implicit TLS; if not, connect and upgrade (STARTTLS) on 587.
  await client.connectTLS?.({ hostname: host, port }).catch(async () => {
    await client.connect({ hostname: host, port });
  });
  await client.login({ username: user, password: pass });

  const toArr = Array.isArray(opts.to) ? opts.to : [opts.to];

  await client.send({
    from,
    to: toArr,
    subject: opts.subject,
    content: opts.text || " ",
    html: opts.html,
    attachments: (opts.attachments ?? []).map(a => ({
      content: a.content,
      filename: a.filename,
      contentType: a.contentType ?? "application/octet-stream",
    })),
  });

  await client.close();
}
