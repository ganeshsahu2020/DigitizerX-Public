// src/lib/plcClient.js
// Single source of truth for the PLC Gateway base URL.

const pick=(v)=>typeof v==="string"?v.trim():"";

// Optional runtime override (e.g., set in devtools: window.__DX_GATEWAY_URL="http://127.0.0.1:5122")
const runtimeOverride=typeof window!=="undefined"?pick(window.__DX_GATEWAY_URL):"";
// Build-time env (Vite)
const envBase=pick(import.meta.env.VITE_GATEWAY_URL||"");

// Final base URL (runtime wins)
export const GATEWAY_BASE=runtimeOverride||envBase;

// Return a stable object when not configured to avoid crashes
const notConfigured=()=>({status:"SKIPPED",reason:"PLC gateway not configured"});

// GET /api/Plc/read?tag=TAG_NAME
export const readPlcTag=async(tag,{userId,userName}={})=>{
  if(!GATEWAY_BASE){ return notConfigured(); }
  const url=`${GATEWAY_BASE}/api/Plc/read?tag=${encodeURIComponent(tag)}`;
  const headers={
    "Accept":"application/json",
    ...(userId?{"X-DX-UserId":userId}:{}),
    ...(userName?{"X-DX-UserName":userName}:{})
  };
  const res=await fetch(url,{method:"GET",headers});
  if(!res.ok){
    const text=await res.text();
    throw new Error(`PLC read failed: ${res.status} ${text}`);
  }
  return res.json(); // {tag,value}
};

// POST /api/Plc/write
export const writePlcTag=async({tag,value,equipmentId,ioId,tagKey,reason,userId,userName})=>{
  if(!GATEWAY_BASE){ return notConfigured(); }
  const url=`${GATEWAY_BASE}/api/Plc/write`;
  const body={
    tag,value,equipmentId,ioId,
    tagKey:tagKey||tag,
    reason:reason||"Write from React MES UI"
  };
  const headers={"Accept":"application/json","Content-Type":"application/json"};
  if(userId){ headers["X-DX-UserId"]=userId; }
  if(userName){ headers["X-DX-UserName"]=userName; }

  const res=await fetch(url,{method:"POST",headers,body:JSON.stringify(body)});
  if(!res.ok){
    const text=await res.text();
    throw new Error(`PLC write failed: ${res.status} ${text}`);
  }
  return res.json(); // {status:"OK",tag:"BALANCE_NET_WEIGHT"}
};
