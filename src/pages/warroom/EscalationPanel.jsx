import React from"react";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function EscalationPanel({escList,pickedEscalation,setPickedEscalation}){
  const list=Array.isArray(escList)&&escList.length?escList:[
    {key:"continue",label:"Continue answering"},
    {key:"request_qa",label:"Request QA Head"},
    {key:"request_it",label:"Request IT"},
    {key:"pause_docs",label:"Pause for document retrieval"},
  ];

  return(
    <div className="mt-6">
      <div className="text-xs tracking-[0.18em] uppercase text-slate-400">C. Escalation Decision</div>
      <div className="mt-3 space-y-2">
        {list.map((e)=>(
          <button
            key={e.key}
            type="button"
            onClick={()=>setPickedEscalation(e.key)}
            className={cx(
              "w-full text-left rounded-xl px-3 py-3",
              "border",
              pickedEscalation===e.key
                ?"border-slate-300/40 bg-white/5"
                :"border-white/10 bg-transparent hover:bg-white/[0.03]"
            )}
          >
            <div className="text-sm text-slate-100">{e.label}</div>
          </button>
        ))}
      </div>
    </div>
  );
}