// supabase/functions/_shared/backoff.ts

export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

const BACKOFF_MINUTES=[1,5,15,60,360,1440] as const;

/**
 * Attempts: 0,1,2,3,4,5...
 * Backoff minutes: 1, 5, 15, 60, 360, 1440 (then capped)
 */
export function nextBackoffMinutes(attempts:number){
  const raw=Number(attempts);
  const safe=Number.isFinite(raw)?raw:0;
  const a=Math.max(0,Math.floor(safe));
  const idx=clamp(a,0,BACKOFF_MINUTES.length-1);
  return BACKOFF_MINUTES[idx];
}

export function nextAttemptAtIso(attempts:number){
  const mins=nextBackoffMinutes(attempts);
  const d=new Date(Date.now()+mins*60*1000);
  return d.toISOString();
}