// C:\Users\rxgibsmt\DigitizerX\digitizerxui\supabase\worker\smtp-worker.js

// Load .env from the current working directory (the PM2 --cwd folder)
require("dotenv").config();

const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

// ----- Env sanity checks -----
const required = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
];

const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`[worker] Missing env: ${missing.join(", ")}`);
  process.exit(1);
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const s = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ----- SMTP transporter -----
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.hostinger.com",
  port: Number(process.env.SMTP_PORT || 587),
  secure: false, // STARTTLS
  auth: {
    user: process.env.SMTP_USER, // e.g. contact@digitizerx.space
    pass: process.env.SMTP_PASS, // app password
  },
  pool: true,
  maxConnections: 5,
  maxMessages: 100,
  // Optional timeouts to avoid hanging sockets
  socketTimeout: 60_000,
  connectionTimeout: 30_000,
  greetingTimeout: 20_000,
});

// Small helper for timestamps
const tlog = (...a) =>
  console.log(new Date().toISOString() + ":", ...a);

// ----- DB helpers -----

/**
 * Claim a batch of queued emails by switching status to 'sending' and returning them.
 * NOTE: this pattern relies on RLS being OFF for service role (it is).
 */
async function fetchBatch(limit = 20) {
  const { data, error } = await s
    .from("email_outbox")
    .update({ status: "sending" })
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(limit)
    .select("*");

  if (error) throw error;
  return data || [];
}

async function mark(id, status, last_error = null) {
  const patch = { status, last_error };
  const { error } = await s.from("email_outbox").update(patch).eq("id", id);
  if (error) {
    tlog("[worker] mark error", id, error.message);
  }
}

/**
 * Optional: on boot, recover any old stuck "sending" rows back to "queued"
 * to handle unexpected reboots.
 */
async function recoverStuckSending(minutes = 30) {
  try {
    const { error } = await s
      .from("email_outbox")
      .update({ status: "queued" })
      .eq("status", "sending");
    if (error) throw error;
    tlog("[worker] recovered any 'sending' rows → 'queued'");
  } catch (e) {
    tlog("[worker] recoverStuckSending error:", e.message);
  }
}

// ----- Mail -----

async function sendOne(row) {
  const from = row.from_name
    ? `"${row.from_name}" <${row.from_email}>`
    : row.from_email;

  const mail = {
    from,
    to: row.to_email,
    subject: row.subject,
    html: row.html || undefined,
    text: row.text || undefined,
    replyTo: row.reply_to || undefined,
  };

  // optional attachments: [{filename, content(base64), contentType}]
  if (Array.isArray(row.attachments)) {
    mail.attachments = row.attachments.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.content, "base64"),
      contentType: a.contentType || undefined,
    }));
  }

  await transporter.sendMail(mail);
}

// ----- Main loop -----

async function loop() {
  tlog("[worker] SMTP worker started.");

  // Verify SMTP credentials
  try {
    const ok = await transporter.verify();
    tlog("[worker] SMTP verified:", !!ok);
  } catch (e) {
    tlog("[worker] SMTP verify FAILED:", e.message);
    // keep running, it may recover later
  }

  await recoverStuckSending();

  while (true) {
    try {
      const batch = await fetchBatch(20);

      if (batch.length === 0) {
        // idle wait
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      for (const row of batch) {
        try {
          await sendOne(row);
          await mark(row.id, "sent", null);
          tlog("[worker] sent:", row.id, row.to_email);
        } catch (e) {
          tlog("[worker] failed:", row.id, row.to_email, e.message);

          // increment retry or fail
          await s
            .rpc("increment_retry_or_fail", { email_id: row.id, err: e.message })
            .catch(async () => {
              // fallback if RPC not created:
              const { data: cur } = await s
                .from("email_outbox")
                .select("retry_count")
                .eq("id", row.id)
                .single();
              const rc = (cur?.retry_count ?? 0) + 1;
              const status = rc >= 3 ? "failed" : "queued";
              await s
                .from("email_outbox")
                .update({ status, retry_count: rc, last_error: e.message })
                .eq("id", row.id);
            });
        }

        // gentle throttle
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (e) {
      tlog("[worker] loop error:", e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

// Graceful shutdown
function shutdown(sig) {
  tlog(`[worker] received ${sig}, shutting down...`);
  transporter.close();
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

loop().catch((e) => {
  console.error("fatal:", e);
  process.exit(1);
});
