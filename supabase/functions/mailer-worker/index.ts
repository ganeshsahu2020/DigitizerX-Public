import"jsr:@supabase/functions-js/edge-runtime.d.ts";
import{createClient}from"@supabase/supabase-js";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type,x-dx-worker-token",
  "Access-Control-Allow-Methods":"POST,OPTIONS",
  "Vary":"Origin",
};

const safeTrim=(v:unknown)=>String(v??"").trim();
const nowIso=()=>new Date().toISOString();
const keyPrefix=(v:string)=>safeTrim(v).slice(0,16);

type EmailCategory="system"|"billing"|"support"|"marketing";

type SendEmailArgs={
  to:string;
  subject:string;
  html?:string;
  text?:string;
  category?:EmailCategory;
  fromOverride?:string;
  replyToOverride?:string;
  from?:string;
  replyTo?:string;
};

const isUniqueErr=(e:unknown)=>{
  const msg=String((e as {message?:string;error_description?:string})?.message||(e as {error_description?:string})?.error_description||"").toLowerCase();
  return msg.includes("duplicate")||msg.includes("unique");
};

const minutesAgoIso=(mins:number)=>{
  const ms=Math.max(0,Number(mins||0))*60*1000;
  return new Date(Date.now()-ms).toISOString();
};

const json=(status:number,body:unknown)=>{
  return new Response(JSON.stringify(body),{
    status,
    headers:{...corsHeaders,"Content-Type":"application/json"},
  });
};

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

const BACKOFF_MINUTES=[1,5,15,60,360,1440] as const;

function nextBackoffMinutes(attempts:number){
  const raw=Number(attempts);
  const safe=Number.isFinite(raw)?raw:0;
  const a=Math.max(0,Math.floor(safe));
  const idx=clamp(a,0,BACKOFF_MINUTES.length-1);
  return BACKOFF_MINUTES[idx];
}

function nextAttemptAtIso(attempts:number){
  const mins=nextBackoffMinutes(attempts);
  const d=new Date(Date.now()+mins*60*1000);
  return d.toISOString();
}

function getEmailConfig(category:EmailCategory){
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

async function sendEmailResend(args:SendEmailArgs){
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

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS"){
    return new Response(null,{status:204,headers:corsHeaders});
  }

  if(req.method!=="POST"){
    return json(405,{ok:false,error:"Method not allowed"});
  }

  try{
    const token=safeTrim(
      Deno.env.get("DX_MAILER_WORKER_TOKEN")
      ||Deno.env.get("MAILER_WORKER_TOKEN")
      ||""
    );
    if(!token){
      throw new Error("Missing DX_MAILER_WORKER_TOKEN or MAILER_WORKER_TOKEN (Functions → Secrets)");
    }

    const got=safeTrim(req.headers.get("x-dx-worker-token")||"");

    console.log("[mailer-worker] token prefix:",keyPrefix(token));
    console.log("[mailer-worker] got prefix:",keyPrefix(got));

    if(got!==token){
      return json(401,{ok:false,error:"Unauthorized"});
    }

    const supabaseUrl=safeTrim(
      Deno.env.get("DX_SUPABASE_URL")
      ||Deno.env.get("SUPABASE_URL")
      ||""
    );

    const serviceKey=safeTrim(
      Deno.env.get("DX_SUPABASE_SERVICE_ROLE_KEY")
      ||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
      ||""
    );

    if(!supabaseUrl||!serviceKey){
      throw new Error("Missing DX_SUPABASE_URL / SUPABASE_URL or DX_SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY (Functions → Secrets)");
    }

    console.log("[mailer-worker] url:",supabaseUrl);
    console.log("[mailer-worker] service key prefix:",keyPrefix(serviceKey));

    const sb=createClient(supabaseUrl,serviceKey,{
      auth:{persistSession:false,autoRefreshToken:false},
    });

    const body=await req.json().catch(()=>({}));
    const limit=Math.max(1,Math.min(50,Number((body as {limit?:number})?.limit||10)));

    const now=nowIso();
    const stuckBefore=minutesAgoIso(10);

    const {error:watchdogErr}=await sb
      .from("email_queue")
      .update({
        status:"queued",
        next_attempt_at:now,
        last_error:"watchdog: recovered stuck sending (10m)",
        updated_at:now,
      })
      .eq("status","sending")
      .lt("updated_at",stuckBefore);

    if(watchdogErr){
      console.warn("[mailer-worker] watchdog recovery error:",watchdogErr);
    }

    const {data:rows,error:pullErr}=await sb
      .from("email_queue")
      .select("id,idempotency_key,to_email,from_email,reply_to,subject,html,text,text_body,category,source,status,attempts,max_attempts,scheduled_at,next_attempt_at")
      .eq("status","queued")
      .or(`scheduled_at.is.null,scheduled_at.lte.${now}`)
      .lte("next_attempt_at",now)
      .order("next_attempt_at",{ascending:true})
      .limit(limit);

    if(pullErr) throw pullErr;

    const results:unknown[]=[];

    for(const row of (rows||[])){
      const id=row.id;
      const claimedAt=nowIso();

      const {data:claimed,error:claimErr}=await sb
        .from("email_queue")
        .update({
          status:"sending",
          last_error:null,
          updated_at:claimedAt,
        })
        .eq("id",id)
        .eq("status","queued")
        .select("id,attempts,max_attempts,to_email,from_email,reply_to,subject,html,text,text_body,category,source,idempotency_key")
        .maybeSingle();

      if(claimErr||!claimed?.id){
        results.push({id,status:"skip",reason:"not claimed"});
        continue;
      }

      try{
        const text=safeTrim(claimed.text)||safeTrim(claimed.text_body)||"";
        const html=safeTrim(claimed.html)||undefined;
        const category=(safeTrim(claimed.category)||"marketing") as EmailCategory;

        await sendEmailResend({
          to:claimed.to_email,
          fromOverride:safeTrim(claimed.from_email)||undefined,
          replyToOverride:safeTrim(claimed.reply_to)||undefined,
          subject:safeTrim(claimed.subject),
          html,
          text:text||undefined,
          category,
        });

        if(safeTrim(claimed.idempotency_key)){
          try{
            await sb.from("email_log").insert({
              event_id:claimed.idempotency_key,
              event_type:`queue:${safeTrim(claimed.source)||"app"}`,
              to_email:claimed.to_email,
              from_email:claimed.from_email,
              subject:claimed.subject,
              status:"sent",
            });
          }catch(e:unknown){
            if(!isUniqueErr(e)) throw e;
          }
        }

        await sb
          .from("email_queue")
          .update({
            status:"sent",
            sent_at:nowIso(),
            updated_at:nowIso(),
            last_error:null,
            next_attempt_at:nowIso(),
          })
          .eq("id",id);

        results.push({
          id,
          status:"sent",
          to:claimed.to_email,
        });
      }catch(e:unknown){
        const attempts=Number(claimed.attempts||0)+1;
        const maxA=Math.max(1,Number(claimed.max_attempts||6));
        const errMsg=String((e as {message?:string})?.message||e);

        if(attempts>=maxA){
          await sb
            .from("email_queue")
            .update({
              status:"failed",
              attempts,
              last_error:errMsg,
              updated_at:nowIso(),
              next_attempt_at:nowIso(),
            })
            .eq("id",id);

          if(safeTrim(claimed.idempotency_key)){
            try{
              await sb.from("email_log").insert({
                event_id:claimed.idempotency_key,
                event_type:`queue:${safeTrim(claimed.source)||"app"}`,
                to_email:claimed.to_email,
                from_email:claimed.from_email,
                subject:claimed.subject,
                status:"failed",
              });
            }catch(e2:unknown){
              if(!isUniqueErr(e2)) throw e2;
            }
          }

          results.push({
            id,
            status:"failed",
            attempts,
            error:errMsg,
          });
        }else{
          const nextAt=nextAttemptAtIso(attempts-1);

          await sb
            .from("email_queue")
            .update({
              status:"queued",
              attempts,
              next_attempt_at:nextAt,
              last_error:errMsg,
              updated_at:nowIso(),
            })
            .eq("id",id);

          results.push({
            id,
            status:"retry",
            attempts,
            next_attempt_at:nextAt,
            error:errMsg,
          });
        }
      }
    }

    return json(200,{
      ok:true,
      pulled:(rows||[]).length,
      results,
    });
  }catch(e:unknown){
    return json(500,{
      ok:false,
      error:String((e as {message?:string})?.message||e),
    });
  }
});