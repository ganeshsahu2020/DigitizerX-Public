// supabase/functions/sampling_complete/index.ts
import {serve}from "https://deno.land/std@0.224.0/http/server.ts";
import {createClient}from "https://esm.sh/@supabase/supabase-js@2";

// CORS (so you can call from your React app)
const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
};

// 🔐 Admin client (SERVICE ROLE) — bypasses RLS for controlled writes
const supabaseAdmin=createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

// (optional but recommended) User-scoped client to read auth user
const ANON_KEY=Deno.env.get("SUPABASE_ANON_KEY")||"";

serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});

  try{
    if(req.method!=="POST"){
      return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    // Body: {sampling_uid:string}
    const body=await req.json().catch(()=>null) as {sampling_uid?:string};
    const sampling_uid=(body?.sampling_uid||"").trim();
    if(!sampling_uid){
      return new Response(JSON.stringify({error:"sampling_uid required"}),{status:400,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    // Identify the caller (must be signed-in) using anon client + Authorization header
    const supabaseUser=createClient(Deno.env.get("SUPABASE_URL")!,ANON_KEY,{
      global:{headers:{Authorization:req.headers.get("Authorization")||""}},
    });
    const {data:authData,error:authErr}=await supabaseUser.auth.getUser();
    if(authErr||!authData?.user){
      return new Response(JSON.stringify({error:"Unauthorized"}),{status:401,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }
    const user=authData.user;
    const userEmail=(user.email||user.user_metadata?.email||"").toLowerCase();
    const userRole=(user.user_metadata?.role||"").toLowerCase();

    // Load the target session using admin client (RLS-safe)
    const {data:session,error:findErr}=await supabaseAdmin
      .from("qc_sampling_session")
      .select("sampling_uid,status,created_by")
      .eq("sampling_uid",sampling_uid)
      .maybeSingle();

    if(findErr||!session){
      return new Response(JSON.stringify({error:"Session not found"}),{status:404,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    // Simple authorization: allow the creator or an admin
    const isOwner=(String(session.created_by||"").toLowerCase()===userEmail);
    const isAdmin=(userRole==="admin");
    if(!isOwner&&!isAdmin){
      return new Response(JSON.stringify({error:"Forbidden"}),{status:403,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    // Idempotent: if already completed, return 200
    if(session.status==="COMPLETED"){
      return new Response(JSON.stringify({ok:true,alreadyCompleted:true}),{status:200,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    // Perform the completion update (service-role client)
    const now=new Date().toISOString();
    const {error:updateErr}=await supabaseAdmin
      .from("qc_sampling_session")
      .update({status:"COMPLETED",completed_at:now,completed_by:userEmail})
      .eq("sampling_uid",sampling_uid);
    if(updateErr){
      return new Response(JSON.stringify({error:updateErr.message}),{status:500,headers:{...corsHeaders,"Content-Type":"application/json"}});
    }

    return new Response(JSON.stringify({ok:true,completed_at:now,completed_by:userEmail}),{status:200,headers:{...corsHeaders,"Content-Type":"application/json"}});
  }catch(e){
    return new Response(JSON.stringify({error:String(e?.message||e)}),{status:500,headers:{...corsHeaders,"Content-Type":"application/json"}});
  }
});
