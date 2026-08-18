import toast from"react-hot-toast";
import supabase from"../utils/supabaseClient";

const safeTrim=(v)=>String(v??"").trim();

const safePath=(value)=>{
  const s=String(value??"").trim();
  if(!s.startsWith("/")) return"/dashboard";
  if(s.startsWith("//")) return"/dashboard";
  return s;
};

const inferPeriodFromPriceKey=(priceKey)=>{
  const k=String(priceKey||"").toLowerCase();
  if(k.includes("weekly")) return"weekly";
  if(k.includes("yearly")) return"yearly";
  if(k.includes("monthly")) return"monthly";
  return"monthly";
};

export async function createCheckoutSession({
  priceId,
  returnTo="/dashboard",
  plan="pro",
  period=null,
  priceKey=null
}){
  const pid=safeTrim(priceId);
  if(!pid){
    toast.error("Missing priceId");
    return;
  }

  try{
    const {data:{session}={}}=await supabase.auth.getSession();
    if(!session?.access_token){
      toast.error("Please login first");
      return;
    }

    const finalPlan=safeTrim(plan)||"pro";
    const pk=safeTrim(priceKey||"");
    const finalPeriod=safeTrim(period)||inferPeriodFromPriceKey(pk);
    const finalReturnTo=safePath(returnTo);

    const {data,error}=await supabase.functions.invoke("create-checkout-session",{
      body:{
        price_id:pid,
        return_to:finalReturnTo,
        metadata:{
          plan:finalPlan,
          period:finalPeriod,
          price_id:pid,
          price_key:pk||null,
          app:"digitizerxui"
        }
      }
    });

    if(error){
      throw new Error(error.message||"Checkout request failed.");
    }

    if(data?.error){
      throw new Error(data.error);
    }

    const url=data?.url;
    if(!url){
      throw new Error("No checkout URL returned");
    }

    window.location.href=url;
  }catch(e){
    toast.error(e?.message||"Failed to start checkout");
    console.error("[billing] createCheckoutSession failed:",e);
  }
}