const safeTrim=(v:unknown)=>String(v??"").trim();

export type EmailCategory="system"|"billing"|"support"|"marketing";

export type SendEmailArgs={
  to:string;
  subject:string;
  html?:string;
  text?:string;
  category?:EmailCategory;

  // preferred internal names
  fromOverride?:string;
  replyToOverride?:string;

  // compatibility aliases
  from?:string;
  replyTo?:string;
};

export function getEmailConfig(category:EmailCategory){
  const fromSystem=safeTrim(Deno.env.get("EMAIL_FROM_SYSTEM")||"noreply@digitizerx.space");
  const fromBilling=safeTrim(Deno.env.get("EMAIL_FROM_BILLING")||"billing@digitizerx.space");
  const fromSupport=safeTrim(Deno.env.get("EMAIL_FROM_SUPPORT")||"contact@digitizerx.space");
  const fromMarketing=safeTrim(Deno.env.get("EMAIL_FROM_MARKETING")||"contact@digitizerx.space");
  const replyTo=safeTrim(Deno.env.get("EMAIL_REPLY_TO")||"contact@digitizerx.space");

  const from=
    category==="billing"
      ? fromBilling
      : category==="support"
      ? fromSupport
      : category==="marketing"
      ? fromMarketing
      : fromSystem;

  return{from,replyTo};
}

export async function sendEmailResend(args:SendEmailArgs){
  const apiKey=safeTrim(Deno.env.get("RESEND_API_KEY")||"");
  if(!apiKey) throw new Error("Missing RESEND_API_KEY");

  const to=safeTrim(args.to);
  const subject=safeTrim(args.subject);
  const html=safeTrim(args.html||"");
  const text=safeTrim(args.text||"");

  if(!to) throw new Error("Missing recipient email");
  if(!subject) throw new Error("Missing email subject");
  if(!html&&!text) throw new Error("Email requires html or text");

  const category=(args.category||"system") as EmailCategory;
  const cfg=getEmailConfig(category);

  const from=safeTrim(args.fromOverride||args.from)||cfg.from;
  const replyTo=safeTrim(args.replyToOverride||args.replyTo)||cfg.replyTo;

  const payload:{
    from:string;
    to:string;
    subject:string;
    html?:string;
    text?:string;
    reply_to?:string;
  }={
    from,
    to,
    subject,
  };

  if(html) payload.html=html;
  if(text) payload.text=text;
  if(replyTo) payload.reply_to=replyTo;

  const r=await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Authorization":`Bearer ${apiKey}`,
    },
    body:JSON.stringify(payload),
  });

  if(!r.ok){
    const txt=await r.text().catch(()=>"(no body)");
    throw new Error(`Resend failed: ${r.status} ${txt}`);
  }

  return await r.json().catch(()=>({ok:true}));
}

/* -------- shared branded helpers ---------- */
export function appUrl(){
  const v=safeTrim(
    Deno.env.get("APP_URL")
    ||Deno.env.get("DX_WEB_BASE_URL")
    ||"https://digitizerx.space"
  );
  return v.replace(/\/$/,"");
}

export function brandShell(title:string,bodyHtml:string){
  return`
  <div style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,system-ui,Segoe UI,Arial,sans-serif">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden">
      <div style="padding:18px 20px;background:linear-gradient(90deg,#1d4ed8,#2563eb);color:#ffffff">
        <div style="font-size:18px;font-weight:800;letter-spacing:.2px">DigitizerX</div>
        <div style="font-size:12px;opacity:.92;margin-top:4px">Pharma • GMP • 21 CFR Part 11</div>
      </div>

      <div style="padding:22px 20px">
        <div style="font-size:17px;font-weight:800;color:#0f172a;margin-bottom:10px">${title}</div>
        <div style="font-size:14px;line-height:1.65;color:#334155">${bodyHtml}</div>

        <div style="margin-top:18px;font-size:12px;color:#64748b;line-height:1.55">
          Need help? Reply to this email or contact
          <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Team DigitizerX</a>.
        </div>
      </div>

      <div style="padding:14px 20px;border-top:1px solid #e5e7eb;font-size:11px;color:#64748b;background:#fafafa">
        © ${new Date().getFullYear()} DigitizerX · Automated message ·
        <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
      </div>
    </div>
  </div>`;
}

export function btn(href:string,label:string){
  const u=safeTrim(href);
  const t=safeTrim(label);
  if(!u||!t) return"";

  return`
  <div style="margin:14px 0">
    <a href="${u}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:700">
      ${t}
    </a>
  </div>`;
}

export function textBlock(lines:string[]){
  return lines.map((v)=>safeTrim(v)).filter(Boolean).join("\n");
}

export function money(amountCents:unknown,currency:unknown){
  const a=Number(amountCents||0);
  const v=a/100;
  const c=safeTrim(currency).toUpperCase();
  return `${v.toFixed(2)} ${c}`.trim();
}