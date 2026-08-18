import React from"react";

export default function Meta({label,value}){
  return(
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="text-xs tracking-[0.14em] uppercase text-slate-500">{label}</div>
      <div className="mt-1 text-sm text-slate-200 break-words">{value||"—"}</div>
    </div>
  );
}