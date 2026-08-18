import {supabase}from"./supabaseClient";

let _inflight=null;
let _last=null;
let _ts=0;

const TTL=1500;

export async function getSessionSafe({force=false}={}){
  const now=Date.now();
  if(!force&&_last&&(now-_ts)<TTL) return _last;

  if(_inflight) return _inflight;

  _inflight=(async()=>{
    const {data}=await supabase.auth.getSession();
    _last=data?.session||null;
    _ts=Date.now();
    return _last;
  })()
    .finally(()=>{_inflight=null;});

  return _inflight;
}

export async function getAccessTokenSafe(){
  const s=await getSessionSafe();
  return s?.access_token||"";
}

export async function getUserSafe(){
  const s=await getSessionSafe();
  return s?.user||null;
}

export function clearSessionSafe(){
  _last=null;
  _ts=0;
}