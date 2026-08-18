// src/components/guards/ProFlowGuard.jsx
import React,{useEffect,useMemo,useState}from"react";
import{useLocation,useNavigate}from"react-router-dom";

import{useAuth}from"../../contexts/AuthContext";
import supabase from"../../utils/supabaseClient";

import{
  getActiveTrack,
  ensureFlowInitialized,
  isStepAllowedStrict
}from"../../utils/proLearningFlow";

import{DEFAULT_TRACK_KEY,getFlowSteps}from"../../config/proFlowConfig";
import{getIsAdmin}from"../../utils/permissions";

const safeTrim=(v)=>String(v??"").trim();

const isAcademyRoute=(pathname)=>{
  const p=String(pathname||"");
  return p==="/academy"||p.startsWith("/academy/");
};

const parseDashKeys=(pathname)=>{
  const parts=String(pathname||"").split("?")[0].split("#")[0].split("/").filter(Boolean);
  const i=parts.indexOf("dashboard");
  if(i<0) return{inDash:false,moduleKey:"",submoduleKey:""};
  const moduleKey=safeTrim(parts[i+1]||"");
  const submoduleKey=safeTrim(parts[i+2]||"");
  return{inDash:true,moduleKey,submoduleKey};
};

const normKey=(v)=>String(v??"")
  .trim()
  .toLowerCase()
  .replace(/_/g,"-");

const FLOW_KEY_ALIASES={
  "daily-verification-log":"dailyverification-log",
  "monthly-calibration-log":"monthlycalibration-log",
  "weight-box-master":"weightbox-master",
  "standard-weight-master":"standardweight-master",
  "monthly-calibration-process":"monthlycalibration-log",
};

const normFlowKey=(k)=>{
  const kk=normKey(k);
  return FLOW_KEY_ALIASES[kk]||kk;
};

async function fetchTrainingCompleted(uid){
  if(!uid) return true;
  try{
    const {data,error}=await supabase
      .from("pro_training_status")
      .select("training_completed")
      .eq("user_id",uid)
      .maybeSingle();

    if(error) return false;
    return !!data?.training_completed;
  }catch{
    return false;
  }
}

export default function ProFlowGuard({children}){
  const location=useLocation();
  const navigate=useNavigate();
  const {ready,session,acl}=useAuth();

  const {inDash,moduleKey,submoduleKey}=useMemo(
    ()=>parseDashKeys(location.pathname),
    [location.pathname]
  );

  const [gateReady,setGateReady]=useState(false);

  useEffect(()=>{
    let live=true;

    const run=async()=>{
      setGateReady(false);

      if(!ready){
        if(live) setGateReady(false);
        return;
      }

      try{
        if(!inDash||!moduleKey||!submoduleKey){
          if(live) setGateReady(true);
          return;
        }

        if(isAcademyRoute(location.pathname)){
          if(live) setGateReady(true);
          return;
        }

        const isAdmin=await getIsAdmin();
        if(isAdmin){
          if(live) setGateReady(true);
          return;
        }

        if(acl?.internal){
          if(live) setGateReady(true);
          return;
        }

        const plan=String(acl?.plan||"starter").toLowerCase();
        const subActive=!!acl?.subActive;
        const isProUser=subActive&&(plan==="pro"||plan==="enterprise");
        if(!isProUser){
          if(live) setGateReady(true);
          return;
        }

        if(!session?.user?.id){
          if(live) setGateReady(true);
          return;
        }

        const uid=session.user.id;
        const done=await fetchTrainingCompleted(uid);

        if(!done){
          const from=`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard";
          navigate("/academy",{
            replace:true,
            state:{
              dxProAcademyRequired:true,
              from
            }
          });
          if(live) setGateReady(true);
          return;
        }

        const active=await getActiveTrack().catch(()=>null);
        const trackKey=safeTrim(active?.trackKey)||DEFAULT_TRACK_KEY;

        const mk=normFlowKey(moduleKey);
        const sk=normFlowKey(submoduleKey);

        const steps=(getFlowSteps(trackKey,mk)||[]).map(normFlowKey);

        if(!steps?.length){
          if(live) setGateReady(true);
          return;
        }

        if(!steps.includes(sk)){
          if(live) setGateReady(true);
          return;
        }

        const prog=await ensureFlowInitialized({trackKey,flowKey:mk});
        const completedSteps=(prog?.completed_steps||[]).map(normFlowKey);

        const ok=isStepAllowedStrict({
          trackKey,
          flowKey:mk,
          stepKey:sk,
          completedSteps
        });

        if(!ok){
          const curKey=normFlowKey(safeTrim(prog?.current_step_key)||safeTrim(steps[0]||""));
          if(curKey){
            navigate(`/dashboard/${mk}/${curKey}`,{replace:true,state:{dxFlowLocked:true}});
          }else{
            navigate("/dashboard",{replace:true});
          }
          if(live) setGateReady(true);
          return;
        }

        if(live) setGateReady(true);
      }catch{
        if(live) setGateReady(true);
      }
    };

    run();
    return()=>{live=false;};
  },[
    ready,
    inDash,
    moduleKey,
    submoduleKey,
    location.pathname,
    location.search,
    location.hash,
    navigate,
    session?.user?.id,
    acl?.plan,
    acl?.subActive,
    acl?.internal
  ]);

  if(!gateReady) return null;
  return <>{children}</>;
}