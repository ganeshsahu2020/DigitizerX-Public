import"jsr:@supabase/functions-js/edge-runtime.d.ts";
import{createClient}from"https://esm.sh/@supabase/supabase-js@2";

type Segment={
  utm_source?:string;
  since_days?:number;
  limit?:number;
};

type Payload={
  template_slug:string;
  segment?:Segment;
  vars?:Record<string,string>;
  to_email?:string;
  lead_id?:string;
  force?:boolean;
  idempotency_salt?:string;
};

type LeadLike={
  id?:string|null;
  lead_id?:string|null;
  name?:string|null;
  first_name?:string|null;
  email?:string|null;
  company?:string|null;
  role?:string|null;
  utm_source?:string|null;
  utm_medium?:string|null;
  utm_campaign?:string|null;
  unsubscribe_token?:string|null;
  opted_out?:boolean|null;
  unsubscribed_at?:string|null;
};

const env=(k:string,alt="")=>Deno.env.get(k)??alt;
const safeTrim=(v:unknown)=>String(v??"").trim();
const safeEmail=(v:unknown)=>safeTrim(v).toLowerCase();

const SUPA_URL=env("DX_SUPABASE_URL",env("SUPABASE_URL",""));
const SERVICE_KEY=env("DX_SUPABASE_SERVICE_ROLE_KEY",env("SUPABASE_SERVICE_ROLE_KEY",""));
const ANON_KEY=env("DX_SUPABASE_ANON_KEY",env("SUPABASE_ANON_KEY",""));
const WORKER_TOKEN=env("DX_MAILER_WORKER_TOKEN",env("MAILER_WORKER_TOKEN",""));

const DEFAULT_ALLOWED_ORIGINS=[
  "http://localhost:5173",
  "http://localhost:5175",
  "https://digitizerx.space",
  "https://app.digitizerx.space",
];

const ALLOW=Array.from(
  new Set(
    (env(
      "DX_ALLOW_ORIGINS",
      env("ALLOW_ORIGINS",DEFAULT_ALLOWED_ORIGINS.join(","))
    ))
      .split(",")
      .map((s)=>s.trim())
      .filter(Boolean)
  )
);

const enc=new TextEncoder();
const sleep=(ms:number)=>new Promise((r)=>setTimeout(r,ms));

const getOrigin=(req:Request)=>safeTrim(req.headers.get("origin"));
const isAllowedOrigin=(origin:string)=>!!origin&&ALLOW.includes(origin);

const cors=(req:Request)=>{
  const origin=getOrigin(req);
  const reqHeaders=req.headers.get("access-control-request-headers")
    ||"authorization, x-client-info, apikey, content-type";

  return{
    "Access-Control-Allow-Origin":isAllowedOrigin(origin)?origin:(ALLOW[0]||"*"),
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":reqHeaders,
    "Access-Control-Allow-Credentials":"true",
    "Access-Control-Max-Age":"86400",
    "Vary":"Origin",
  };
};

function json(status:number,headers:HeadersInit,body:unknown){
  return new Response(JSON.stringify(body),{
    status,
    headers:{
      ...headers,
      "Content-Type":"application/json",
    },
  });
}

/** plain-variable renderer only */
function render(tpl:string,ctx:Record<string,unknown>){
  const src=String(tpl||"");
  if(!src) return"";

  return src.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,(_m,key:string)=>{
    const v=ctx[key];
    return v==null?"":String(v);
  });
}

const hasConditionalTemplateTags=(v:string)=>{
  return /\{\{\s*#if|\{\{\s*\/if\s*\}\}|\{\{\s*else\s*\}\}/i.test(String(v||""));
};

const firstConditionalTemplateTag=(v:string)=>{
  const s=String(v||"");
  const m=s.match(/\{\{\s*#if[\s\S]*?\}\}|\{\{\s*\/if\s*\}\}|\{\{\s*else\s*\}\}/i);
  return m?m[0]:"";
};

function parseFromHeader(h:string){
  const m=h.match(/^(.*)<(.+@.+)>$/);
  return{
    from_name:m?m[1].trim():undefined,
    from_email:m?m[2].trim():h.trim(),
  };
}

const getBearer=(req:Request)=>{
  const h=req.headers.get("authorization")||"";
  const m=h.match(/^Bearer\s+(.+)$/i);
  return m?m[1].trim():"";
};

const keyPrefix=(k:string)=>String(k||"").slice(0,16);

const isUniqueErr=(e:unknown)=>{
  const msg=String((e as {message?:string;error_description?:string})?.message||(e as {error_description?:string})?.error_description||e||"").toLowerCase();
  return msg.includes("duplicate")||msg.includes("unique");
};

const buildIdk=(templateSlug:string,leadKey:string,opts?:{force?:boolean;salt?:string})=>{
  const base=`send-campaign:${templateSlug}:${leadKey}`;
  const salt=safeTrim(opts?.salt);
  if(salt) return`${base}:${salt}`;
  if(opts?.force) return`${base}:${Date.now()}`;
  return base;
};

const nudgeWorker=async()=>{
  try{
    if(!WORKER_TOKEN||!SUPA_URL) return;
    await fetch(`${SUPA_URL}/functions/v1/mailer-worker`,{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "x-dx-worker-token":WORKER_TOKEN,
      },
      body:JSON.stringify({limit:10}),
    });
  }catch(_e){}
};

const isLeadUnsubscribed=(lead?:{opted_out?:boolean|null;unsubscribed_at?:string|null}|null)=>{
  return !!lead?.opted_out||!!safeTrim(lead?.unsubscribed_at);
};

Deno.serve(async(req)=>{
  const headers=cors(req);

  if(req.method==="OPTIONS"){
    return new Response("ok",{status:200,headers});
  }

  if(req.method!=="POST"){
    return json(405,headers,{ok:false,error:"Method not allowed"});
  }

  try{
    if(!SUPA_URL||!SERVICE_KEY||!ANON_KEY){
      return json(500,headers,{
        ok:false,
        error:"Missing function secrets (DX_SUPABASE_URL / DX_SUPABASE_SERVICE_ROLE_KEY / DX_SUPABASE_ANON_KEY)",
      });
    }

    console.log("[send-campaign] origin:",getOrigin(req)||"(none)");
    console.log("[send-campaign] SUPA_URL:",SUPA_URL);
    console.log("[send-campaign] ANON prefix:",keyPrefix(ANON_KEY));
    console.log("[send-campaign] SERVICE prefix:",keyPrefix(SERVICE_KEY));

    const url=new URL(req.url);
    const streamMode=url.searchParams.has("stream");

    const ct=(req.headers.get("content-type")||"").toLowerCase();
    const body:Payload=ct.includes("application/json")
      ? await req.json()
      : JSON.parse((await req.text())||"{}");

    if(!safeTrim(body?.template_slug)){
      return json(400,headers,{ok:false,error:"template_slug is required"});
    }

    const jwt=getBearer(req);
    if(!jwt){
      return json(401,headers,{ok:false,error:"Missing Authorization Bearer token"});
    }

    const userClient=createClient(SUPA_URL,ANON_KEY,{
      global:{
        headers:{
          Authorization:`Bearer ${jwt}`,
        },
      },
      auth:{
        persistSession:false,
        autoRefreshToken:false,
      },
    });

    const {data:usr,error:usrErr}=await userClient.auth.getUser();
    if(usrErr||!usr?.user?.id){
      return json(401,headers,{ok:false,error:"Invalid session"});
    }

    const {data:isAdmin,error:admErr}=await userClient.rpc("dx_is_admin");
    if(admErr||!isAdmin){
      return json(403,headers,{ok:false,error:"Admin only"});
    }

    const s=createClient(SUPA_URL,SERVICE_KEY,{
      auth:{
        persistSession:false,
        autoRefreshToken:false,
      },
    });

    const {data:tpl,error:tplErr}=await s
      .from("marketing_templates")
      .select("id,slug,name,subject,html,text_body")
      .eq("slug",body.template_slug)
      .maybeSingle();

    if(tplErr) throw tplErr;
    if(!tpl){
      return json(404,headers,{ok:false,error:`Template not found: ${body.template_slug}`});
    }

    if(hasConditionalTemplateTags(tpl.subject||"")){
      return json(400,headers,{
        ok:false,
        error:`Stored template subject contains unsupported conditional tag for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(tpl.subject||"")}`
      });
    }
    if(hasConditionalTemplateTags(tpl.html||"")){
      return json(400,headers,{
        ok:false,
        error:`Stored template html contains unsupported conditional tag for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(tpl.html||"")}`
      });
    }
    if(hasConditionalTemplateTags(tpl.text_body||"")){
      return json(400,headers,{
        ok:false,
        error:`Stored template text contains unsupported conditional tag for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(tpl.text_body||"")}`
      });
    }

    const bucket=env("DX_STORAGE_BUCKET","marketing");
    const pdfPath=env("DX_CHECKLIST_PDF_PATH","DigitizerX-Part11-Checklist.pdf");
    const csvPath=env("DX_LABEL_CSV_PATH","DigitizerX-GMP-LabelPack-Schema.csv");
    const baseWeb=env("DX_WEB_BASE_URL","https://digitizerx.space").replace(/\/$/,"");
    const unsubscribeBase=`${SUPA_URL}/functions/v1/unsubscribe`;

    const [pdfSig,csvSig]=await Promise.all([
      s.storage.from(bucket).createSignedUrl(pdfPath,3600).catch(()=>({data:undefined}as {data?:{signedUrl?:string}})),
      s.storage.from(bucket).createSignedUrl(csvPath,3600).catch(()=>({data:undefined}as {data?:{signedUrl?:string}})),
    ]);

    const fallbackChecklist=`${baseWeb}/blog-list`;
    const fallbackCsv=`${baseWeb}/blog-list#labelpack`;

    const signedChecklist=pdfSig?.data?.signedUrl??null;
    const signedCsv=csvSig?.data?.signedUrl??null;

    const fromHeader=env("DX_SMTP_FROM","DigitizerX <contact@digitizerx.space>");
    const replyTo=env("DX_SMTP_REPLY","contact@digitizerx.space");
    const {from_email}=parseFromHeader(fromHeader);

    const commonVars={
      checklist_url:signedChecklist??fallbackChecklist,
      label_csv_url:signedCsv??fallbackCsv,
      book_link:env("DX_BOOK_LINK",`${baseWeb}/services`),
      company_name:"DigitizerX",
      company_url:baseWeb,
      ...(body.vars||{}),
    };

    const enqueue=async(lead:LeadLike,opts?:{force?:boolean;salt?:string})=>{
      const to=safeEmail(lead?.email);
      if(!to) return null;

      if(isLeadUnsubscribed(lead)){
        throw new Error(`Recipient unsubscribed: ${to}`);
      }

      const full=safeTrim(lead?.name);
      const leadFirst=safeTrim(lead?.first_name);
      const first_name=leadFirst||full.split(/\s+/)[0]||"";

      const unsubscribeToken=safeTrim(lead?.unsubscribe_token)||crypto.randomUUID();

      const ctx={
        ...commonVars,
        name:full,
        first_name,
        company:safeTrim(lead?.company),
        role:safeTrim(lead?.role),
        utm_source:safeTrim(lead?.utm_source),
        utm_medium:safeTrim(lead?.utm_medium),
        utm_campaign:safeTrim(lead?.utm_campaign),
        unsubscribe_token:unsubscribeToken,
        unsubscribe_url:`${unsubscribeBase}?token=${encodeURIComponent(unsubscribeToken)}`,
      };

      const subject=render(tpl.subject||"",ctx);
      const html=render(tpl.html||"",ctx);
      const text=render(tpl.text_body||"",ctx);

      if(hasConditionalTemplateTags(subject)){
        throw new Error(`Template render failed in subject for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(subject)}`);
      }
      if(hasConditionalTemplateTags(html)){
        throw new Error(`Template render failed in html for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(html)}`);
      }
      if(hasConditionalTemplateTags(text)){
        throw new Error(`Template render failed in text for slug: ${body.template_slug} :: ${firstConditionalTemplateTag(text)}`);
      }

      const leadKey=safeTrim(lead?.id||lead?.lead_id||to).toLowerCase();
      const idk=buildIdk(body.template_slug,leadKey,{
        force:!!opts?.force,
        salt:opts?.salt,
      });

      const nowIso=new Date().toISOString();

      const {error:qErr}=await s.from("email_queue").insert({
        idempotency_key:idk,
        to_email:to,
        from_email:from_email,
        reply_to:replyTo,
        subject,
        html,
        text,
        text_body:text,
        category:"marketing",
        source:"send-campaign",
        status:"queued",
        attempts:0,
        max_attempts:6,
        next_attempt_at:nowIso,
        scheduled_at:nowIso,
        lead_id:safeTrim(lead?.id||lead?.lead_id)||null,
      });

      if(qErr){
        if(isUniqueErr(qErr)) return idk;
        throw qErr;
      }

      return idk;
    };

    const force=!!body.force;
    const salt=safeTrim(body.idempotency_salt);

    if(body.to_email){
      const directEmail=safeEmail(body.to_email);
      const directLeadId=safeTrim(body.lead_id);

      let directLead:LeadLike|null=null;

      if(directLeadId){
        const {data,error}=await s
          .from("leads")
          .select("id,name,first_name,email,company,role,utm_source,utm_medium,utm_campaign,unsubscribe_token,opted_out,unsubscribed_at")
          .eq("id",directLeadId)
          .maybeSingle();
        if(error) throw error;
        if(data) directLead=data;
      }

      if(!directLead&&directEmail){
        const {data,error}=await s
          .from("leads")
          .select("id,name,first_name,email,company,role,utm_source,utm_medium,utm_campaign,unsubscribe_token,opted_out,unsubscribed_at")
          .ilike("email",directEmail)
          .limit(1)
          .maybeSingle();
        if(error) throw error;
        if(data) directLead=data;
      }

      if(directLead&&isLeadUnsubscribed(directLead)){
        return json(409,headers,{
          ok:false,
          error:`Recipient already unsubscribed: ${safeEmail(directLead.email||directEmail)}`,
        });
      }

      const idempotency_key=await enqueue({
        id:directLead?.id||directLeadId||null,
        lead_id:directLead?.id||directLeadId||null,
        name:directLead?.name||safeTrim((commonVars as Record<string,unknown>).name)||"",
        first_name:directLead?.first_name||safeTrim((commonVars as Record<string,unknown>).first_name)||"",
        email:directLead?.email||directEmail,
        company:directLead?.company||safeTrim((commonVars as Record<string,unknown>).company)||"",
        role:directLead?.role||safeTrim((commonVars as Record<string,unknown>).role)||"",
        utm_source:directLead?.utm_source||null,
        utm_medium:directLead?.utm_medium||null,
        utm_campaign:directLead?.utm_campaign||null,
        unsubscribe_token:directLead?.unsubscribe_token||crypto.randomUUID(),
        opted_out:directLead?.opted_out||false,
        unsubscribed_at:directLead?.unsubscribed_at||null,
      },{force,salt});

      await nudgeWorker();

      return json(200,headers,{
        ok:true,
        queued:1,
        total:1,
        idempotency_key,
      });
    }

    const seg=body.segment||{};
    const sinceDays=Math.max(1,Number(seg.since_days??30));
    const limit=Math.min(500,Number(seg.limit??100));
    const sinceIso=new Date(Date.now()-sinceDays*86400000).toISOString();

    let query=s.from("leads")
      .select("id,name,first_name,email,company,role,utm_source,utm_medium,utm_campaign,unsubscribe_token,opted_out,unsubscribed_at,created_at")
      .gte("created_at",sinceIso)
      .eq("opted_out",false)
      .is("unsubscribed_at",null)
      .order("created_at",{ascending:false})
      .limit(limit);

    if(seg.utm_source){
      query=query.eq("utm_source",seg.utm_source);
    }

    const {data:leads,error:leadErr}=await query;
    if(leadErr) throw leadErr;

    if(streamMode){
      const stream=new ReadableStream({
        async start(controller){
          const write=(o:unknown)=>controller.enqueue(enc.encode(JSON.stringify(o)+"\n"));
          write({type:"start",total:leads?.length??0,template:body.template_slug});

          let queued=0;
          let failed=0;

          for(const lead of (leads??[])){
            try{
              await enqueue(lead,{force,salt});
              queued++;
              write({type:"progress",ok:true,email:lead.email});
            }catch(e){
              failed++;
              write({type:"progress",ok:false,email:lead.email,error:String((e as {message?:string})?.message||e)});
            }
            await sleep(40);
          }

          write({type:"done",total:leads?.length??0,queued,failed});
          controller.close();
        },
      });

      await nudgeWorker();

      return new Response(stream,{
        status:200,
        headers:{
          ...headers,
          "Content-Type":"application/x-ndjson; charset=utf-8",
        },
      });
    }

    let queued=0;
    let failed=0;

    for(const lead of (leads??[])){
      try{
        await enqueue(lead,{force,salt});
        queued++;
      }catch{
        failed++;
      }
      await sleep(20);
    }

    await nudgeWorker();

    return json(200,headers,{
      ok:true,
      template:body.template_slug,
      total:leads?.length??0,
      queued,
      failed,
    });
  }catch(e){
    const msg=String((e as {message?:string})?.message||e);
    console.error("[send-campaign] ERROR:",msg);

    const lower=msg.toLowerCase();
    const status=lower.includes("permission denied")
      ? 403
      : lower.includes("invalid session")||lower.includes("missing authorization")
      ? 401
      : lower.includes("unsupported conditional tag")
      ? 400
      : lower.includes("recipient already unsubscribed")||lower.includes("recipient unsubscribed")
      ? 409
      : 500;

    return json(status,headers,{
      ok:false,
      error:msg,
    });
  }
});