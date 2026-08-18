import React,{useEffect,useMemo,useRef,useState}from"react";
import toast from"react-hot-toast";
import{BadgeCheck,Search,RefreshCw,Plus,Send,Trash2,Pencil}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";

/** simple safe renderer for preview/local validation */
function render(tpl="",ctx={}){
  const src=String(tpl||"");
  if(!src) return"";

  return src.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,(_m,key)=>{
    const v=ctx?.[key];
    return v==null?"":String(v);
  });
}

const hasUnresolvedTemplateTags=(v="")=>{
  return /\{\{\s*#if|\{\{\s*\/if\s*\}\}|\{\{\s*else\s*\}\}/i.test(String(v||""));
};

/* helpers */
const cx=(...a)=>a.filter(Boolean).join(" ");
const safeTrim=(v)=>String(v??"").trim();
const safeEmail=(v)=>String(v??"").trim().toLowerCase();

const stripHtml=(html="")=>{
  return String(html||"")
    .replace(/<style[\s\S]*?<\/style>/gi," ")
    .replace(/<script[\s\S]*?<\/script>/gi," ")
    .replace(/<\/?[^>]+>/g," ")
    .replace(/\s+/g," ")
    .trim();
};

const previewSnippet=(row)=>{
  const t=safeTrim(row?.text_body)||stripHtml(row?.html)||"";
  return t.length>120?t.slice(0,120)+"…":t;
};

const isOptedOut=(lead)=>{
  return !!lead?.opted_out||!!lead?.unsubscribed_at;
};

async function publicUrl(bucket,path){
  try{
    const{data}=supabase.storage.from(bucket).getPublicUrl(path);
    return data?.publicUrl||"";
  }catch{
    return"";
  }
}

async function getSessionTokenSoft({retries=2,delayMs=250}={}){
  for(let i=0;i<=retries;i++){
    try{
      const{data:{session}={}}=await supabase.auth.getSession();
      const token=safeTrim(session?.access_token);
      if(token) return token;
    }catch{}
    if(i<retries) await new Promise((r)=>setTimeout(r,delayMs*(i+1)));
  }
  return"";
}

async function sendCampaignRequest({template_slug,to_email=null,vars=null,segment=null,lead_id=null,force=false,idempotency_salt="",timeoutMs=25000,signal}){
  const base=import.meta.env.VITE_SUPABASE_URL;
  const anon=import.meta.env.VITE_SUPABASE_ANON_KEY;

  if(!base||!anon) throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");

  const token=await getSessionTokenSoft({retries:3,delayMs:250});
  if(!token) throw new Error("No active session. Please login again and retry.");

  const payload={template_slug:safeTrim(template_slug)};
  if(!payload.template_slug) throw new Error("template_slug is required");

  if(to_email){
    payload.to_email=safeTrim(to_email);
    if(!payload.to_email) throw new Error("to_email is required");
  }
  if(lead_id) payload.lead_id=safeTrim(lead_id);
  if(vars&&typeof vars==="object") payload.vars=vars;
  if(segment&&typeof segment==="object") payload.segment=segment;
  if(force) payload.force=true;
  if(safeTrim(idempotency_salt)) payload.idempotency_salt=safeTrim(idempotency_salt);

  const controller=signal?null:new AbortController();
  const usedSignal=signal||controller?.signal;
  const t=controller?setTimeout(()=>controller.abort(),timeoutMs):null;

  const res=await fetch(`${base}/functions/v1/send-campaign`,{
    method:"POST",
    headers:{
      "content-type":"application/json",
      "apikey":anon,
      "authorization":`Bearer ${token}`
    },
    body:JSON.stringify(payload),
    signal:usedSignal
  }).finally(()=>{
    if(t) clearTimeout(t);
  });

  const txt=await res.text().catch(()=>"");
  let json={};
  try{
    json=txt?JSON.parse(txt):{};
  }catch{}

  if(!res.ok){
    throw new Error(json?.error||json?.message||txt||`HTTP ${res.status}`);
  }

  return json;
}

const wrapEmail=(innerHtml)=>(`
<div style="margin:0;padding:0;background:#f6f8fb">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f6f8fb;padding:24px 12px">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7edf5">

          <tr>
            <td style="background:linear-gradient(90deg,#1d4ed8,#2563eb);padding:18px 24px">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:middle">
                    <img src="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png" alt="DigitizerX" style="display:block;height:32px;width:auto" />
                    <div style="font-family:Inter,system-ui,Arial;color:#dbeafe;font-size:12px;margin-top:6px">
                      Pharma • GMP • 21 CFR Part 11
                    </div>
                  </td>
                  <td align="right" style="vertical-align:middle">
                    <a href="https://digitizerx.space" style="font-family:Inter,system-ui,Arial;color:#ffffff;text-decoration:none;font-size:12px;opacity:.95">digitizerx.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 26px;font-family:Inter,system-ui,Arial;color:#0f172a;line-height:1.68;font-size:15px">
              ${innerHtml}
            </td>
          </tr>

          <tr>
            <td style="padding:16px 24px;border-top:1px solid #eef2f7;font-family:Inter,system-ui,Arial;color:#6b7280;font-size:12px;line-height:1.55">
              <div>DigitizerX · contact@digitizerx.space</div>
              <div style="margin-top:6px">
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact us</a>
                <span style="margin:0 6px;color:#94a3b8">•</span>
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Read our blog</a>
              </div>
              <div style="margin-top:6px">
                <a href="{{unsubscribe_url}}" style="color:#2563eb;text-decoration:underline">Unsubscribe</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>
`);

const blank={
  slug:"",
  name:"",
  subject:"Your Part 11 Readiness Checklist",
  html:wrapEmail(`
    <p style="margin:0 0 14px">
      Dear Pharma Team,
    </p>

    <p style="margin:0 0 14px">
      Thank you for your interest in DigitizerX. As promised, here are the resources for your review.
    </p>

    <div style="margin:0 0 18px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#f8fbff">
      <div style="font-family:Inter,system-ui,Arial;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 10px">
        Included resources
      </div>
      <ul style="margin:0 0 0 18px;padding:0;color:#334155">
        <li style="margin:6px 0">
          <a href="{{checklist_url}}" style="color:#2563eb;text-decoration:underline">
            21 CFR Part 11 Checklist (PDF)
          </a>
        </li>
        <li style="margin:6px 0">
          <a href="{{label_csv_url}}" style="color:#2563eb;text-decoration:underline">
            GMP Label Pack Template (CSV)
          </a>
        </li>
        <li style="margin:6px 0">
          <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">
            Explore the DigitizerX Blog
          </a>
        </li>
        <li style="margin:6px 0">
          <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">
            Contact Team DigitizerX
          </a>
        </li>
      </ul>
    </div>

    <div style="margin:18px 0 20px">
      <a href="{{book_link}}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block;font-weight:700;font-family:Inter,system-ui,Arial">
        Book a walkthrough
      </a>
      <span style="margin-left:10px">
        <a href="{{company_url}}" style="color:#2563eb;text-decoration:underline;font-family:Inter,system-ui,Arial">
          Visit DigitizerX
        </a>
      </span>
    </div>

    <p style="margin:16px 0 2px"><strong>Regards,</strong></p>
    <p style="margin:0 0 2px">Team DigitizerX</p>
    <p style="margin:0 0 6px">
      <a href="https://digitizerx.space" style="color:#2563eb;text-decoration:underline">digitizerx.space</a>
      &nbsp;·&nbsp;
      <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact</a>
      &nbsp;·&nbsp;
      <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
    </p>
  `),
  text_body:
`Dear Pharma Team,

Thank you for your interest in DigitizerX. As promised, here are the resources for your review.

Included resources:
- 21 CFR Part 11 Checklist (PDF): {{checklist_url}}
- GMP Label Pack Template (CSV): {{label_csv_url}}
- Explore the DigitizerX Blog: https://digitizerx.space/blog
- Contact Team DigitizerX: https://app.digitizerx.space/contact

Book a walkthrough: {{book_link}}
Visit DigitizerX: {{company_url}}
Unsubscribe: {{unsubscribe_url}}

Regards,
Team DigitizerX
https://digitizerx.space`
};

const partnerIntroTemplate={
  slug:"partner-intro-consulting",
  name:"Consulting Partner Intro",
  subject:"Partner with DigitizerX - End-to-End Pharma Digitalization Solution",
  html:`<div style="margin:0;padding:0;background:#f6f8fb">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f6f8fb;padding:24px 12px">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7edf5">

          <tr>
            <td style="background:linear-gradient(90deg,#1d4ed8,#2563eb);padding:18px 24px">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:middle">
                    <img src="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png" alt="DigitizerX" style="display:block;height:32px;width:auto" />
                    <div style="font-family:Inter,system-ui,Arial;color:#dbeafe;font-size:12px;margin-top:6px">
                      Pharma • GMP • 21 CFR Part 11
                    </div>
                  </td>
                  <td align="right" style="vertical-align:middle">
                    <a href="https://digitizerx.space" style="font-family:Inter,system-ui,Arial;color:#ffffff;text-decoration:none;font-size:12px;opacity:.95">digitizerx.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 26px;font-family:Inter,system-ui,Arial;color:#0f172a;line-height:1.68;font-size:15px">
              <p style="margin:0 0 14px">
                Dear Pharma Team,
              </p>

              <p style="margin:0 0 14px">
                I hope you are doing well. I’m writing to introduce <strong>DigitizerX</strong> — an end-to-end process automation and digitalization platform built specifically for pharmaceutical operations. If your organization supports GMP implementation and FDA approval readiness, DigitizerX can help accelerate delivery while improving audit readiness and data integrity.
              </p>

              <div style="margin:16px 0 14px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#f8fbff">
                <div style="font-family:Inter,system-ui,Arial;font-size:16px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Why DigitizerX stands out
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:7px 0"><strong>Pharma-ready architecture:</strong> structured data model, scalable backend, operator-friendly UI</li>
                  <li style="margin:7px 0"><strong>Integration-ready:</strong> APIs + weighing scale connectivity to reduce manual transcription</li>
                  <li style="margin:7px 0"><strong>Compliance-first:</strong> audit trails, e-sign workflows, controls aligned to <strong>21 CFR Part 11</strong></li>
                  <li style="margin:7px 0"><strong>Validation support:</strong> documentation coverage for URS, IQ, OQ, PQ, and UAT</li>
                </ul>
              </div>

              <div style="margin:16px 0 14px">
                <div style="font-family:Inter,system-ui,Arial;font-size:16px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Comprehensive module coverage
                </div>

                <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:separate;border-spacing:0 8px">
                  <tr>
                    <td style="width:50%;vertical-align:top;padding-right:8px">
                      <div style="padding:12px 14px;border:1px solid #e7edf5;border-radius:12px;background:#ffffff">
                        <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                          <li style="margin:6px 0">Procurement</li>
                          <li style="margin:6px 0">Supply Chain &amp; Warehouse Management</li>
                          <li style="margin:6px 0">Sampling &amp; LIMS</li>
                          <li style="margin:6px 0">Dispensing</li>
                          <li style="margin:6px 0">MES / EBR (Manufacturing &amp; Packaging)</li>
                        </ul>
                      </div>
                    </td>
                    <td style="width:50%;vertical-align:top;padding-left:8px">
                      <div style="padding:12px 14px;border:1px solid #e7edf5;border-radius:12px;background:#ffffff">
                        <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                          <li style="margin:6px 0">Weighing scale integration</li>
                          <li style="margin:6px 0">Dispatch management</li>
                          <li style="margin:6px 0">Engineering &amp; maintenance</li>
                          <li style="margin:6px 0">HR &amp; training management</li>
                          <li style="margin:6px 0">Quality-ready reporting</li>
                        </ul>
                      </div>
                    </td>
                  </tr>
                </table>
              </div>

              <div style="margin:16px 0 14px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#f8fbff">
                <div style="font-family:Inter,system-ui,Arial;font-size:16px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  AI-powered capabilities
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:7px 0">Hands-free voice assistant for shop-floor operations</li>
                  <li style="margin:7px 0">Automated report generation and process flow outputs</li>
                  <li style="margin:7px 0">SOP-grounded Q&amp;A (RAG) trained on controlled documentation</li>
                </ul>
              </div>

              <div style="margin:16px 0 16px;padding:14px 16px;border-left:4px solid #2563eb;background:#eff6ff;border-radius:10px">
                <div style="font-family:Inter,system-ui,Arial;color:#0f172a;font-weight:700;margin-bottom:6px">
                  Suggested demo flow
                </div>
                <div style="color:#334155">
                  Weighing → Labels → QA Release
                </div>
              </div>

              <p style="margin:0 0 16px">
                We’d be happy to schedule a short demo to show how DigitizerX complements a GMP consulting engagement. If you prefer, share a suitable time window and our team will coordinate accordingly.
              </p>

              <div style="margin:18px 0 20px">
                <a href="{{book_link}}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block;font-weight:700;font-family:Inter,system-ui,Arial">
                  Book a quick demo
                </a>
                <span style="margin-left:10px">
                  <a href="{{company_url}}" style="color:#2563eb;text-decoration:underline;font-family:Inter,system-ui,Arial">
                    Visit DigitizerX
                  </a>
                </span>
              </div>

              <div style="margin:0 0 18px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#ffffff">
                <div style="font-family:Inter,system-ui,Arial;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Useful links
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:6px 0">
                    <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact Team DigitizerX</a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Explore the DigitizerX Blog</a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="{{checklist_url}}" style="color:#2563eb;text-decoration:underline">21 CFR Part 11 Checklist</a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="{{label_csv_url}}" style="color:#2563eb;text-decoration:underline">GMP Label Pack Template</a>
                  </li>
                </ul>
              </div>

              <p style="margin:16px 0 2px"><strong>Regards,</strong></p>
              <p style="margin:0 0 2px">Team DigitizerX</p>
              <p style="margin:0 0 6px">
                <a href="https://digitizerx.space/" style="color:#2563eb;text-decoration:underline">digitizerx.space</a>
                &nbsp;·&nbsp;
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact</a>
                &nbsp;·&nbsp;
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 24px;border-top:1px solid #eef2f7;font-family:Inter,system-ui,Arial;color:#6b7280;font-size:12px;line-height:1.55">
              <div>DigitizerX · contact@digitizerx.space</div>
              <div style="margin-top:6px">
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact us</a>
                <span style="margin:0 6px;color:#94a3b8">•</span>
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Read our blog</a>
              </div>
              <div style="margin-top:6px">
                <a href="{{unsubscribe_url}}" style="color:#2563eb;text-decoration:underline">Unsubscribe</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>`,
  text_body:`Dear Pharma Team,

I hope you are doing well. I’m writing to introduce DigitizerX — an end-to-end process automation and digitalization platform built specifically for pharmaceutical operations. If your organization supports GMP implementation and FDA approval readiness, DigitizerX can help accelerate delivery while improving audit readiness and data integrity.

Why DigitizerX stands out:
- Pharma-ready architecture
- Integration-ready APIs and weighing scale connectivity
- Compliance-first controls aligned to 21 CFR Part 11
- Validation support for URS, IQ, OQ, PQ, and UAT

Comprehensive coverage:
- Procurement
- Supply Chain & Warehouse Management
- Sampling & LIMS
- Dispensing
- MES / EBR
- Weighing scale integration
- Dispatch management
- Engineering & maintenance
- HR & training management
- Quality-ready reporting

AI-powered capabilities:
- Hands-free voice assistant
- Automated reports and process flow outputs
- SOP-grounded Q&A

Suggested demo flow:
Weighing → Labels → QA Release

Book a quick demo: {{book_link}}
Visit DigitizerX: {{company_url}}
Checklist: {{checklist_url}}
Label Pack: {{label_csv_url}}
Contact: https://app.digitizerx.space/contact
Blog: https://digitizerx.space/blog
Unsubscribe: {{unsubscribe_url}}

Regards,
Team DigitizerX`
};

const p11ChecklistDeliveryTemplate={
  slug:"p11-checklist-delivery",
  name:"P11 Checklist Delivery",
  subject:"Your Part 11 Readiness Checklist",
  html:`<div style="margin:0;padding:0;background:#f6f8fb">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f6f8fb;padding:24px 12px">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7edf5">

          <tr>
            <td style="background:linear-gradient(90deg,#1d4ed8,#2563eb);padding:18px 24px">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:middle">
                    <img src="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png" alt="DigitizerX" style="display:block;height:32px;width:auto" />
                    <div style="font-family:Inter,system-ui,Arial;color:#dbeafe;font-size:12px;margin-top:6px">
                      Pharma • GMP • 21 CFR Part 11
                    </div>
                  </td>
                  <td align="right" style="vertical-align:middle">
                    <a href="https://digitizerx.space" style="font-family:Inter,system-ui,Arial;color:#ffffff;text-decoration:none;font-size:12px;opacity:.95">digitizerx.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 26px;font-family:Inter,system-ui,Arial;color:#0f172a;line-height:1.68;font-size:15px">
              <p style="margin:0 0 14px">
                Dear Pharma Team,
              </p>

              <p style="margin:0 0 14px">
                Thank you for your interest in DigitizerX. As promised, here are the resources for your review.
              </p>

              <div style="margin:0 0 18px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#f8fbff">
                <div style="font-family:Inter,system-ui,Arial;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Included resources
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:6px 0">
                    <a href="{{checklist_url}}" style="color:#2563eb;text-decoration:underline">
                      21 CFR Part 11 Checklist (PDF)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="{{label_csv_url}}" style="color:#2563eb;text-decoration:underline">
                      GMP Label Pack Template (CSV)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">
                      Explore the DigitizerX Blog
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">
                      Contact Team DigitizerX
                    </a>
                  </li>
                </ul>
              </div>

              <p style="margin:0 0 16px">
                If helpful, we can also show you a short walkthrough of how DigitizerX supports traceability, process flow control, and audit readiness across pharmaceutical operations.
              </p>

              <div style="margin:18px 0 20px">
                <a href="{{book_link}}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block;font-weight:700;font-family:Inter,system-ui,Arial">
                  Book a walkthrough
                </a>
                <span style="margin-left:10px">
                  <a href="{{company_url}}" style="color:#2563eb;text-decoration:underline;font-family:Inter,system-ui,Arial">
                    Visit DigitizerX
                  </a>
                </span>
              </div>

              <p style="margin:16px 0 2px"><strong>Regards,</strong></p>
              <p style="margin:0 0 2px">Team DigitizerX</p>
              <p style="margin:0 0 6px">
                <a href="https://digitizerx.space" style="color:#2563eb;text-decoration:underline">digitizerx.space</a>
                &nbsp;·&nbsp;
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact</a>
                &nbsp;·&nbsp;
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 24px;border-top:1px solid #eef2f7;font-family:Inter,system-ui,Arial;color:#6b7280;font-size:12px;line-height:1.55">
              <div>DigitizerX · contact@digitizerx.space</div>
              <div style="margin-top:6px">
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact us</a>
                <span style="margin:0 6px;color:#94a3b8">•</span>
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Read our blog</a>
              </div>
              <div style="margin-top:6px">
                <a href="{{unsubscribe_url}}" style="color:#2563eb;text-decoration:underline">Unsubscribe</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>`,
  text_body:`Dear Pharma Team,

Thank you for your interest in DigitizerX. As promised, here are the resources for your review.

Included resources:
- 21 CFR Part 11 Checklist (PDF): {{checklist_url}}
- GMP Label Pack Template (CSV): {{label_csv_url}}
- Explore the DigitizerX Blog: https://digitizerx.space/blog
- Contact Team DigitizerX: https://app.digitizerx.space/contact

If helpful, we can also show you a short walkthrough of how DigitizerX supports traceability, process flow control, and audit readiness across pharmaceutical operations.

Book a walkthrough: {{book_link}}
Visit DigitizerX: {{company_url}}
Unsubscribe: {{unsubscribe_url}}

Regards,
Team DigitizerX
https://digitizerx.space`
};

const p11ChecklistFollowupTemplate={
  slug:"p11-checklist-followup",
  name:"P11 Checklist Follow-up",
  subject:"Quick start: your Part 11 checklist & tips",
  html:`<div style="margin:0;padding:0;background:#f6f8fb">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f6f8fb;padding:24px 12px">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7edf5">

          <tr>
            <td style="background:linear-gradient(90deg,#1d4ed8,#2563eb);padding:18px 24px">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:middle">
                    <img src="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png" alt="DigitizerX" style="display:block;height:32px;width:auto" />
                    <div style="font-family:Inter,system-ui,Arial;color:#dbeafe;font-size:12px;margin-top:6px">
                      Pharma • GMP • 21 CFR Part 11
                    </div>
                  </td>
                  <td align="right" style="vertical-align:middle">
                    <a href="https://digitizerx.space" style="font-family:Inter,system-ui,Arial;color:#ffffff;text-decoration:none;font-size:12px;opacity:.95">digitizerx.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 26px;font-family:Inter,system-ui,Arial;color:#0f172a;line-height:1.68;font-size:15px">
              <p style="margin:0 0 14px">
                Dear Pharma Team,
              </p>

              <p style="margin:0 0 14px">
                Thank you for connecting. I wanted to share a practical resource that may support your digital compliance and documentation journey in pharma.
              </p>

              <p style="margin:0 0 14px">
                At DigitizerX, we focus on GMP-aligned digitalization, process automation, and compliance-driven workflows including <strong>21 CFR Part 11</strong>, data integrity, and audit readiness.
              </p>

              <div style="margin:16px 0 16px;padding:14px 16px;border-left:4px solid #2563eb;background:#eff6ff;border-radius:10px">
                <div style="font-family:Inter,system-ui,Arial;color:#0f172a;font-weight:700;margin-bottom:6px">
                  Suggested walkthrough
                </div>
                <div style="color:#334155">
                  Weighing → Labels → QA Release
                </div>
              </div>

              <div style="margin:18px 0 20px">
                <a href="{{book_link}}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block;font-weight:700;font-family:Inter,system-ui,Arial">
                  Book a demo
                </a>
              </div>

              <div style="margin:0 0 18px;padding:16px;border:1px solid #e7edf5;border-radius:12px;background:#f8fbff">
                <div style="font-family:Inter,system-ui,Arial;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Helpful resources
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:6px 0">
                    <a href="{{checklist_url}}" style="color:#2563eb;text-decoration:underline">
                      21 CFR Part 11 Checklist (PDF)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="{{label_csv_url}}" style="color:#2563eb;text-decoration:underline">
                      GMP Label Pack (CSV)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">
                      Explore the DigitizerX Blog
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">
                      Contact Team DigitizerX
                    </a>
                  </li>
                </ul>
              </div>

              <p style="margin:0 0 16px">
                If you prefer, simply reply with a suitable time window and our team will coordinate accordingly.
              </p>

              <p style="margin:16px 0 2px"><strong>Regards,</strong></p>
              <p style="margin:0 0 2px">Team DigitizerX</p>
              <p style="margin:0 0 6px">
                <a href="https://digitizerx.space" style="color:#2563eb;text-decoration:underline">digitizerx.space</a>
                &nbsp;·&nbsp;
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact</a>
                &nbsp;·&nbsp;
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 24px;border-top:1px solid #eef2f7;font-family:Inter,system-ui,Arial;color:#6b7280;font-size:12px;line-height:1.55">
              <div>DigitizerX · contact@digitizerx.space</div>
              <div style="margin-top:6px">
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact us</a>
                <span style="margin:0 6px;color:#94a3b8">•</span>
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Read our blog</a>
              </div>
              <div style="margin-top:6px">
                <a href="{{unsubscribe_url}}" style="color:#2563eb;text-decoration:underline">Unsubscribe</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>`,
  text_body:`Dear Pharma Team,

Thank you for connecting. I wanted to share a practical resource that may support your digital compliance and documentation journey in pharma.

At DigitizerX, we focus on GMP-aligned digitalization, process automation, and compliance-driven workflows including 21 CFR Part 11, data integrity, and audit readiness.

Suggested walkthrough:
Weighing → Labels → QA Release

Helpful resources:
- 21 CFR Part 11 Checklist (PDF): {{checklist_url}}
- GMP Label Pack (CSV): {{label_csv_url}}
- Explore the DigitizerX Blog: https://digitizerx.space/blog
- Contact Team DigitizerX: https://app.digitizerx.space/contact

Book a demo: {{book_link}}

If you prefer, simply reply with a suitable time window and our team will coordinate accordingly.

Regards,
Team DigitizerX
https://digitizerx.space
Unsubscribe: {{unsubscribe_url}}`
};

const p11LinkedinFollowupTemplate={
  slug:"p11-linkedin-followup",
  name:"P11 LinkedIn Follow-up",
  subject:"Quick follow-up: Part 11 checklist + 3-min demo?",
  html:`<div style="margin:0;padding:0;background:#eef4fb">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#eef4fb;padding:28px 12px">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden">

          <tr>
            <td style="background:linear-gradient(90deg,#1d4ed8,#2563eb);padding:20px 24px">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:middle">
                    <img src="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png" alt="DigitizerX" style="display:block;height:34px;width:auto" />
                    <div style="font-family:Inter,Arial,system-ui,sans-serif;color:#dbeafe;font-size:12px;line-height:1.5;margin-top:6px">
                      Pharma Digitalization • GMP Workflows • 21 CFR Part 11
                    </div>
                  </td>
                  <td align="right" style="vertical-align:top">
                    <a href="https://digitizerx.space" style="font-family:Inter,Arial,system-ui,sans-serif;color:#ffffff;text-decoration:none;font-size:12px;opacity:.95">
                      digitizerx.space
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 28px 22px;font-family:Inter,Arial,system-ui,sans-serif;color:#0f172a;font-size:15px;line-height:1.7">

              <p style="margin:0 0 14px;font-size:15px;color:#0f172a">
                Dear Pharma Team,
              </p>

              <p style="margin:0 0 14px;color:#334155">
                Just following up regarding the <strong>21 CFR Part 11 readiness checklist</strong> we shared.
              </p>

              <p style="margin:0 0 18px;color:#334155">
                If useful, we can walk you through a short live demo showing how <strong>Weighing → Labeling → QA Release</strong> works inside DigitizerX and how it supports audit readiness, traceability, and data integrity across pharmaceutical operations.
              </p>

              <div style="margin:0 0 20px;padding:16px 18px;border:1px solid #dbeafe;border-radius:14px;background:#f8fbff">
                <div style="font-family:Inter,Arial,system-ui,sans-serif;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 8px">
                  What the walkthrough covers
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:6px 0">Real-time process flow visibility</li>
                  <li style="margin:6px 0">Labeling and traceability controls</li>
                  <li style="margin:6px 0">QA review readiness and digital compliance support</li>
                </ul>
              </div>

              <div style="margin:0 0 22px">
                <a href="{{book_link}}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700;font-family:Inter,Arial,system-ui,sans-serif">
                  Book a walkthrough
                </a>
                <span style="display:inline-block;width:10px"></span>
                <a href="https://digitizerx.space" style="display:inline-block;color:#2563eb;text-decoration:underline;font-family:Inter,Arial,system-ui,sans-serif;font-weight:600">
                  Visit DigitizerX
                </a>
              </div>

              <div style="margin:0 0 20px;padding:16px 18px;border:1px solid #e7edf5;border-radius:14px;background:#ffffff">
                <div style="font-family:Inter,Arial,system-ui,sans-serif;font-size:15px;font-weight:800;color:#0f172a;margin:0 0 10px">
                  Helpful resources
                </div>
                <ul style="margin:0 0 0 18px;padding:0;color:#334155">
                  <li style="margin:6px 0">
                    <a href="{{checklist_url}}" style="color:#2563eb;text-decoration:underline">
                      21 CFR Part 11 Checklist (PDF)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="{{label_csv_url}}" style="color:#2563eb;text-decoration:underline">
                      GMP Label Pack Template (CSV)
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">
                      Explore the DigitizerX Blog
                    </a>
                  </li>
                  <li style="margin:6px 0">
                    <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">
                      Contact Team DigitizerX
                    </a>
                  </li>
                </ul>
              </div>

              <div style="margin:0 0 18px;padding:14px 16px;border-left:4px solid #2563eb;background:#eff6ff;border-radius:10px">
                <div style="font-family:Inter,Arial,system-ui,sans-serif;color:#0f172a;font-weight:700;margin-bottom:6px">
                  Suggested demo flow
                </div>
                <div style="color:#334155">
                  Weighing → Labels → QA Release
                </div>
              </div>

              <p style="margin:0 0 16px;color:#334155">
                If you prefer, simply reply with a suitable time window and our team will coordinate accordingly.
              </p>

              <p style="margin:18px 0 2px;color:#0f172a"><strong>Regards,</strong></p>
              <p style="margin:0 0 2px;color:#334155">Team DigitizerX</p>
              <p style="margin:0;color:#334155">
                <a href="https://digitizerx.space" style="color:#2563eb;text-decoration:underline">digitizerx.space</a>
                &nbsp;·&nbsp;
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact</a>
                &nbsp;·&nbsp;
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Blog</a>
              </p>

            </td>
          </tr>

          <tr>
            <td style="padding:16px 24px;border-top:1px solid #eef2f7;font-family:Inter,Arial,system-ui,sans-serif;color:#6b7280;font-size:12px;line-height:1.6;background:#fbfdff">
              <div>DigitizerX · contact@digitizerx.space</div>
              <div style="margin-top:6px">
                <a href="https://app.digitizerx.space/contact" style="color:#2563eb;text-decoration:underline">Contact us</a>
                <span style="margin:0 6px;color:#94a3b8">•</span>
                <a href="https://digitizerx.space/blog" style="color:#2563eb;text-decoration:underline">Read our blog</a>
              </div>
              <div style="margin-top:6px">
                You’re receiving this because you engaged with DigitizerX.
                <a href="{{unsubscribe_url}}" style="color:#2563eb;text-decoration:underline">Unsubscribe</a>.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</div>`,
  text_body:`Dear Pharma Team,

Just following up regarding the 21 CFR Part 11 readiness checklist we shared.

If useful, we can walk you through a short live demo showing how Weighing → Labeling → QA Release works inside DigitizerX and how it supports audit readiness, traceability, and data integrity across pharmaceutical operations.

What the walkthrough covers:
- Real-time process flow visibility
- Labeling and traceability controls
- QA review readiness and digital compliance support

Book a walkthrough: {{book_link}}
Visit DigitizerX: https://digitizerx.space

Helpful resources:
- 21 CFR Part 11 Checklist (PDF): {{checklist_url}}
- GMP Label Pack Template (CSV): {{label_csv_url}}
- Explore the DigitizerX Blog: https://digitizerx.space/blog
- Contact Team DigitizerX: https://app.digitizerx.space/contact

Suggested demo flow:
Weighing → Labels → QA Release

If you prefer, simply reply with a suitable time window and our team will coordinate accordingly.

Regards,
Team DigitizerX
https://digitizerx.space

Unsubscribe: {{unsubscribe_url}}`
};

export default function TemplatesAdmin(){
  const[rows,setRows]=useState([]);
  const[loading,setLoading]=useState(true);
  const[editing,setEditing]=useState(null);
  const[q,setQ]=useState("");

  const[viewMode,setViewMode]=useState("design");
  const[testModal,setTestModal]=useState(null);
  const[segmentModal,setSegmentModal]=useState(null);

  const[previewCtx,setPreviewCtx]=useState({
    name:"",
    first_name:"",
    company:"",
    checklist_url:"https://digitizerx.space/blog-list",
    label_csv_url:"https://digitizerx.space/blog-list#labelpack",
    book_link:"https://digitizerx.space/services",
    company_url:"https://digitizerx.space",
    unsubscribe_url:"",
    logo_url:"https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png"
  });

  const abortRef=useRef(null);

  useEffect(()=>{
    (async()=>{
      const pdf=await publicUrl("marketing","DigitizerX-Part11-Checklist.pdf");
      const csv=await publicUrl("marketing","DigitizerX-GMP-LabelPack-Schema.csv");
      setPreviewCtx((v)=>({
        ...v,
        checklist_url:pdf||v.checklist_url,
        label_csv_url:csv||v.label_csv_url
      }));
    })();
  },[]);

  const fetchRows=async()=>{
    setLoading(true);
    try{
      const{data,error}=await supabase
        .from("marketing_templates")
        .select("*")
        .order("updated_at",{ascending:false});

      if(error){
        console.warn("[TemplatesAdmin] marketing_templates select error:",error);
        toast.error(error.message||"Failed to load templates");
        setRows([]);
      }else{
        setRows(data||[]);
      }
    }catch(e){
      console.warn("[TemplatesAdmin] fetch exception:",e);
      toast.error("Failed to load templates");
      setRows([]);
    }
    setLoading(false);
  };

  useEffect(()=>{
    fetchRows();
  },[]);

  const filtered=useMemo(()=>{
    const s=q.trim().toLowerCase();
    if(!s) return rows;
    return rows.filter((r)=>`${r.slug} ${r.name||""} ${r.subject||""}`.toLowerCase().includes(s));
  },[rows,q]);

  const openEditor=(tpl)=>{
    setViewMode("design");
    setEditing({...tpl});
  };

  const onNew=()=>{
    openEditor(blank);
  };

  const onNewPartnerIntro=()=>{
    openEditor(partnerIntroTemplate);
  };

  const onNewChecklistDelivery=()=>{
    openEditor(p11ChecklistDeliveryTemplate);
  };

  const onNewChecklistFollowup=()=>{
    openEditor(p11ChecklistFollowupTemplate);
  };

  const onNewP11Followup=()=>{
    openEditor(p11LinkedinFollowupTemplate);
  };

  const updateEditing=(field,value)=>{
    setEditing((v)=>({
      ...v,
      [field]:value
    }));
  };

  const onSave=async(e)=>{
    e.preventDefault();

    const payload={
      slug:safeTrim(editing?.slug),
      name:safeTrim(editing?.name),
      subject:safeTrim(editing?.subject),
      html:String(editing?.html||""),
      text_body:String(editing?.text_body||"")
    };

    if(!payload.slug||!payload.name||!payload.subject){
      toast.error("Slug, Name, and Subject are required.");
      return;
    }

    if(hasUnresolvedTemplateTags(payload.html)||hasUnresolvedTemplateTags(payload.text_body)){
      toast.error("Template still contains {{#if}} / {{else}} / {{/if}} blocks. Remove them before saving.");
      return;
    }

    const p=(async()=>{
      if(editing?.id){
        const{error}=await supabase.from("marketing_templates").update(payload).eq("id",editing.id);
        if(error) throw error;
      }else{
        const{error}=await supabase.from("marketing_templates").insert(payload);
        if(error) throw error;
      }
      setEditing(null);
      await fetchRows();
    })();

    toast.promise(p,{
      loading:"Saving…",
      success:"Saved",
      error:(err)=>err?.message||String(err)
    });

    await p.catch(()=>{});
  };

  const onDelete=async(row)=>{
    const ok=window.confirm(`Delete template "${row.slug}"?`);
    if(!ok) return;

    const p=(async()=>{
      const{error}=await supabase.from("marketing_templates").delete().eq("id",row.id);
      if(error) throw error;
      await fetchRows();
    })();

    toast.promise(p,{
      loading:"Deleting…",
      success:"Deleted",
      error:(err)=>err?.message||String(err)
    });

    await p.catch(()=>{});
  };

  const openSendTest=(row)=>{
    setTestModal({
      tpl:row,
      to_email:"",
      vars:{
        name:previewCtx.name||"Ava Patel",
        first_name:previewCtx.first_name||"Ava",
        company:previewCtx.company||"Acme Pharma Consulting",
        checklist_url:previewCtx.checklist_url||"",
        label_csv_url:previewCtx.label_csv_url||"",
        book_link:previewCtx.book_link||"https://digitizerx.space/services",
        company_url:previewCtx.company_url||"https://digitizerx.space",
        unsubscribe_url:previewCtx.unsubscribe_url||"",
        logo_url:previewCtx.logo_url||""
      }
    });
  };

  const sendTestNow=async()=>{
    if(!testModal?.tpl?.slug){
      toast.error("Template missing");
      return;
    }
    const to=safeTrim(testModal.to_email);
    if(!to){
      toast.error("Enter a recipient email");
      return;
    }

    try{
      abortRef.current?.abort?.();
    }catch{}
    abortRef.current=new AbortController();

    const p=sendCampaignRequest({
      template_slug:testModal.tpl.slug,
      to_email:to,
      vars:testModal.vars||{},
      timeoutMs:25000,
      signal:abortRef.current.signal
    });

    toast.promise(p,{
      loading:"Queueing + sending…",
      success:(r)=>{
        const key=safeTrim(r?.idempotency_key||r?.key||r?.request_id);
        setTestModal(null);
        return key?`Queued • key: ${key}`:"Queued. Sending now…";
      },
      error:(err)=>String(err?.message||err)
    });

    await p.catch(()=>{});
  };

  const fetchLeads=async({includeOptedOut=false}={})=>{
    try{
      let query=supabase
        .from("leads")
        .select([
          "id",
          "name",
          "first_name",
          "email",
          "company",
          "role",
          "challenge",
          "source",
          "created_at",
          "utm_source",
          "utm_medium",
          "utm_campaign",
          "opted_out",
          "unsubscribe_token",
          "unsubscribed_at",
          "status",
          "last_template_slug",
          "last_sent_at",
          "last_email_idempotency_key",
          "last_email_status",
          "last_email_sent_at",
          "last_email_error",
          "last_email_template_slug"
        ].join(","))
        .order("created_at",{ascending:false})
        .limit(300);

      if(!includeOptedOut){
        query=query.eq("opted_out",false).is("unsubscribed_at",null);
      }

      const{data,error}=await query;
      if(error) throw error;

      return (data||[])
        .filter((r)=>safeTrim(r?.email))
        .map((r)=>({
          id:r.id,
          email:safeEmail(r.email),
          name:safeTrim(r.name||r.first_name||""),
          first_name:safeTrim(r.first_name||""),
          company:safeTrim(r.company),
          role:safeTrim(r.role),
          challenge:safeTrim(r.challenge),
          source:safeTrim(r.source),
          utm_source:safeTrim(r.utm_source),
          utm_medium:safeTrim(r.utm_medium),
          utm_campaign:safeTrim(r.utm_campaign),
          created_at:r.created_at,
          opted_out:!!r.opted_out,
          unsubscribe_token:r.unsubscribe_token,
          unsubscribed_at:r.unsubscribed_at,
          status:r.status||"",
          last_template_slug:r.last_template_slug||"",
          last_sent_at:r.last_sent_at||null,
          last_email_idempotency_key:r.last_email_idempotency_key||"",
          last_email_status:r.last_email_status||"",
          last_email_sent_at:r.last_email_sent_at||null,
          last_email_error:r.last_email_error||"",
          last_email_template_slug:r.last_email_template_slug||""
        }));
    }catch(e){
      console.warn("[TemplatesAdmin] fetchLeads error:",e);
      throw e;
    }
  };

  const openSendSegmentModal=async(row)=>{
    setSegmentModal({
      tpl:row,
      leads:[],
      selected:{},
      q:"",
      includeOptedOut:false,
      quick:"all",
      loading:true,
      sending:false,
      error:""
    });

    try{
      const leads=await fetchLeads({includeOptedOut:false});
      setSegmentModal((v)=>({
        ...v,
        leads,
        loading:false
      }));
    }catch(e){
      setSegmentModal((v)=>({
        ...v,
        loading:false,
        error:e?.message||String(e)
      }));
      toast.error(e?.message||"Failed to load leads");
    }
  };

  const reloadLeadsInModal=async(includeOptedOut)=>{
    setSegmentModal((v)=>({
      ...v,
      loading:true,
      error:"",
      includeOptedOut:!!includeOptedOut,
      selected:{}
    }));
    try{
      const leads=await fetchLeads({includeOptedOut:!!includeOptedOut});
      setSegmentModal((v)=>({...v,leads,loading:false}));
    }catch(e){
      setSegmentModal((v)=>({...v,loading:false,error:e?.message||String(e)}));
      toast.error(e?.message||"Failed to load leads");
    }
  };

  const toggleLead=(lead)=>{
    const id=safeTrim(lead?.id);
    if(!id) return;
    if(isOptedOut(lead)) return;

    setSegmentModal((v)=>({
      ...v,
      selected:{
        ...v.selected,
        [id]:!v.selected?.[id]
      }
    }));
  };

  const setAllVisible=(visibleLeadIds=[],checked,leadById)=>{
    setSegmentModal((v)=>{
      const next={...v.selected};
      visibleLeadIds.forEach((id)=>{
        const lead=leadById?.get?.(id);
        if(!id) return;
        if(lead&&isOptedOut(lead)) return;
        next[id]=checked;
      });
      return {...v,selected:next};
    });
  };

  const selectFailedVisible=(visibleLeadIds=[],leadById)=>{
    setSegmentModal((v)=>{
      const next={...v.selected};
      visibleLeadIds.forEach((id)=>{
        const lead=leadById?.get?.(id);
        if(!id||!lead) return;
        if(isOptedOut(lead)) return;
        const st=safeTrim(lead.last_email_status).toLowerCase();
        if(st==="failed"||st==="error") next[id]=true;
      });
      return {...v,selected:next};
    });
  };

  const writebackLead=async(leadId,patch)=>{
    const id=safeTrim(leadId);
    if(!id) return;

    const{error}=await supabase
      .from("leads")
      .update(patch)
      .eq("id",id);

    if(error) throw error;
  };

  const sendSelectedLeads=async()=>{
    if(!segmentModal?.tpl?.slug){
      toast.error("Template missing");
      return;
    }

    const selectedLeadIds=Object.entries(segmentModal.selected||{})
      .filter(([,on])=>!!on)
      .map(([id])=>id);

    if(!selectedLeadIds.length){
      toast.error("Select at least 1 eligible lead");
      return;
    }

    try{
      abortRef.current?.abort?.();
    }catch{}
    abortRef.current=new AbortController();

    setSegmentModal((v)=>({...v,sending:true}));

    const leadById=new Map((segmentModal.leads||[]).map((l)=>[safeTrim(l.id),l]));
    const limit=3;
    let ok=0;
    let fail=0;

    const wrap=(p)=>{
      let settled=false;
      const w=p.finally(()=>{
        settled=true;
      });
      w.settledGetter=()=>settled;
      return w;
    };

    const tasks=selectedLeadIds.map((leadId)=>async()=>{
      const lead=leadById.get(safeTrim(leadId))||null;
      if(!lead) throw new Error("Lead not found");
      if(isOptedOut(lead)) throw new Error("Lead opted out");

      const to=safeEmail(lead.email);
      if(!to) throw new Error("Lead email missing");

      const vars={
        ...((previewCtx&&typeof previewCtx==="object")?previewCtx:{}),
        name:lead?.name||"",
        first_name:lead?.first_name||"",
        company:lead?.company||"",
        role:lead?.role||"",
        utm_source:lead?.utm_source||"",
        utm_medium:lead?.utm_medium||"",
        utm_campaign:lead?.utm_campaign||"",
        checklist_url:previewCtx.checklist_url||"",
        label_csv_url:previewCtx.label_csv_url||"",
        book_link:previewCtx.book_link||"https://digitizerx.space/services",
        company_url:previewCtx.company_url||"https://digitizerx.space",
        unsubscribe_url:previewCtx.unsubscribe_url||"",
        logo_url:previewCtx.logo_url||""
      };

      const startedAt=new Date().toISOString();

      try{
        const r=await sendCampaignRequest({
          template_slug:segmentModal.tpl.slug,
          to_email:to,
          lead_id:lead.id,
          vars,
          timeoutMs:30000,
          signal:abortRef.current.signal
        });

        console.log("[TemplatesAdmin] sendCampaignRequest ok:",{
          to,
          lead_id:lead.id,
          slug:segmentModal.tpl.slug,
          response:r
        });

        const key=safeTrim(r?.idempotency_key||"");

        await writebackLead(lead.id,{
          last_template_slug:segmentModal.tpl.slug,
          last_sent_at:startedAt,
          last_email_sent_at:startedAt,
          last_email_idempotency_key:key||lead.last_email_idempotency_key||"",
          last_email_status:"queued",
          last_email_error:null,
          last_email_template_slug:segmentModal.tpl.slug
        });

        ok+=1;
        return r;
      }catch(e){
        const msg=String(e?.message||e);

        try{
          await writebackLead(lead.id,{
            last_template_slug:segmentModal.tpl.slug,
            last_sent_at:startedAt,
            last_email_sent_at:startedAt,
            last_email_status:"failed",
            last_email_error:msg,
            last_email_template_slug:segmentModal.tpl.slug
          });
        }catch{}

        fail+=1;
        throw e;
      }
    });

    const poolRun=async()=>{
      const pool=[];
      let firstErr=null;

      for(const task of tasks){
        const w=wrap(
          task().catch((e)=>{
            console.warn("[TemplatesAdmin] bulk send error:",e);
            if(!firstErr) firstErr=e;
            throw e;
          })
        );
        pool.push(w);

        if(pool.length>=limit){
          try{
            await Promise.race(pool);
          }catch{}
          for(let i=pool.length-1;i>=0;i--){
            if(pool[i].settledGetter()) pool.splice(i,1);
          }
        }
      }

      await Promise.allSettled(pool);

      if(ok===0&&fail>0&&firstErr) throw firstErr;
    };

    const p=poolRun();

    toast.promise(p,{
      loading:`Sending ${selectedLeadIds.length} emails…`,
      success:()=>`Done. Sent: ${ok} • Failed: ${fail}`,
      error:(err)=>err?.message||`Done. Sent: ${ok} • Failed: ${fail}`
    });

    await p.finally(async()=>{
      const includeOptedOut=!!segmentModal?.includeOptedOut;
      try{
        const leads=await fetchLeads({includeOptedOut});
        setSegmentModal((v)=>({...v,leads,sending:false}));
      }catch{
        setSegmentModal((v)=>({...v,sending:false}));
      }
    });
  };

  const previewHtml=useMemo(()=>{
    return render(editing?.html||"",previewCtx);
  },[editing?.html,previewCtx]);

  const previewText=useMemo(()=>{
    return render(editing?.text_body||"",previewCtx);
  },[editing?.text_body,previewCtx]);

  const testPreviewHtml=useMemo(()=>{
    if(!testModal?.tpl?.html) return"";
    return render(testModal.tpl.html,testModal.vars||{});
  },[testModal]);

  const segmentPreviewHtml=useMemo(()=>{
    if(!segmentModal?.tpl?.html) return"";
    return render(segmentModal.tpl.html,previewCtx);
  },[segmentModal?.tpl?.html,previewCtx]);

  return(
    <div className="min-h-[calc(100vh-2rem)] bg-gradient-to-b from-blue-700 to-blue-900 text-white rounded-2xl overflow-hidden border border-white/10">
      <header className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
          <BadgeCheck className="w-6 h-6"/> Templates Admin
        </h1>
        <p className="text-white/80 mt-1">Create, preview, and send marketing templates (internal/admin)</p>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <div className="rounded-2xl bg-white text-slate-900 shadow border border-slate-200 overflow-hidden">
          <div className="p-4 border-b">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 text-slate-400" size={18}/>
                <input
                  value={q}
                  onChange={(e)=>setQ(e.target.value)}
                  placeholder="Search by slug/name/subject…"
                  className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onNew}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  <Plus size={16}/> New Template
                </button>

                <button
                  type="button"
                  onClick={onNewPartnerIntro}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  <Plus size={16}/> Partner Intro
                </button>

                <button
                  type="button"
                  onClick={onNewChecklistDelivery}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-500"
                >
                  <Plus size={16}/> Checklist Delivery
                </button>

                <button
                  type="button"
                  onClick={onNewChecklistFollowup}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus size={16}/> Checklist Follow-up
                </button>

                <button
                  type="button"
                  onClick={onNewP11Followup}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  <Plus size={16}/> LinkedIn Follow-up
                </button>

                <button
                  type="button"
                  onClick={fetchRows}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50"
                >
                  <RefreshCw size={16}/> Refresh
                </button>
              </div>
            </div>

            <div className="mt-3 grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600">Checklist URL (preview)</label>
                <input
                  value={previewCtx.checklist_url}
                  onChange={(e)=>setPreviewCtx((v)=>({...v,checklist_url:e.target.value}))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Label CSV URL (preview)</label>
                <input
                  value={previewCtx.label_csv_url}
                  onChange={(e)=>setPreviewCtx((v)=>({...v,label_csv_url:e.target.value}))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50">
                  <tr className="text-left">
                    <th className="px-3 py-2">Slug</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2 hidden lg:table-cell">Preview</th>
                    <th className="px-3 py-2">Updated</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading?(
                    <tr><td colSpan={6} className="px-3 py-4 text-slate-500">Loading…</td></tr>
                  ):filtered.map((r)=>(
                    <tr key={r.id} className="border-t">
                      <td className="px-3 py-2 font-mono text-xs">{r.slug}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2">{r.subject}</td>
                      <td className="px-3 py-2 hidden lg:table-cell text-slate-600">{previewSnippet(r)}</td>
                      <td className="px-3 py-2">{r.updated_at?new Date(r.updated_at).toLocaleString():"—"}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={()=>openEditor(r)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 text-amber-700 hover:bg-amber-500/25"
                            title="Edit"
                          >
                            <Pencil size={14}/> Edit
                          </button>

                          <button
                            type="button"
                            onClick={()=>openSendTest(r)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25"
                            title="Send test email"
                          >
                            <Send size={14}/> Send test
                          </button>

                          <button
                            type="button"
                            onClick={()=>openSendSegmentModal(r)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500"
                            title="Pick leads + send"
                          >
                            <Send size={14}/> Send segment
                          </button>

                          <button
                            type="button"
                            onClick={()=>onDelete(r)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/15 text-rose-700 hover:bg-rose-500/25"
                            title="Delete"
                          >
                            <Trash2 size={14}/> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!loading&&!filtered.length&&(
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">No templates.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="text-xs text-slate-500 mt-3">
              Variables: <code>{"{name, first_name, company, checklist_url, label_csv_url, book_link, company_url, unsubscribe_url, logo_url}"}</code>
            </div>
          </div>
        </div>
      </main>

      {editing?(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-6xl rounded-2xl bg-white text-slate-900 shadow overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div>
                <div className="font-semibold">{editing.id?"Edit Template":"New Template"}</div>
                <div className="text-xs text-slate-500">Preview uses dummy data (safe)</div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-1 rounded-lg border p-1 bg-slate-50">
                  <button
                    type="button"
                    onClick={()=>setViewMode("design")}
                    className={cx("px-3 py-1.5 text-xs rounded-md",viewMode==="design"?"bg-white shadow":"text-slate-600 hover:bg-white")}
                  >
                    Design
                  </button>
                  <button
                    type="button"
                    onClick={()=>setViewMode("html")}
                    className={cx("px-3 py-1.5 text-xs rounded-md",viewMode==="html"?"bg-white shadow":"text-slate-600 hover:bg-white")}
                  >
                    HTML
                  </button>
                </div>

                <button type="button" onClick={()=>setEditing(null)} className="text-slate-500 hover:text-slate-700">✕</button>
              </div>
            </div>

            <form onSubmit={onSave} className="p-5 grid lg:grid-cols-2 gap-4 overflow-y-auto">
              <div className="space-y-3">
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Slug</label>
                    <input
                      name="slug"
                      value={editing.slug||""}
                      onChange={(e)=>updateEditing("slug",e.target.value)}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Name</label>
                    <input
                      name="name"
                      value={editing.name||""}
                      onChange={(e)=>updateEditing("name",e.target.value)}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium">Subject</label>
                  <input
                    name="subject"
                    value={editing.subject||""}
                    onChange={(e)=>updateEditing("subject",e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </div>

                {viewMode==="design"&&(
                  <div>
                    <label className="text-sm font-medium">Text body (human readable)</label>
                    <textarea
                      name="text_body"
                      value={editing.text_body||""}
                      onChange={(e)=>updateEditing("text_body",e.target.value)}
                      rows={12}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                      placeholder="Plain text version for inbox previews / non-HTML clients"
                    />
                    <div className="text-[11px] text-slate-500 mt-1">
                      Tip: keep it short and readable; links as full URLs.
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button type="button" onClick={()=>setEditing(null)} className="px-4 py-2 rounded-lg border hover:bg-slate-50">Cancel</button>
                  <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500">Save</button>
                </div>
              </div>

              <div className="min-h-0 flex flex-col gap-3">
                {viewMode==="html"&&(
                  <div>
                    <label className="text-sm font-medium">HTML body</label>
                    <textarea
                      name="html"
                      value={editing.html||""}
                      onChange={(e)=>updateEditing("html",e.target.value)}
                      rows={16}
                      className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                    />
                    <div className="text-[11px] text-slate-500 mt-1">
                      Email-safe: prefer table layout + inline styles (no external CSS).
                    </div>
                  </div>
                )}

                {viewMode==="design"&&(
                  <input type="hidden" name="html" value={editing.html||""} readOnly/>
                )}

                <div className="grid gap-3">
                  <div className="border rounded-lg p-3 min-h-0 flex-1 overflow-y-auto">
                    <div className="text-xs text-slate-500 mb-2 sticky top-0 bg-white/90">HTML preview</div>
                    <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html:previewHtml}}/>
                  </div>

                  <div className="border rounded-lg p-3 bg-slate-50">
                    <div className="text-xs text-slate-500 mb-2">Text preview</div>
                    <pre className="whitespace-pre-wrap text-xs text-slate-700 font-sans">{previewText}</pre>
                  </div>

                  {hasUnresolvedTemplateTags(editing.html)||hasUnresolvedTemplateTags(editing.text_body)?(
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      This template still contains conditional tags like {`{{#if}}`} / {`{{else}}`} / {`{{/if}}`}. Remove them before saving.
                    </div>
                  ):null}
                </div>
              </div>
            </form>
          </div>
        </div>
      ):null}

      {testModal?(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-5xl rounded-2xl bg-white text-slate-900 shadow overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div>
                <div className="font-semibold">Send test</div>
                <div className="text-xs text-slate-500">{testModal?.tpl?.name||testModal?.tpl?.slug}</div>
              </div>
              <button type="button" onClick={()=>setTestModal(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>

            <div className="p-5 grid lg:grid-cols-2 gap-4 overflow-y-auto">
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium">Send to (email)</label>
                  <input
                    value={testModal.to_email}
                    onChange={(e)=>setTestModal((v)=>({...v,to_email:e.target.value}))}
                    placeholder="you@company.com"
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Name</label>
                    <input
                      value={testModal.vars?.name||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,name:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Company</label>
                    <input
                      value={testModal.vars?.company||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,company:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Book link</label>
                    <input
                      value={testModal.vars?.book_link||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,book_link:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                      placeholder="https://digitizerx.space/services"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Company URL</label>
                    <input
                      value={testModal.vars?.company_url||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,company_url:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                      placeholder="https://digitizerx.space"
                    />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Checklist URL</label>
                    <input
                      value={testModal.vars?.checklist_url||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,checklist_url:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Label CSV URL</label>
                    <input
                      value={testModal.vars?.label_csv_url||""}
                      onChange={(e)=>setTestModal((v)=>({...v,vars:{...v.vars,label_csv_url:e.target.value}}))}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button type="button" onClick={()=>setTestModal(null)} className="px-4 py-2 rounded-lg border hover:bg-slate-50">Cancel</button>
                  <button type="button" onClick={sendTestNow} className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 inline-flex items-center gap-2">
                    <Send size={16}/> Send test
                  </button>
                </div>

                <div className="text-[11px] text-slate-500">
                  This queues via <code>/functions/v1/send-campaign</code> using your logged-in JWT.
                </div>
              </div>

              <div className="min-h-0 flex flex-col gap-3">
                <div className="border rounded-lg p-3 min-h-0 flex-1 overflow-y-auto">
                  <div className="text-xs text-slate-500 mb-2 sticky top-0 bg-white/90">Preview</div>
                  <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html:testPreviewHtml}}/>
                </div>
              </div>
            </div>
          </div>
        </div>
      ):null}

      {segmentModal?(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-5xl rounded-2xl bg-white text-slate-900 shadow overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div>
                <div className="font-semibold">Send to leads</div>
                <div className="text-xs text-slate-500">Template: {segmentModal?.tpl?.name||segmentModal?.tpl?.slug}</div>
              </div>
              <button type="button" onClick={()=>setSegmentModal(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>

            <div className="p-5 grid lg:grid-cols-2 gap-4 overflow-y-auto">
              <div className="space-y-3">
                {segmentModal.loading?(
                  <div className="text-sm text-slate-500">Loading leads…</div>
                ):segmentModal.error?(
                  <div className="text-sm text-rose-600">{segmentModal.error}</div>
                ):(
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        value={segmentModal.q}
                        onChange={(e)=>setSegmentModal((v)=>({...v,q:e.target.value}))}
                        placeholder="Search leads by email/name/company/source/challenge…"
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={!!segmentModal.includeOptedOut}
                          onChange={(e)=>reloadLeadsInModal(e.target.checked)}
                        />
                        Include opted-out (view-only; sending still blocked)
                      </label>

                      <div className="flex items-center gap-1">
                        {[
                          ["all","All"],
                          ["new","New"],
                          ["not_sent","Not sent"],
                          ["failed","Failed"],
                          ["sent","Sent"]
                        ].map(([k,label])=>(
                          <button
                            key={k}
                            type="button"
                            onClick={()=>setSegmentModal((v)=>({...v,quick:k}))}
                            className={cx(
                              "px-2 py-1 rounded-lg text-xs border",
                              segmentModal.quick===k?"bg-slate-900 text-white border-slate-900":"hover:bg-slate-50"
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(()=>{
                      const s=(segmentModal.q||"").trim().toLowerCase();
                      const quick=segmentModal.quick||"all";

                      const list=(segmentModal.leads||[]).filter((l)=>{
                        if(!l) return false;

                        const st=safeTrim(l.last_email_status).toLowerCase();
                        const hasSent=!!l.last_sent_at||!!l.last_email_sent_at||!!st;
                        const isFailed=(st==="failed"||st==="error");
                        const isSent=(st==="queued"||st==="sent"||st==="delivered"||hasSent)&&!isFailed;

                        if(quick==="new"){
                          if(safeTrim(l.status).toLowerCase()!=="new") return false;
                        }else if(quick==="not_sent"){
                          if(hasSent) return false;
                        }else if(quick==="failed"){
                          if(!isFailed) return false;
                        }else if(quick==="sent"){
                          if(!isSent) return false;
                        }

                        if(!s) return true;
                        return `${l.email} ${l.name||""} ${l.company||""} ${l.source||""} ${l.challenge||""}`.toLowerCase().includes(s);
                      });

                      const leadById=new Map(list.map((l)=>[safeTrim(l.id),l]));
                      const visibleLeadIds=list.map((l)=>safeTrim(l.id)).filter(Boolean);

                      const selectedIds=Object.entries(segmentModal.selected||{}).filter(([,on])=>!!on).map(([id])=>id);
                      const selectedCount=selectedIds.length;

                      const eligibleVisible=list.filter((l)=>!isOptedOut(l)).length;
                      const eligibleSelected=selectedIds.filter((id)=>{
                        const l=leadById.get(id);
                        return l&&!isOptedOut(l);
                      }).length;

                      return(
                        <>
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <div>Visible: {list.length} · Eligible: {eligibleVisible}</div>
                            <div>Selected: {eligibleSelected} (raw {selectedCount})</div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={()=>setAllVisible(visibleLeadIds,true,leadById)}
                              className="px-3 py-1.5 rounded-lg border text-xs hover:bg-slate-50"
                            >
                              Select visible
                            </button>
                            <button
                              type="button"
                              onClick={()=>setAllVisible(visibleLeadIds,false,leadById)}
                              className="px-3 py-1.5 rounded-lg border text-xs hover:bg-slate-50"
                            >
                              Clear visible
                            </button>
                            <button
                              type="button"
                              onClick={()=>selectFailedVisible(visibleLeadIds,leadById)}
                              className="px-3 py-1.5 rounded-lg border text-xs hover:bg-slate-50"
                              title="Select only visible leads with last_email_status=failed"
                            >
                              Select failed
                            </button>
                          </div>

                          <div className="border rounded-lg overflow-hidden">
                            <div className="max-h-[46vh] overflow-y-auto">
                              {list.map((l)=>{
                                const disabled=isOptedOut(l);
                                const id=safeTrim(l.id);
                                const st=safeTrim(l.last_email_status);
                                const lastAt=l.last_email_sent_at||l.last_sent_at||"";
                                return(
                                  <label
                                    key={id||l.email}
                                    className={cx(
                                      "flex items-start gap-3 px-3 py-2 border-b last:border-b-0",
                                      disabled?"opacity-60":"cursor-pointer hover:bg-slate-50"
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={disabled}
                                      checked={!!segmentModal.selected?.[id]}
                                      onChange={()=>toggleLead(l)}
                                      className="mt-1"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="text-sm font-medium truncate">{l.email}</div>
                                        <div className="text-[11px] text-slate-500">
                                          {lastAt?new Date(lastAt).toLocaleString():""}
                                        </div>
                                      </div>

                                      <div className="text-xs text-slate-600 truncate">
                                        {(l.name||"—")} · {(l.company||"—")}
                                        {l.utm_source?` · ${l.utm_source}`:""}
                                      </div>

                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                        {disabled?(
                                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                            opted-out
                                          </span>
                                        ):null}
                                        {st?(
                                          <span className={cx(
                                            "px-2 py-0.5 rounded-full",
                                            st.toLowerCase()==="failed"||st.toLowerCase()==="error"
                                              ?"bg-rose-100 text-rose-700"
                                              :"bg-emerald-100 text-emerald-700"
                                          )}>
                                            {st}
                                          </span>
                                        ):(
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                            not sent
                                          </span>
                                        )}
                                        {l.source?(
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                            {l.source}
                                          </span>
                                        ):null}
                                        {l.challenge?(
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                            {l.challenge}
                                          </span>
                                        ):null}
                                      </div>

                                      {safeTrim(l.last_email_error)?(
                                        <div className="mt-1 text-[11px] text-rose-700 truncate">
                                          {safeTrim(l.last_email_error)}
                                        </div>
                                      ):null}
                                    </div>
                                  </label>
                                );
                              })}
                              {!list.length&&(
                                <div className="px-3 py-6 text-sm text-slate-500 text-center">No leads found.</div>
                              )}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={()=>setSegmentModal(null)}
                    className="px-4 py-2 rounded-lg border hover:bg-slate-50"
                    disabled={segmentModal.sending}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={sendSelectedLeads}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 inline-flex items-center gap-2 disabled:opacity-60"
                    disabled={segmentModal.loading||segmentModal.sending}
                  >
                    <Send size={16}/> Send to selected ({Object.values(segmentModal.selected||{}).filter(Boolean).length})
                  </button>
                </div>

                <div className="text-[11px] text-slate-500">
                  Uses <code>to_email</code> + <code>lead_id</code>. Opted-out/unsubscribed leads are never selectable or sendable.
                </div>
              </div>

              <div className="min-h-0 flex flex-col gap-3">
                <div className="border rounded-lg p-3 min-h-0 flex-1 overflow-y-auto">
                  <div className="text-xs text-slate-500 mb-2 sticky top-0 bg-white/90">Preview (uses your current preview variables)</div>
                  <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html:segmentPreviewHtml}}/>
                </div>
              </div>
            </div>
          </div>
        </div>
      ):null}
    </div>
  );
}