// supabase/functions/lead/index.ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type LeadPayload = {
  name?: string; email: string; company?: string; role?: string; challenge?: string;
  source?: string; utm_source?: string; utm_medium?: string; utm_campaign?: string;
};

const ALLOW = (Deno.env.get("ALLOW_ORIGINS") ?? "http://localhost:5173,https://digitizerx.space")
  .split(",").map(s => s.trim()).filter(Boolean);

const cors = (origin: string | null) => {
  const ok = origin && ALLOW.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOW[0] || "*",
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
};

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers });

  try {
    // ——— tolerant body parsing (JSON or form-url-encoded) ———
    const ct = (req.headers.get("content-type") || "").toLowerCase();
    let body: LeadPayload;
    if (ct.includes("application/json")) {
      body = await req.json();
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      const p = new URLSearchParams(await req.text());
      body = {
        name: p.get("name") || undefined,
        email: p.get("email") || "",
        company: p.get("company") || undefined,
        role: p.get("role") || undefined,
        challenge: p.get("challenge") || undefined,
        source: p.get("source") || undefined,
        utm_source: p.get("utm_source") || undefined,
        utm_medium: p.get("utm_medium") || undefined,
        utm_campaign: p.get("utm_campaign") || undefined,
      };
    } else {
      const text = await req.text();
      body = text ? JSON.parse(text) : ({} as any);
    }

    if (!body?.email) {
      return new Response(JSON.stringify({ ok:false, error:"email required" }), {
        status: 400, headers: { "Content-Type":"application/json", ...headers }
      });
    }

    const s = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1) Save lead
    const lead = {
      name: body.name?.trim() || null,
      email: body.email.trim().toLowerCase(),
      company: body.company?.trim() || null,
      role: body.role?.trim() || null,
      challenge: body.challenge?.trim() || null,
      source: body.source?.trim() || "lp_one_screen",
      utm_source: body.utm_source || null,
      utm_medium: body.utm_medium || null,
      utm_campaign: body.utm_campaign || null,
      referer: req.headers.get("referer"),
      user_agent: req.headers.get("user-agent"),
      ip: req.headers.get("x-forwarded-for") ?? req.headers.get("cf-connecting-ip") ?? null,
    };
    const { data: ins, error: insErr } = await s.from("leads").insert(lead).select().single();
    if (insErr) throw insErr;

    // 2) Signed links for downloads (1 hour)
    const bucket  = Deno.env.get("STORAGE_BUCKET")       || "marketing";
    const pdfPath = Deno.env.get("CHECKLIST_PDF_PATH")   || "DigitizerX-Part11-Checklist.pdf";
    const csvPath = Deno.env.get("LABEL_CSV_PATH")       || "DigitizerX-GMP-LabelPack-Schema.csv";
    const [pdfSig, csvSig] = await Promise.all([
      s.storage.from(bucket).createSignedUrl(pdfPath, 3600),
      s.storage.from(bucket).createSignedUrl(csvPath, 3600),
    ]);
    const checklistUrl = pdfSig.data?.signedUrl ?? null;
    const labelCsvUrl  = csvSig.data?.signedUrl ?? null;

    // 3) ENQUEUE email for the SMTP worker (public.email_outbox)
    const fromHeader = Deno.env.get("SMTP_FROM")  || "DigitizerX <contact@digitizerx.space>";
    const replyTo    = Deno.env.get("SMTP_REPLY") || "contact@digitizerx.space";
    const name = lead.name || "there";

    const html = `
      <div style="font-family:Inter,system-ui,Arial">
        <h2>DigitizerX – Part 11 Readiness Checklist</h2>
        <p>Hi ${name}, thanks for your interest. Your downloads:</p>
        <ul>
          ${checklistUrl ? `<li><a href="${checklistUrl}">10-point Checklist (PDF)</a></li>` : ""}
          ${labelCsvUrl ? `<li><a href="${labelCsvUrl}">GMP Label Pack (CSV)</a></li>` : ""}
        </ul>
        <p>Need a 3-minute demo? Reply to this email.</p>
      </div>
    `.trim();

    const text = `Hi ${name}

Checklist: ${checklistUrl ?? ""}
Label CSV: ${labelCsvUrl ?? ""}

— DigitizerX`;

    // parse "Name <email@domain>"
    const m = fromHeader.match(/^(.*)<(.+@.+)>$/);
    const from_name  = m ? m[1].trim() : undefined;
    const from_email = m ? m[2].trim() : fromHeader.trim();

    const { error: qErr } = await s.from("email_outbox").insert({
      status: "queued",
      from_name,
      from_email,
      reply_to: replyTo,
      to_email: lead.email,
      subject: "Your Part 11 Readiness Checklist",
      html,
      text,
      lead_id: ins.id
    });
    if (qErr) throw qErr;

    // Optional: Slack notify (fire-and-forget)
    const hook = Deno.env.get("SLACK_WEBHOOK_URL");
    if (hook) {
      const textMsg =
        `🆕 New lead: ${lead.name || "n/a"} <${lead.email}> — ${lead.company || "n/a"} (${lead.role || "n/a"})\n` +
        `Source: ${lead.source || "n/a"} | UTM: ${lead.utm_source || "-"} / ${lead.utm_medium || "-"} / ${lead.utm_campaign || "-"}`;
      fetch(hook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textMsg })
      }).catch(() => {});
    }

    return new Response(JSON.stringify({ ok:true, id: ins.id }), {
      status: 200, headers: { "Content-Type":"application/json", ...headers }
    });

  } catch (e) {
    return new Response(JSON.stringify({ ok:false, error: String((e as any)?.message || e) }), {
      status: 400, headers: { "Content-Type":"application/json", ...headers }
    });
  }
});
