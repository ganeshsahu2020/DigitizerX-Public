import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";

const safeTrim=(v:unknown)=>String(v??"").trim();

const DEFAULT_ALLOWED_ORIGINS=[
  "http://localhost:5173",
  "http://localhost:5175",
  "https://digitizerx.space",
  "https://app.digitizerx.space",
];

const ALLOW=Array.from(
  new Set(
    (Deno.env.get("DX_ALLOW_ORIGINS")
      || Deno.env.get("ALLOW_ORIGINS")
      || DEFAULT_ALLOWED_ORIGINS.join(",")
    )
      .split(",")
      .map((s)=>s.trim())
      .filter(Boolean)
  )
);

const cors=(origin:string|null)=>({
  "Access-Control-Allow-Origin":(origin&&ALLOW.includes(origin))?origin:(ALLOW[0]||"*"),
  "Vary":"Origin",
  "Access-Control-Allow-Methods":"GET, OPTIONS",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
});

const htmlPage=(title:string,message:string)=>`
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${title}</title>
    <style>
      body{
        margin:0;
        font-family:Inter,system-ui,Segoe UI,Arial,sans-serif;
        background:#f8fafc;
        color:#0f172a;
      }
      .wrap{
        min-height:100vh;
        display:flex;
        align-items:center;
        justify-content:center;
        padding:24px;
      }
      .card{
        width:100%;
        max-width:620px;
        background:#ffffff;
        border:1px solid #e5e7eb;
        border-radius:18px;
        overflow:hidden;
        box-shadow:0 10px 30px rgba(15,23,42,.06);
      }
      .head{
        padding:20px 24px;
        background:linear-gradient(90deg,#1d4ed8,#2563eb);
        color:#ffffff;
      }
      .brand{
        font-size:20px;
        font-weight:800;
        letter-spacing:.2px;
      }
      .sub{
        margin-top:6px;
        font-size:12px;
        opacity:.92;
      }
      .body{
        padding:24px;
      }
      .title{
        font-size:22px;
        font-weight:800;
        margin:0 0 10px;
      }
      .msg{
        font-size:15px;
        line-height:1.7;
        color:#334155;
      }
      .foot{
        margin-top:18px;
        font-size:13px;
      }
      a{
        color:#2563eb;
        text-decoration:underline;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <div class="head">
          <div class="brand">DigitizerX</div>
          <div class="sub">Pharma • GMP • 21 CFR Part 11</div>
        </div>
        <div class="body">
          <h1 class="title">${title}</h1>
          <div class="msg">${message}</div>
          <div class="foot">
            <a href="https://digitizerx.space">digitizerx.space</a>
            &nbsp;·&nbsp;
            <a href="https://app.digitizerx.space/contact">Contact</a>
            &nbsp;·&nbsp;
            <a href="https://digitizerx.space/blog">Blog</a>
          </div>
        </div>
      </div>
    </div>
  </body>
</html>
`;

Deno.serve(async(req)=>{
  const headers=cors(req.headers.get("origin"));

  if(req.method==="OPTIONS"){
    return new Response("ok",{status:200,headers});
  }

  if(req.method!=="GET"){
    return new Response("Method not allowed",{
      status:405,
      headers,
    });
  }

  try{
    const supabaseUrl=safeTrim(
      Deno.env.get("DX_SUPABASE_URL")
      || Deno.env.get("SUPABASE_URL")
      || ""
    );

    const serviceKey=safeTrim(
      Deno.env.get("DX_SUPABASE_SERVICE_ROLE_KEY")
      || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
      || ""
    );

    if(!supabaseUrl||!serviceKey){
      throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    }

    const url=new URL(req.url);
    const token=safeTrim(url.searchParams.get("token"));

    if(!token){
      return new Response(
        htmlPage(
          "Invalid unsubscribe link",
          "The unsubscribe link is missing a token. Please use the unsubscribe link from the email you received."
        ),
        {
          status:400,
          headers:{
            ...headers,
            "Content-Type":"text/html; charset=utf-8",
          },
        }
      );
    }

    const sb=createClient(supabaseUrl,serviceKey,{
      auth:{persistSession:false,autoRefreshToken:false},
    });

    const {data:lead,error:leadErr}=await sb
      .from("leads")
      .select("id,email,opted_out,unsubscribed_at,unsubscribe_token")
      .eq("unsubscribe_token",token)
      .maybeSingle();

    if(leadErr) throw leadErr;

    if(!lead?.id){
      return new Response(
        htmlPage(
          "Unsubscribe link not found",
          "This unsubscribe link is invalid or no longer available."
        ),
        {
          status:404,
          headers:{
            ...headers,
            "Content-Type":"text/html; charset=utf-8",
          },
        }
      );
    }

    const alreadyUnsubscribed=!!lead.opted_out||!!lead.unsubscribed_at;

    if(!alreadyUnsubscribed){
      const unsubscribedAt=new Date().toISOString();

      const {error:updateErr}=await sb
        .from("leads")
        .update({
          opted_out:true,
          unsubscribed_at:unsubscribedAt,
          status:"unsubscribed",
          unsubscribe_source:"email_link",
          unsubscribed_by:"self-service",
        })
        .eq("id",lead.id);

      if(updateErr) throw updateErr;

      const {error:queueErr}=await sb
        .from("email_queue")
        .update({
          status:"cancelled",
          last_error:"cancelled: recipient unsubscribed",
          updated_at:unsubscribedAt,
          next_attempt_at:unsubscribedAt,
        })
        .eq("status","queued")
        .or(`lead_id.eq.${lead.id},to_email.ilike.${safeTrim(lead.email)}`);

      if(queueErr) throw queueErr;

      const ip=safeTrim(
        req.headers.get("x-forwarded-for")
        || req.headers.get("x-real-ip")
        || ""
      );
      const userAgent=safeTrim(req.headers.get("user-agent"));
      const referer=safeTrim(req.headers.get("referer"));

      const {error:eventErr}=await sb
        .from("unsubscribe_events")
        .insert({
          lead_id:lead.id,
          email:lead.email,
          unsubscribe_token:lead.unsubscribe_token,
          source:"email_link",
          ip:ip||null,
          user_agent:userAgent||null,
          referer:referer||null,
          note:"User unsubscribed through self-service email link",
        });

      if(eventErr) throw eventErr;

      const {error:logErr}=await sb
        .from("email_log")
        .insert({
          event_id:`unsubscribe:${lead.id}:${Date.now()}`,
          event_type:"unsubscribe",
          to_email:lead.email,
          from_email:"contact@digitizerx.space",
          subject:"Unsubscribe",
          status:"unsubscribed",
          lead_id:lead.id,
          template_slug:null,
          idempotency_key:null,
        });

      if(logErr){
        console.warn("[unsubscribe] email_log insert failed:",logErr);
      }

      return new Response(
        htmlPage(
          "You’ve been unsubscribed",
          "Your email has been removed from future DigitizerX marketing messages. You can still visit our website anytime for updates and resources."
        ),
        {
          status:200,
          headers:{
            ...headers,
            "Content-Type":"text/html; charset=utf-8",
          },
        }
      );
    }

    return new Response(
      htmlPage(
        "Already unsubscribed",
        "This email address has already been unsubscribed from future DigitizerX marketing messages."
      ),
      {
        status:200,
        headers:{
          ...headers,
          "Content-Type":"text/html; charset=utf-8",
        },
      }
    );
  }catch(e){
    const msg=String((e as {message?:string})?.message||e);

    return new Response(
      htmlPage(
        "Unable to process unsubscribe",
        `There was a problem processing this unsubscribe request. ${msg}`
      ),
      {
        status:400,
        headers:{
          ...headers,
          "Content-Type":"text/html; charset=utf-8",
        },
      }
    );
  }
});