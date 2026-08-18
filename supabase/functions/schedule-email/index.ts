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

    const id=safe(body?.id);
    const appointment_type=safe(body?.appointment_type);
    const appointment_date=safe(body?.appointment_date);
    const appointment_time=safe(body?.appointment_time);
    const timezone=safe(body?.timezone);

    const customer_name=safe(body?.customer_name);
    const customer_email=safe(body?.customer_email);
    const customer_phone=safe(body?.customer_phone);
    const company_name=safe(body?.company_name);
    const notes=safe(body?.notes);

    const ip=safe(body?.ip);
    const user_agent=safe(body?.user_agent);
    const referer=safe(body?.referer);

    if(!customer_email||!isEmail(customer_email)) return json(400,{ok:false,error:"Valid customer_email is required"});
    if(!customer_name) return json(400,{ok:false,error:"customer_name is required"});
    if(!appointment_type) return json(400,{ok:false,error:"appointment_type is required"});
    if(!appointment_date||!appointment_time) return json(400,{ok:false,error:"appointment_date and appointment_time are required"});

    const internalHtml=`
      <div style="font-family:Inter,Arial,sans-serif;line-height:1.5">
        <h2 style="margin:0 0 12px">New Appointment Booked</h2>
        <table cellpadding="6" cellspacing="0" style="border-collapse:collapse">
          <tr><td><b>ID</b></td><td>${escHtml(id||"(pending)")}</td></tr>
          <tr><td><b>Type</b></td><td>${escHtml(appointment_type||"(not provided)")}</td></tr>
          <tr><td><b>Date</b></td><td>${escHtml(appointment_date)}</td></tr>
          <tr><td><b>Time</b></td><td>${escHtml(`${appointment_time} ${timezone||""}`)}</td></tr>
          <tr><td><b>Name</b></td><td>${escHtml(customer_name)}</td></tr>
          <tr><td><b>Email</b></td><td>${escHtml(customer_email)}</td></tr>
          <tr><td><b>Phone</b></td><td>${escHtml(customer_phone||"(not provided)")}</td></tr>
          <tr><td><b>Company</b></td><td>${escHtml(company_name||"(not provided)")}</td></tr>
          <tr><td><b>Referer</b></td><td>${escHtml(referer||"(none)")}</td></tr>
          <tr><td><b>IP</b></td><td>${escHtml(ip||"(unknown)")}</td></tr>
          <tr><td><b>User-Agent</b></td><td>${escHtml(user_agent||"(unknown)")}</td></tr>
        </table>
        <div style="margin-top:14px;padding:12px;border:1px solid #e5e7eb;border-radius:10px;white-space:pre-wrap">
          ${escHtml(notes||"(no notes)")}
        </div>
      </div>
    `;

    const customerHtml=`
      <div style="font-family:Inter,Arial,sans-serif;line-height:1.6">
        <h2 style="margin:0 0 10px">Your appointment is confirmed ✅</h2>
        <p style="margin:0 0 12px">Hi ${escHtml(customer_name)},</p>
        <p style="margin:0 0 12px">
          Thanks for booking with DigitizerX. Here are your details:
        </p>
        <ul style="margin:0 0 14px;padding-left:18px">
          <li><b>Type:</b> ${escHtml(appointment_type||"Appointment")}</li>
          <li><b>Date:</b> ${escHtml(appointment_date)}</li>
          <li><b>Time:</b> ${escHtml(`${appointment_time} ${timezone||""}`)}</li>
        </ul>
        <p style="margin:0 0 12px">
          If you need to change anything, reply to this email.
        </p>
        <p style="margin:0;color:#64748b;font-size:12px">
          — DigitizerX Support
        </p>
      </div>
    `;

    const send=async(payload:any)=>{
      const r=await fetch("https://api.resend.com/emails",{
        method:"POST",
        headers:{
          "Authorization":`Bearer ${RESEND_API_KEY}`,
          "Content-Type":"application/json",
        },
        body:JSON.stringify(payload),
      });
      const out=await r.json().catch(()=>({}));
      return{ok:r.ok,status:r.status,out};
    };

    // 1) internal notification
    const internal=await send({
      from:`DigitizerX <${FROM_EMAIL}>`,
      to:[TO_EMAIL],
      replyTo:customer_email,
      subject:`[DigitizerX] New Appointment • ${appointment_type||"Booking"} • ${appointment_date} ${appointment_time}`,
      html:internalHtml,
    });

    if(!internal.ok){
      const msg=safe(internal.out?.message)||`Resend error (${internal.status})`;
      return json(502,{ok:false,error:msg,detail:internal.out});
    }

    // 2) customer confirmation
    const customer=await send({
      from:`DigitizerX <${FROM_EMAIL}>`,
      to:[customer_email],
      replyTo:TO_EMAIL,
      subject:`Your DigitizerX appointment is confirmed`,
      html:customerHtml,
    });

    if(!customer.ok){
      // internal already sent; still return ok but warn
      return json(200,{ok:true,warn:"Customer confirmation failed",internalId:internal.out?.id||null});
    }

    return json(200,{ok:true,internalId:internal.out?.id||null,customerId:customer.out?.id||null});
  }catch(e:any){
    return json(500,{ok:false,error:safe(e?.message)||"Server error"});
  }
});