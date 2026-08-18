// supabase/functions/create-checkout-session/index.ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type",
  "Access-Control-Allow-Methods":"POST,OPTIONS"
};

const safeTrim=(v:any)=>String(v??"").trim();

const safePath=(value:any)=>{
  const s=String(value??"").trim();
  if(!s.startsWith("/")) return"/dashboard";
  if(s.startsWith("//")) return"/dashboard";
  return s;
};

const json=(status:number,data:any)=>new Response(JSON.stringify(data),{
  status,
  headers:{...corsHeaders,"Content-Type":"application/json"}
});

const normPlan=(p:any)=>{
  const s=safeTrim(p).toLowerCase();
  if(!s) return "starter";
  if(["pro","pro-weekly","pro-monthly","pro-yearly"].includes(s)) return "pro";
  if(["enterprise","ent","enterprise-custom"].includes(s)) return "enterprise";
  return s;
};

const normPeriod=(p:any)=>{
  const s=safeTrim(p).toLowerCase();
  if(["weekly","week"].includes(s)) return "weekly";
  if(["monthly","month"].includes(s)) return "monthly";
  if(["yearly","year","annual"].includes(s)) return "yearly";
  return "monthly";
};

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});

  try{
    const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
    const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
    const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
    const stripeSecret=Deno.env.get("STRIPE_SECRET_KEY")||"";
    const appUrl=(Deno.env.get("APP_URL")||"").replace(/\/$/,"");

    if(!supabaseUrl||!serviceKey) return json(500,{error:"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"});
    if(!anonKey) return json(500,{error:"Missing SUPABASE_ANON_KEY"});
    if(!stripeSecret) return json(500,{error:"Missing STRIPE_SECRET_KEY"});
    if(!appUrl) return json(500,{error:"Missing APP_URL (example: https://digitizerx.space)"});

    const authHeader=req.headers.get("Authorization")||"";
    const jwt=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
    if(!jwt) return json(401,{error:"Missing Authorization bearer token"});

    const userClient=createClient(supabaseUrl,anonKey,{
      auth:{persistSession:false},
      global:{headers:{Authorization:`Bearer ${jwt}`}}
    });

    const {data:{user},error:uErr}=await userClient.auth.getUser();
    if(uErr||!user) return json(401,{error:"Invalid user session"});

    const sb=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false}});

    const body=await req.json().catch(()=>({}));
    const priceId=safeTrim(body?.price_id);
    const returnTo=safePath(body?.return_to||"/dashboard");

    const md=body?.metadata||{};
    const plan=normPlan(md?.plan||"pro");
    const period=normPeriod(md?.period||"monthly");
    const priceKey=safeTrim(md?.price_key||"")||"";

    if(!priceId) return json(400,{error:"Missing price_id"});

    const stripe=new Stripe(stripeSecret,{apiVersion:"2023-10-16"});

    let customerId:string|null=null;

    try{
      const {data:us}=await sb
        .from("user_subscriptions")
        .select("stripe_customer_id")
        .eq("auth_uid",user.id)
        .maybeSingle();
      if(us?.stripe_customer_id) customerId=String(us.stripe_customer_id);
    }catch{}

    if(!customerId){
      try{
        const {data:existing}=await sb
          .from("subscriptions")
          .select("stripe_customer_id")
          .eq("user_id",user.id)
          .order("created_at",{ascending:false})
          .limit(1)
          .maybeSingle();
        if(existing?.stripe_customer_id) customerId=String(existing.stripe_customer_id);
      }catch{}
    }

    if(!customerId){
      const cust=await stripe.customers.create({
        email:user.email||undefined,
        metadata:{user_id:user.id}
      });
      customerId=cust.id;
    }else{
      try{
        const cust=await stripe.customers.retrieve(customerId);
        const existingUid=safeTrim((cust as any)?.metadata?.user_id);
        if(!existingUid){
          await stripe.customers.update(customerId,{
            metadata:{...(cust as any)?.metadata,user_id:user.id}
          });
        }
      }catch{}
    }

    try{
      await sb
        .from("user_subscriptions")
        .upsert({
          auth_uid:user.id,
          plan,
          status:"pending",
          stripe_customer_id:customerId,
          updated_at:new Date().toISOString()
        },{onConflict:"auth_uid"});
    }catch(e:any){
      console.log("[checkout] user_subscriptions upsert failed:",e?.message||String(e));
    }

    const successUrl=`${appUrl}/pricing?success=1&returnTo=${encodeURIComponent(returnTo)}`;
    const cancelUrl=`${appUrl}/pricing?canceled=1&returnTo=${encodeURIComponent(returnTo)}`;

    const checkout=await stripe.checkout.sessions.create({
      mode:"subscription",
      customer:customerId||undefined,
      line_items:[{price:priceId,quantity:1}],
      success_url:successUrl,
      cancel_url:cancelUrl,
      allow_promotion_codes:true,
      metadata:{
        user_id:user.id,
        email:user.email||"",
        plan,
        period,
        price_id:priceId,
        price_key:priceKey,
        app:safeTrim(md?.app||"digitizerxui")
      },
      subscription_data:{
        metadata:{
          user_id:user.id,
          email:user.email||"",
          plan,
          period,
          price_id:priceId,
          price_key:priceKey,
          app:safeTrim(md?.app||"digitizerxui")
        }
      },
      client_reference_id:user.id
    });

    if(!checkout?.url) return json(500,{error:"Stripe did not return checkout.url"});
    return json(200,{url:checkout.url});
  }catch(e:any){
    return json(400,{error:e?.message||String(e)});
  }
});