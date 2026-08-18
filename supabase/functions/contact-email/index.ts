// supabase/functions/contact-email/index.ts
import {serve} from "https://deno.land/std@0.224.0/http/server.ts";

const safe=(v:any)=>String(v??"").trim();
const isEmail=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const json=(status:number,data:any)=>new Response(JSON.stringify(data),{
  status,
  headers:{
    "Content-Type":"application/json",
    "Access-Control-Allow-Origin":"*",
    "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type",
    "Access-Control-Allow-Methods":"POST,OPTIONS",
  },
});

const escHtml=(s:string)=>{
  return safe(s)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
};

serve(async(req)=>{
  if(req.method==="OPTIONS") return json(200,{ok:true});
  if(req.method!=="POST") return json(405,{ok:false,error:"Method not allowed"});

  try{
    const RESEND_API_KEY=safe(Deno.env.get("RESEND_API_KEY"));
    const TO_EMAIL=safe(Deno.env.get("CONTACT_TO_EMAIL"))||"ganeshchsahu2023@gmail.com";
    const FROM_EMAIL=safe(Deno.env.get("CONTACT_FROM_EMAIL"))||"contact@digitizerx.space";

    if(!RESEND_API_KEY) return json(500,{ok:false,error:"Missing RESEND_API_KEY"});
    if(!FROM_EMAIL||!isEmail(FROM_EMAIL)) return json(500,{ok:false,error:"Invalid CONTACT_FROM_EMAIL"});
    if(!TO_EMAIL||!isEmail(TO_EMAIL)) return json(500,{ok:false,error:"Invalid CONTACT_TO_EMAIL"});

    const body=await req.json().catch(()=>null);

    const name=safe(body?.name);
    const email=safe(body?.email);
    const subject=safe(body?.subject)||"New Contact Request";
    const message=safe(body?.message);
    const leadId=safe(body?.leadId);

    if(!email||!isEmail(email)) return json(400,{ok:false,error:"Valid email is required"});
    if(!message||message.length<3) return json(400,{ok:false,error:"Message is required"});
    if(message.length>8000) return json(400,{ok:false,error:"Message too long"});

    const ip=req.headers.get("x-forwarded-for")||req.headers.get("cf-connecting-ip")||"";
    const ua=req.headers.get("user-agent")||"";

    const html=`
      <div style="font-family:Inter,Arial,sans-serif;line-height:1.5">
        <h2 style="margin:0 0 12px">New Contact Lead</h2>
        <table cellpadding="6" cellspacing="0" style="border-collapse:collapse">
          <tr><td><b>Lead ID</b></td><td>${escHtml(leadId||"(not provided)")}</td></tr>
          <tr><td><b>Name</b></td><td>${escHtml(name||"(not provided)")}</td></tr>
          <tr><td><b>Email</b></td><td>${escHtml(email)}</td></tr>
          <tr><td><b>Subject</b></td><td>${escHtml(subject)}</td></tr>
          <tr><td><b>IP</b></td><td>${escHtml(ip||"(unknown)")}</td></tr>
          <tr><td><b>User-Agent</b></td><td>${escHtml(ua||"(unknown)")}</td></tr>
        </table>
        <div style="margin-top:14px;padding:12px;border:1px solid #e5e7eb;border-radius:10px;white-space:pre-wrap">
          ${escHtml(message)}
        </div>
      </div>
    `;

    const r=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{
        "Authorization":`Bearer ${RESEND_API_KEY}`,
        "Content-Type":"application/json",
      },
      body:JSON.stringify({
        from:`DigitizerX <${FROM_EMAIL}>`,
        to:[TO_EMAIL],
        reply_to:email,
        subject:`[DigitizerX] ${subject}`,
        html,
      }),
    });

    const out=await r.json().catch(()=>({}));
    if(!r.ok){
      const msg=safe(out?.message)||`Resend error (${r.status})`;
      return json(502,{ok:false,error:msg,detail:out});
    }

    return json(200,{ok:true,id:out?.id||null});
  }catch(e:any){
    return json(500,{ok:false,error:safe(e?.message)||"Server error"});
  }
});