// src/utils/plc.api.js

/** Optional runtime override (set from anywhere in your app/devtools):
 *   window.__DX_GATEWAY_URL = "http://127.0.0.1:5122"
 */
const envUrl=(import.meta?.env?.VITE_GATEWAY_URL||"").trim();
const getBaseUrl=()=>(
  (typeof window!=="undefined"&&typeof window.__DX_GATEWAY_URL==="string"&&window.__DX_GATEWAY_URL.trim())
  || envUrl
);

/* Small helpers */
const DEFAULT_TIMEOUT_MS=8000;
const notConfigured=()=>({status:"SKIPPED",reason:"VITE_GATEWAY_URL not set"});
const toJsonSafe=async(res)=>{
  try{ return await res.json(); }catch{ return null; }
};
const withTimeout=async(url,init,ms)=>{
  const controller=new AbortController();
  const id=setTimeout(()=>controller.abort(),ms);
  try{
    return await fetch(url,{...init,signal:controller.signal,mode:"cors"});
  }finally{
    clearTimeout(id);
  }
};

/** Read a PLC tag via the gateway: GET /api/Plc/read?tag=TAG_NAME
 * Returns: {tag,value} on success, or {status:"SKIPPED",reason:"..."} if not configured.
 */
export const readPlcTag=async(tag,{userId,userName,timeoutMs=DEFAULT_TIMEOUT_MS}={})=>{
  const base=getBaseUrl();
  if(!base){ return notConfigured(); }
  if(!tag||typeof tag!=="string"){ throw new Error("PLC read failed: invalid 'tag'"); }

  const url=`${base}/api/Plc/read?tag=${encodeURIComponent(tag)}`;
  const headers={
    "Accept":"application/json",
    ...(userId?{"X-DX-UserId":userId}:{}),
    ...(userName?{"X-DX-UserName":userName}:{})
  };

  let res;
  try{
    res=await withTimeout(url,{method:"GET",headers},timeoutMs);
  }catch(err){
    const msg=err?.name==="AbortError"?"timeout":"network/connectivity";
    throw new Error(`PLC read failed: ${msg}`);
  }

  if(!res.ok){
    const text=await res.text().catch(()=>String(res.status));
    throw new Error(`PLC read failed: ${res.status} ${text}`);
  }

  const data=await toJsonSafe(res);
  if(!data||typeof data!=="object"){ throw new Error("PLC read failed: invalid JSON"); }
  return data; // {tag,value}
};

/** Write a PLC tag: POST /api/Plc/write
 * Body: {tag,value,equipmentId,ioId,tagKey,reason}
 * Returns: {status:"OK",tag:"..."} on success, or {status:"SKIPPED",...} if not configured.
 */
export const writePlcTag=async({
  tag,
  value,
  equipmentId,
  ioId,
  tagKey,
  reason,
  userId,
  userName,
  timeoutMs=DEFAULT_TIMEOUT_MS
})=>{
  const base=getBaseUrl();
  if(!base){ return notConfigured(); }
  if(!tag||typeof tag!=="string"){ throw new Error("PLC write failed: invalid 'tag'"); }

  const url=`${base}/api/Plc/write`;
  const body={
    tag,
    value,
    equipmentId,
    ioId,
    tagKey:tagKey||tag,
    reason:reason||"Write from React MES UI"
  };
  const headers={
    "Accept":"application/json",
    "Content-Type":"application/json",
    ...(userId?{"X-DX-UserId":userId}:{}),
    ...(userName?{"X-DX-UserName":userName}:{})
  };

  let res;
  try{
    res=await withTimeout(url,{method:"POST",headers,body:JSON.stringify(body)},timeoutMs);
  }catch(err){
    const msg=err?.name==="AbortError"?"timeout":"network/connectivity";
    throw new Error(`PLC write failed: ${msg}`);
  }

  if(!res.ok){
    const text=await res.text().catch(()=>String(res.status));
    throw new Error(`PLC write failed: ${res.status} ${text}`);
  }

  const data=await toJsonSafe(res);
  if(!data||typeof data!=="object"){ throw new Error("PLC write failed: invalid JSON"); }
  return data; // {status:"OK",tag:"..."}
};

/** Optional: set a runtime override without rebuilding (useful in dev) */
export const setGatewayUrl=(url)=>{
  if(typeof window!=="undefined"){ window.__DX_GATEWAY_URL=(url||"").trim(); }
};

/** Optional: read the resolved URL (env or runtime override) */
export const getGatewayUrl=()=>getBaseUrl();
