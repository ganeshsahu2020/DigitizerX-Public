// src/utils/dxNamingValidator.js
import {TRACKS as PRO_TRACKS,DEFAULT_TRACK_KEY,getFlowSteps}from"../config/proFlowConfig";

import {supabase}from"./supabaseClient";

const rxKebab=/^[a-z0-9]+(-[a-z0-9]+)*$/;

const safeTrim=(v)=>String(v??"").trim();
const toKey=(s)=>(s?s.toLowerCase().replace(/\s+/g,"-"):"");

const toKebab=(s="")=>
  s
    .replace(/([A-Z]+)([A-Z][a-z])/g,"$1-$2")
    .replace(/([a-z0-9])([A-Z])/g,"$1-$2")
    .replace(/[\s_]+/g,"-")
    .toLowerCase();

const normalizeAccessKey=(k)=>{
  const s=safeTrim(k).toLowerCase();
  if(!s) return "";
  if(s.startsWith("admin/")) return s.slice("admin/".length);
  return s;
};

const uniq=(arr)=>Array.from(new Set((arr||[]).filter(Boolean)));

const collectLocalSubmoduleKeys=()=>{
  const modulesGlob=import.meta.glob("../components/submodules/**/*.jsx");
  const keys=[];
  for(const p of Object.keys(modulesGlob)){
    const file=p.split("/").pop()?.replace(/\.jsx$/i,"")||"";
    const key=toKebab(file);
    if(key) keys.push(key);
  }
  return new Set(keys);
};

const collectManualComponentKeys=()=>{
  // If you want to hard-check manual mappings, add keys here.
  // Keeping it lightweight because ModuleRenderer can resolve via autoRegistry too.
  return new Set([
    "dashboard",
    "ai-assistant",
    "templates-admin",
    "landing-one-screen",
    "module-submodule-admin",
    "user-management",
    "role-management",
    "password-management",
    "superadmin-password-reset",
  ]);
};

const formatRowKey=(r)=>{
  const moduleId=safeTrim(r.module_id);
  const routeKey=safeTrim(r.route_key);
  const componentKey=safeTrim(r.component_key)||routeKey;
  const accessKey=normalizeAccessKey(componentKey);
  return{moduleId,routeKey,componentKey,accessKey,submoduleId:safeTrim(r.submodule_id)};
};

const printHeader=()=>{
  console.groupCollapsed("%cDigitizerX Validator","font-weight:700;color:#1d4ed8");
  console.log("Checks: kebab-case keys, route/component mismatches, local component coverage, flow references.");
  console.groupEnd();
};

const printTable=(title,rows)=>{
  if(!rows?.length) return;
  console.groupCollapsed(title+` (${rows.length})`);
  try{console.table(rows);}catch{console.log(rows);}
  console.groupEnd();
};

/**
 * ✅ Keep validator aligned with ModuleRenderer routeAliases
 * This prevents false warnings when runtime can resolve via aliases.
 */
const ROUTE_ALIASES={
  // AI naming
  "ai-assistant":"ai-chat-panel",

  // Admin logical routes
  marketing:"landing-one-screen",
  landingonescreen:"landing-one-screen",
  landing_one_screen:"landing-one-screen",

  templates:"templates-admin",
  templatesadmin:"templates-admin",
  templates_admin:"templates-admin",

  // QC
  "qc-sampling":"sampling",

  // HR
  "hr-document-management":"document-management",

  // Masters
  "subplant-master":"sub-plant-master",

  // Weighing balance (DB compact keys → file-derived kebab keys)
  "weightbox-master":"weight-box-master",
  "standardweight-master":"standard-weight-master",
  "dailyverification-log":"daily-verification-log",

  // MonthlyCalibrationProcess.jsx → "monthly-calibration-process"
  "monthlycalibration-log":"monthly-calibration-process",

  // Common variants
  "superadmin-password-reset":"super-admin-password-reset",
  "purchase-order":"purchase-order-index",
};

const getAlias=(k)=>{
  const kk=normalizeAccessKey(k);
  if(!kk) return"";
  return normalizeAccessKey(ROUTE_ALIASES[kk]||"");
};

const getNoDash=(k)=>{
  const kk=normalizeAccessKey(k);
  return kk?kk.replace(/-/g,""):"";
};

const existsLocalWithResolution=({key,localKeys,manualKeys})=>{
  const k=normalizeAccessKey(key);
  if(!k) return false;

  if(localKeys.has(k)||manualKeys.has(k)) return true;

  const alias=getAlias(k);
  if(alias&&(localKeys.has(alias)||manualKeys.has(alias))) return true;

  const noDash=getNoDash(k);
  if(noDash&&(localKeys.has(noDash)||manualKeys.has(noDash))) return true;

  // Also try no-dash of alias (rare but safe)
  const aliasNoDash=getNoDash(alias);
  if(aliasNoDash&&(localKeys.has(aliasNoDash)||manualKeys.has(aliasNoDash))) return true;

  return false;
};

const resolutionHint=({key})=>{
  const k=normalizeAccessKey(key);
  const alias=getAlias(k);
  if(alias) return`Resolved via alias: "${k}" → "${alias}"`;
  return"";
};

export const validateDigitizerX=async({trackKey=DEFAULT_TRACK_KEY,view="vw_app_modules"}={})=>{
  printHeader();

  const localKeys=collectLocalSubmoduleKeys();
  const manualKeys=collectManualComponentKeys();

  const errors=[];
  const warnings=[];
  const info=[];

  // 1) Pull vw_app_modules
  const res=await supabase
    .from(view)
    .select("*")
    .order("module_sort",{ascending:true})
    .order("submodule_sort",{ascending:true});

  if(res.error){
    console.error("[dxValidator] vw_app_modules query failed:",res.error);
    return{ok:false,error:res.error};
  }

  const rows=(res.data||[]).filter((r)=>r?.submodule_id);
  const normalized=rows.map((r)=>formatRowKey(r));

  // Map: flowKey(module_id) -> steps(route_keys)
  const dbStepsByFlow=new Map();
  const dbAccessKeys=new Set();

  for(const r of normalized){
    if(r.accessKey) dbAccessKeys.add(r.accessKey);
    const fk=r.moduleId;
    if(!dbStepsByFlow.has(fk)) dbStepsByFlow.set(fk,new Set());
    if(r.routeKey) dbStepsByFlow.get(fk).add(r.routeKey);
  }

  // 2) Kebab checks
  for(const r of normalized){
    if(r.moduleId&&!rxKebab.test(r.moduleId)){
      errors.push({type:"invalid_module_id",module_id:r.moduleId,submodule_id:r.submoduleId});
    }
    if(r.routeKey&&!rxKebab.test(r.routeKey)){
      errors.push({type:"invalid_route_key",module_id:r.moduleId,route_key:r.routeKey,submodule_id:r.submoduleId});
    }
    if(r.componentKey&&!rxKebab.test(normalizeAccessKey(r.componentKey))){
      errors.push({type:"invalid_component_key",module_id:r.moduleId,component_key:r.componentKey,submodule_id:r.submoduleId});
    }
  }

  // 3) route_key vs component_key mismatch (warning unless intentional)
  for(const r of normalized){
    const rk=toKey(r.routeKey);
    const ck=toKey(normalizeAccessKey(r.componentKey));
    if(rk&&ck&&rk!==ck){
      warnings.push({
        type:"route_component_mismatch",
        module_id:r.moduleId,
        route_key:r.routeKey,
        component_key:r.componentKey,
        submodule_id:r.submoduleId
      });
    }
  }

  // 4) Local component coverage (auto registry)
  // If DB accessKey isn't found locally (and not in manual list), it’s likely missing or misnamed.
  // ✅ Now checks routeAliases too (Windows-safe; no bridge files by case)
  for(const r of normalized){
    const k=normalizeAccessKey(r.accessKey);
    if(!k) continue;

    const exists=existsLocalWithResolution({key:k,localKeys,manualKeys});
    if(!exists){
      const aliasHint=resolutionHint({key:k});
      warnings.push({
        type:"missing_local_component_for_key",
        key:k,
        module_id:r.moduleId,
        route_key:r.routeKey,
        file_hint:`Expected file under src/components/submodules/**/${k}*.jsx`,
        hint:aliasHint||undefined
      });
    }
  }

  // 5) Flow config checks against DB + local
  const track=PRO_TRACKS?.[trackKey];
  if(!track){
    errors.push({type:"missing_track_in_config",trackKey});
  }else{
    const flowKeys=Object.keys(track.flows||{});
    for(const fk of flowKeys){
      const steps=getFlowSteps(trackKey,fk);
      if(!steps.length){
        warnings.push({type:"empty_flow_steps",trackKey,flowKey:fk});
        continue;
      }

      const dbFlowSteps=dbStepsByFlow.get(fk);
      if(!dbFlowSteps){
        warnings.push({
          type:"flowKey_not_in_db_module_id",
          trackKey,
          flowKey:fk,
          hint:"flowKey must match vw_app_modules.module_id (URL group)"
        });
      }

      for(const sk of steps){
        if(!rxKebab.test(String(sk||""))){
          errors.push({type:"invalid_flow_step_key",trackKey,flowKey:fk,stepKey:sk});
        }

        // DB route exists?
        if(dbFlowSteps&&!dbFlowSteps.has(sk)){
          warnings.push({
            type:"flow_step_missing_in_db_routes",
            trackKey,
            flowKey:fk,
            stepKey:sk,
            hint:`Expected vw_app_modules row with module_id="${fk}" and route_key="${sk}"`
          });
        }

        // Local component exists? (✅ now considers aliases)
        const stepAccessKey=normalizeAccessKey(sk);
        const okLocal=existsLocalWithResolution({key:stepAccessKey,localKeys,manualKeys});
        if(!okLocal){
          const aliasHint=resolutionHint({key:stepAccessKey});
          warnings.push({
            type:"flow_step_missing_local_component",
            trackKey,
            flowKey:fk,
            stepKey:sk,
            file_hint:`Create component file whose toKebab(fileName) becomes "${stepAccessKey}"`,
            hint:aliasHint||undefined
          });
        }
      }
    }
  }

  // 6) Summary
  const ok=errors.length===0;
  const summary={
    ok,
    counts:{errors:errors.length,warnings:warnings.length,info:info.length},
    localComponentKeys:localKeys.size,
    dbRows:normalized.length,
    trackKey
  };

  console.groupCollapsed("%cDX Validator Summary","font-weight:700;color:"+(ok?"#16a34a":"#dc2626"));
  console.log(summary);
  console.groupEnd();

  printTable("❌ Errors",errors);
  printTable("⚠️ Warnings",warnings);

  if(ok&&warnings.length===0){
    console.log("%c✅ DigitizerX naming looks consistent.","font-weight:700;color:#16a34a");
  }else if(ok){
    console.log("%c✅ No errors. Review warnings before expanding flows.","font-weight:700;color:#16a34a");
  }else{
    console.log("%c❌ Fix errors first. Don’t expand flow gating until clean.","font-weight:700;color:#dc2626");
  }

  return{ok,summary,errors,warnings};
};