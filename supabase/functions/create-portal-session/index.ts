import"jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from"https://esm.sh/stripe@14.25.0?target=deno";
import{createClient}from"https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type",
  "Access-Control-Allow-Methods":"POST,OPTIONS"
};

const safeTrim=(v:any)=>String(v??"").trim();

const json=(status:number,data:any)=>new Response(JSON.stringify(data),{
  status,
  headers:{...corsHeaders,"Content-Type":"application/json"}
});

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS"){
    return new Response("ok",{headers:corsHeaders});
  }

  if(req.method!=="POST"){
    return json(405,{error:"Method not allowed"});
  }

  try{
    const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
    const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
    const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
    const stripeSecret=Deno.env.get("STRIPE_SECRET_KEY")||"";
    const appUrl=safeTrim(Deno.env.get("APP_URL")||"").replace(/\/$/,"");

    if(!supabaseUrl||!serviceKey){
      return json(500,{error:"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"});
    }
    if(!anonKey){
      return json(500,{error:"Missing SUPABASE_ANON_KEY"});
    }
    if(!stripeSecret){
      return json(500,{error:"Missing STRIPE_SECRET_KEY"});
    }
    if(!appUrl){
      return json(500,{error:"Missing APP_URL (example: https://app.digitizerx.space)"});
    }

    const authHeader=req.headers.get("Authorization")||"";
    const jwt=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
    if(!jwt){
      return json(401,{error:"Missing Authorization bearer token"});
    }

    const userClient=createClient(supabaseUrl,anonKey,{
      auth:{persistSession:false},
      global:{headers:{Authorization:`Bearer ${jwt}`}}
    });

    const {data:{user},error:uErr}=await userClient.auth.getUser();
    if(uErr||!user){
      return json(401,{error:"Invalid user session"});
    }

    const sb=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false}});
    const stripe=new Stripe(stripeSecret,{apiVersion:"2023-10-16"});

    const body=await req.json().catch(()=>({}));
    const returnTo=safeTrim(body?.return_to||"/profile");
    const returnUrl=`${appUrl}${returnTo.startsWith("/")?returnTo:`/${returnTo}`}`;

    let customerId:string|null=null;

    const {data:us,error:usErr}=await sb
      .from("user_subscriptions")
      .select("stripe_customer_id,plan,status")
      .eq("auth_uid",user.id)
      .maybeSingle();

    if(usErr){
      return json(400,{error:usErr.message||"Could not read user_subscriptions"});
    }

    if(us?.stripe_customer_id){
      customerId=safeTrim(us.stripe_customer_id);
    }

    if(!customerId){
      const {data:sub,error:subErr}=await sb
        .from("subscriptions")
        .select("stripe_customer_id")
        .eq("user_id",user.id)
        .order("created_at",{ascending:false})
        .limit(1)
        .maybeSingle();

      if(subErr){
        return json(400,{error:subErr.message||"Could not read subscriptions"});
      }

      if(sub?.stripe_customer_id){
        customerId=safeTrim(sub.stripe_customer_id);
      }
    }

    if(!customerId){
      return json(400,{error:"No Stripe customer found for this account. Subscribe first."});
    }

    const portal=await stripe.billingPortal.sessions.create({
      customer:customerId,
      return_url:returnUrl
    });

    if(!portal?.url){
      return json(400,{error:"Stripe billing portal URL was not returned."});
    }

    return json(200,{url:portal.url});
  }catch(e:any){
    return json(400,{error:e?.message||String(e)});
  }
});