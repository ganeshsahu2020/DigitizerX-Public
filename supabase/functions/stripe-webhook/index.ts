// supabase/functions/stripe-webhook/index.ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {appUrl,brandShell,btn,textBlock,money} from "../_shared/email.ts";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type,stripe-signature",
  "Access-Control-Allow-Methods":"POST,OPTIONS"
};

const safeTrim=(v:any)=>String(v??"").trim();

const json=(status:number,data:any)=>new Response(JSON.stringify(data),{
  status,
  headers:{...corsHeaders,"Content-Type":"application/json"}
});

const normPlan=(p:any)=>{
  const s=safeTrim(p).toLowerCase();
  if(!s) return "starter";
  if(["pro","pro-weekly","pro-monthly","pro-yearly"].includes(s)) return "pro";
  if(["enterprise","ent","enterprise-custom"].includes(s)) return "enterprise";
  if(["starter","free","trial"].includes(s)) return "starter";
  return s;
};

const isSubEvent=(t:string)=>(
  t==="customer.subscription.created"||
  t==="customer.subscription.updated"||
  t==="customer.subscription.deleted"
);

const isCheckoutCompleted=(t:string)=>t==="checkout.session.completed";

/* billing events */
const isInvoiceSucceeded=(t:string)=>t==="invoice.payment_succeeded";
const isInvoiceFailed=(t:string)=>t==="invoice.payment_failed";
const isTrialWillEnd=(t:string)=>t==="customer.subscription.trial_will_end";
const isInvoiceFinalized=(t:string)=>t==="invoice.finalized";

/* idempotent queue insert */
async function enqueueEmailOnce(sb:any,args:{
  idempotency_key:string;
  to_email:string;
  category:"system"|"billing"|"support";
  source:string;
  subject:string;
  html:string;
  text:string;
}){
  const fromBilling=Deno.env.get("EMAIL_FROM_BILLING")||"billing@digitizerx.space";
  const fromSystem=Deno.env.get("EMAIL_FROM_SYSTEM")||"noreply@digitizerx.space";
  const replyTo=Deno.env.get("EMAIL_REPLY_TO")||"contact@digitizerx.space";
  const from=args.category==="billing"?fromBilling:fromSystem;

  const {error}=await sb
    .from("email_queue")
    .insert({
      idempotency_key:args.idempotency_key,
      to_email:args.to_email,
      from_email:from,
      reply_to:replyTo,
      subject:args.subject,
      html:args.html,
      text:args.text,
      category:args.category,
      source:args.source,
      status:"queued",
      attempts:0,
      max_attempts:6,
      next_attempt_at:new Date().toISOString()
    });

  if(error){
    const msg=String(error.message||"").toLowerCase();
    if(msg.includes("duplicate")||msg.includes("unique")) return{already:true};
    throw error;
  }
  return{already:false};
}

/* idempotent notification insert */
async function insertNotificationOnce(sb:any,args:{
  auth_uid:string;
  event_id:string|null;
  type:"billing"|"auth"|"system";
  title:string;
  message:string;
  cta_url?:string|null;
  source?:string;
}){
  const payload:any={
    auth_uid:args.auth_uid,
    source:args.source||"stripe",
    event_id:args.event_id,
    type:args.type,
    title:args.title,
    message:args.message,
    cta_url:args.cta_url||null
  };

  const {error}=await sb.from("notifications").insert(payload);

  if(error){
    const msg=String(error.message||"").toLowerCase();
    if(msg.includes("duplicate")||msg.includes("unique")) return{already:true};
    throw error;
  }
  return{already:false};
}

const toIsoFromSec=(sec:any)=>{
  const n=Number(sec);
  if(!Number.isFinite(n)||n<=0) return null;
  return new Date(n*1000).toISOString();
};

const pickPeriodEndIso=(sub:Stripe.Subscription)=>{
  const endSec=
    (sub as any)?.current_period_end ??
    (sub as any)?.items?.data?.[0]?.current_period_end ??
    null;
  return toIsoFromSec(endSec);
};

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS"){
    return new Response("ok",{headers:corsHeaders});
  }

  try{
    const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
    const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
    const stripeSecret=Deno.env.get("STRIPE_SECRET_KEY")||"";
    const webhookSecret=Deno.env.get("STRIPE_WEBHOOK_SECRET")||"";

    if(!supabaseUrl||!serviceKey) return json(500,{error:"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"});
    if(!stripeSecret) return json(500,{error:"Missing STRIPE_SECRET_KEY"});
    if(!webhookSecret) return json(500,{error:"Missing STRIPE_WEBHOOK_SECRET (must be whsec_...)"});

    const stripe=new Stripe(stripeSecret,{apiVersion:"2023-10-16"});
    const baseUrl=appUrl();

    const sig=req.headers.get("stripe-signature")||"";
    const rawBody=await req.text();

    let event:Stripe.Event;
    try{
      event=await stripe.webhooks.constructEventAsync(rawBody,sig,webhookSecret);
    }catch(e:any){
      return json(400,{error:"Invalid signature",reason:e?.message||String(e)});
    }

    const sb=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false}});
    const type=safeTrim(event.type);

    const resolveUserIdFromCustomer=async(customerId:string|null)=>{
      if(!customerId) return null;
      try{
        const cust=await stripe.customers.retrieve(customerId);
        const md=(cust as any)?.metadata||{};
        return safeTrim(md?.user_id)||null;
      }catch{
        return null;
      }
    };

    const pickEmail=async(args:{userId?:string|null;stripeEmail?:string|null;customerId?:string|null;})=>{
      const stripeEmail=safeTrim(args.stripeEmail)||"";
      if(stripeEmail) return stripeEmail;

      const userId=safeTrim(args.userId)||"";
      if(userId){
        try{
          const {data:p}=await sb
            .from("user_profiles")
            .select("email")
            .eq("user_id",userId)
            .maybeSingle();
          const pe=safeTrim(p?.email)||"";
          if(pe) return pe;
        }catch{}
      }

      const customerId=safeTrim(args.customerId)||"";
      if(customerId){
        try{
          const cust=await stripe.customers.retrieve(customerId);
          const ce=safeTrim((cust as any)?.email);
          if(ce) return ce;
        }catch{}
      }

      return "";
    };

    const upsertUserSub=async(args:{
      userId:string;
      plan:string;
      status:string;
      currentPeriodEndIso:string|null;
      stripeCustomerId?:string|null;
      stripeSubscriptionId?:string|null;
    })=>{
      const payload:any={
        auth_uid:args.userId,
        plan:args.plan,
        status:args.status,
        updated_at:new Date().toISOString()
      };

      // ✅ don't overwrite a known period_end with null
      if(args.currentPeriodEndIso) payload.current_period_end=args.currentPeriodEndIso;

      if(args.stripeCustomerId) payload.stripe_customer_id=args.stripeCustomerId;
      if(args.stripeSubscriptionId) payload.stripe_subscription_id=args.stripeSubscriptionId;

      const {error}=await sb
        .from("user_subscriptions")
        .upsert(payload,{onConflict:"auth_uid"});

      if(error) throw error;
    };

    const upsertBothFromSubscription=async(sub:Stripe.Subscription,meta?:any)=>{
      const customerId=typeof sub.customer==="string"?sub.customer:(sub.customer as any)?.id||null;
      const priceId=(sub as any)?.items?.data?.[0]?.price?.id||null;
      const endIso=pickPeriodEndIso(sub);

      let userId=safeTrim((sub.metadata as any)?.user_id)||safeTrim(meta?.user_id)||null;
      let email=safeTrim((sub.metadata as any)?.email)||safeTrim(meta?.email)||null;

      if(!userId&&customerId){
        userId=await resolveUserIdFromCustomer(customerId);
      }

      if(!userId&&customerId){
        try{
          const {data:row}=await sb
            .from("subscriptions")
            .select("user_id,email")
            .eq("stripe_customer_id",customerId)
            .order("created_at",{ascending:false})
            .limit(1)
            .maybeSingle();

          if(row?.user_id) userId=row.user_id;
          if(!email&&row?.email) email=row.email;
        }catch{}
      }

      if(!userId){
        return{userId:null,email:email||null,customerId,subId:sub.id,plan:null,status:null,endIso};
      }

      const status=String(sub.status||"").toLowerCase();
      const plan=normPlan((sub.metadata as any)?.plan||meta?.plan||"pro");

      // ✅ subscriptions table (debug + source-of-truth)
      const subPayload:any={
        user_id:userId,
        email:email||null,
        stripe_customer_id:customerId,
        stripe_subscription_id:sub.id,
        status:String(sub.status||""),
        price_id:priceId,
        cancel_at_period_end:Boolean(sub.cancel_at_period_end),
        updated_at:new Date().toISOString()
      };
      if(endIso) subPayload.current_period_end=endIso;

      const {error}=await sb
        .from("subscriptions")
        .upsert(subPayload,{onConflict:"stripe_subscription_id"});
      if(error) throw error;

      // ✅ fast ACL table
      await upsertUserSub({
        userId:String(userId),
        plan,
        status,
        currentPeriodEndIso:endIso,
        stripeCustomerId:customerId,
        stripeSubscriptionId:sub.id
      });

      return{userId:String(userId),email:email||null,customerId,subId:sub.id,plan,status,endIso};
    };

    const cancelFromSubscription=async(sub:Stripe.Subscription)=>{
      const stripeSubId=sub.id;
      const customerId=typeof sub.customer==="string"?sub.customer:(sub.customer as any)?.id||null;

      try{
        await sb
          .from("subscriptions")
          .update({status:"canceled",updated_at:new Date().toISOString()})
          .eq("stripe_subscription_id",stripeSubId);
      }catch{}

      let userId=safeTrim((sub.metadata as any)?.user_id)||null;
      if(!userId&&customerId){
        userId=await resolveUserIdFromCustomer(customerId);
      }

      if(userId){
        await upsertUserSub({
          userId:String(userId),
          plan:normPlan((sub.metadata as any)?.plan||"pro"),
          status:"canceled",
          currentPeriodEndIso:null,
          stripeCustomerId:customerId,
          stripeSubscriptionId:stripeSubId
        });
      }
    };

    /* ---------------- Billing handlers (ENQUEUE + NOTIFY) ---------------- */

    if(isInvoiceFinalized(type)){
      const inv=event.data.object as Stripe.Invoice;

      const customerId=typeof inv.customer==="string"?inv.customer:(inv.customer as any)?.id||null;
      const subId=typeof inv.subscription==="string"?inv.subscription:null;

      const userId=await resolveUserIdFromCustomer(customerId);
      const to=await pickEmail({userId,customerId,stripeEmail:safeTrim((inv as any)?.customer_email)||""});

      const hosted=safeTrim((inv as any)?.hosted_invoice_url);
      const pdf=safeTrim((inv as any)?.invoice_pdf);

      if(to){
        const subject="DigitizerX Invoice Ready";
        const htmlBody=[
          "Your invoice is ready.",
          hosted?btn(hosted,"View Invoice"):"",
          pdf?`<div style="margin-top:10px;"><a href="${pdf}">Download PDF</a></div>`:"",
          `<div style="margin-top:10px;font-size:12px;color:#64748b;">Subscription: ${subId||"-"} • Customer: ${customerId||"-"}</div>`
        ].join("");

        const text=textBlock([
          "DigitizerX Invoice Ready",
          "",
          "Your invoice is ready.",
          hosted?`View invoice: ${hosted}`:"",
          pdf?`Download PDF: ${pdf}`:"",
          "",
          `Subscription: ${subId||"-"}`,
          `Customer: ${customerId||"-"}`
        ]);

        await enqueueEmailOnce(sb,{
          idempotency_key:`${event.id}:invoice_finalized`,
          to_email:to,
          category:"billing",
          source:"stripe",
          subject,
          html:brandShell("Invoice ready",htmlBody),
          text
        });
      }

      if(userId){
        await insertNotificationOnce(sb,{
          auth_uid:userId,
          event_id:event.id,
          type:"billing",
          title:"Invoice ready",
          message:"Your DigitizerX invoice is ready to view or download.",
          cta_url:hosted||pdf||`${baseUrl}/pricing`
        });
      }

      return json(200,{received:true,type,event_id:event.id,handled:"invoice.finalized"});
    }

    if(isInvoiceSucceeded(type)){
      const inv=event.data.object as Stripe.Invoice;

      const customerId=typeof inv.customer==="string"?inv.customer:(inv.customer as any)?.id||null;
      const subId=typeof inv.subscription==="string"?inv.subscription:null;

      const userId=await resolveUserIdFromCustomer(customerId);
      const to=await pickEmail({userId,customerId,stripeEmail:safeTrim((inv as any)?.customer_email)||""});

      const hosted=safeTrim((inv as any)?.hosted_invoice_url);
      const pdf=safeTrim((inv as any)?.invoice_pdf);
      const amt=money((inv as any)?.amount_paid,(inv as any)?.currency);

      // ✅ re-sync from Stripe canonical subscription (ensures period_end is present)
      if(subId){
        try{
          const sub=await stripe.subscriptions.retrieve(subId);
          await upsertBothFromSubscription(sub);
        }catch{}
      }

      if(to){
        const subject="DigitizerX Payment received";
        const htmlBody=[
          "We received your payment.",
          `<div style="margin-top:10px;"><b>Amount:</b> ${amt}</div>`,
          hosted?btn(hosted,"View Receipt / Invoice"):"",
          pdf?`<div style="margin-top:10px;"><a href="${pdf}">Download PDF</a></div>`:"",
          `<div style="margin-top:10px;font-size:12px;color:#64748b;">Subscription: ${subId||"-"} • Customer: ${customerId||"-"}</div>`
        ].join("");

        const text=textBlock([
          "DigitizerX Payment received",
          "",
          "We received your payment.",
          `Amount: ${amt}`,
          hosted?`Receipt/Invoice: ${hosted}`:"",
          pdf?`PDF: ${pdf}`:"",
          "",
          `Subscription: ${subId||"-"}`,
          `Customer: ${customerId||"-"}`
        ]);

        await enqueueEmailOnce(sb,{
          idempotency_key:`${event.id}:invoice_payment_succeeded`,
          to_email:to,
          category:"billing",
          source:"stripe",
          subject,
          html:brandShell("Payment received",htmlBody),
          text
        });
      }

      if(userId){
        await insertNotificationOnce(sb,{
          auth_uid:userId,
          event_id:event.id,
          type:"billing",
          title:"Payment received",
          message:`Payment received (${amt}).`,
          cta_url:hosted||pdf||`${baseUrl}/pricing`
        });
      }

      return json(200,{received:true,type,event_id:event.id,handled:"invoice.payment_succeeded"});
    }

    if(isInvoiceFailed(type)){
      const inv=event.data.object as Stripe.Invoice;

      const customerId=typeof inv.customer==="string"?inv.customer:(inv.customer as any)?.id||null;
      const subId=typeof inv.subscription==="string"?inv.subscription:null;

      const userId=await resolveUserIdFromCustomer(customerId);
      const to=await pickEmail({userId,customerId,stripeEmail:safeTrim((inv as any)?.customer_email)||""});

      const hosted=safeTrim((inv as any)?.hosted_invoice_url);
      const nextAttempt=(inv as any)?.next_payment_attempt
        ?new Date((inv as any).next_payment_attempt*1000).toISOString()
        :"";
      const amtDue=money((inv as any)?.amount_due,(inv as any)?.currency);

      if(to){
        const subject="DigitizerX payment issue — action needed";
        const htmlBody=[
          "We couldn’t process your recent payment. Please update your billing method to avoid service interruption.",
          `<div style="margin-top:10px;"><b>Amount due:</b> ${amtDue}</div>`,
          hosted?btn(hosted,"Open Invoice / Update Payment"):btn(`${baseUrl}/pricing`,"Open Billing"),
          nextAttempt?`<div style="margin-top:10px;font-size:12px;color:#64748b;">Next retry: ${nextAttempt}</div>`:"",
          `<div style="margin-top:10px;font-size:12px;color:#64748b;">Subscription: ${subId||"-"} • Customer: ${customerId||"-"}</div>`
        ].join("");

        const text=textBlock([
          "DigitizerX payment issue — action needed",
          "",
          "We couldn’t process your recent payment.",
          `Amount due: ${amtDue}`,
          hosted?`Update payment: ${hosted}`:`Open billing: ${baseUrl}/pricing`,
          nextAttempt?`Next retry: ${nextAttempt}`:"",
          "",
          `Subscription: ${subId||"-"}`,
          `Customer: ${customerId||"-"}`
        ]);

        await enqueueEmailOnce(sb,{
          idempotency_key:`${event.id}:invoice_payment_failed`,
          to_email:to,
          category:"billing",
          source:"stripe",
          subject,
          html:brandShell("Payment failed",htmlBody),
          text
        });
      }

      if(userId){
        await insertNotificationOnce(sb,{
          auth_uid:userId,
          event_id:event.id,
          type:"billing",
          title:"Payment failed",
          message:"Payment failed. Please update billing to avoid interruption.",
          cta_url:hosted||`${baseUrl}/pricing`
        });
      }

      return json(200,{received:true,type,event_id:event.id,handled:"invoice.payment_failed"});
    }

    if(isTrialWillEnd(type)){
      const sub=event.data.object as Stripe.Subscription;
      const customerId=typeof sub.customer==="string"?sub.customer:(sub.customer as any)?.id||null;

      const userId=safeTrim((sub.metadata as any)?.user_id)||await resolveUserIdFromCustomer(customerId);
      const stripeEmail=safeTrim((sub.metadata as any)?.email)||"";
      const to=await pickEmail({userId,customerId,stripeEmail});

      const trialEnd=sub.trial_end?new Date(sub.trial_end*1000).toISOString():"";

      if(to){
        const subject="DigitizerX trial ending soon";
        const htmlBody=[
          "Your trial is ending soon.",
          trialEnd?`<div style="margin-top:10px;"><b>Trial ends:</b> ${trialEnd}</div>`:"",
          btn(`${baseUrl}/pricing`,"Choose a plan"),
          `<div style="margin-top:10px;font-size:12px;color:#64748b;">Subscription: ${sub.id} • Customer: ${customerId||"-"}</div>`
        ].join("");

        const text=textBlock([
          "DigitizerX trial ending soon",
          "",
          "Your trial is ending soon.",
          trialEnd?`Trial ends: ${trialEnd}`:"",
          `Choose a plan: ${baseUrl}/pricing`,
          "",
          `Subscription: ${sub.id}`,
          `Customer: ${customerId||"-"}`
        ]);

        await enqueueEmailOnce(sb,{
          idempotency_key:`${event.id}:trial_will_end`,
          to_email:to,
          category:"billing",
          source:"stripe",
          subject,
          html:brandShell("Trial ending",htmlBody),
          text
        });
      }

      if(userId){
        await insertNotificationOnce(sb,{
          auth_uid:userId,
          event_id:event.id,
          type:"billing",
          title:"Trial ending soon",
          message:trialEnd
            ?`Your trial ends on ${trialEnd}. Choose a plan to continue.`
            :"Your trial is ending soon. Choose a plan to continue.",
          cta_url:`${baseUrl}/pricing`
        });
      }

      return json(200,{received:true,type,event_id:event.id,handled:"customer.subscription.trial_will_end"});
    }

    /* -------- subscription sync logic -------- */

    if(isCheckoutCompleted(type)){
      const session=event.data.object as Stripe.Checkout.Session;

      const subId=typeof session.subscription==="string"?session.subscription:null;
      const customerId=typeof session.customer==="string"?session.customer:null;

      const md=(session.metadata as any)||{};
      const userId=safeTrim(md?.user_id)||null;

      if(!subId){
        return json(200,{received:true,type,event_id:event.id,warning:"missing subscription id"});
      }

      if(customerId&&userId){
        try{
          const cust=await stripe.customers.retrieve(customerId);
          const existingUid=safeTrim((cust as any)?.metadata?.user_id);
          if(!existingUid){
            await stripe.customers.update(customerId,{metadata:{...(cust as any)?.metadata,user_id:userId}});
          }
        }catch{}
      }

      // ✅ use canonical subscription object
      const sub=await stripe.subscriptions.retrieve(subId);
      const emailFromSession=safeTrim(md?.email)||safeTrim((session.customer_details as any)?.email)||"";

      await upsertBothFromSubscription(sub,{...md,email:emailFromSession});

      return json(200,{received:true,type,event_id:event.id,handled:"checkout.session.completed"});
    }

    if(isSubEvent(type)){
      const rawSub=event.data.object as Stripe.Subscription;

      // ✅ always re-fetch canonical subscription (prevents missing fields in event payload)
      let sub:Stripe.Subscription=rawSub;
      try{
        sub=await stripe.subscriptions.retrieve(rawSub.id);
      }catch{}

      if(type==="customer.subscription.deleted"){
        await cancelFromSubscription(sub);
      }else{
        await upsertBothFromSubscription(sub);
      }

      return json(200,{received:true,type,event_id:event.id});
    }

    return json(200,{received:true,type,event_id:event.id,ignored:true});
  }catch(e:any){
    return json(500,{error:e?.message||String(e)});
  }
});