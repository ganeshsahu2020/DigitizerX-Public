// src/components/ai/AgenticAssistantPanel.jsx
import React,{useMemo,useState,useCallback}from"react";
import {MessageCircle,Lightbulb,Info,ChevronDown,ChevronUp,ClipboardList,X}from"lucide-react";

import {Card}from"../ui/card";
import Button from"../ui/button";

const toArray=(v)=>{
  if(!v) return [];
  return Array.isArray(v)?v:[v];
};

/* ---------- small helpers for snapshot summary ---------- */
const safeDate=(v)=>{
  if(!v) return null;
  const d=new Date(v);
  if(Number.isNaN(d.getTime())) return null;
  return d;
};
const daysUntilLocal=(v)=>{
  const d=safeDate(v);
  if(!d) return null;
  const one=24*60*60*1000;
  const diff=Math.ceil((d.getTime()-Date.now())/one);
  return diff;
};
const summarizeMaterials=(rows)=>{
  const src=Array.isArray(rows)?rows:[];
  let total=0,exp=0,expSoon=0,retDue=0,retSoon=0;
  for(const r of src){
    total++;
    const de=daysUntilLocal(r?.exp_date);
    const dr=daysUntilLocal(r?.next_inspection_date);

    if(de!=null){
      if(de<0) exp++;
      else if(de<=15) expSoon++;
    }
    if(dr!=null){
      if(dr<0) retDue++;
      else if(dr<=15) retSoon++;
    }
  }
  return{total,exp,expSoon,retDue,retSoon};
};

export default function AgenticAssistantPanel({currentRoute,activePo,currentUserRole,materialSnapshot,onClose}){
  const[open,setOpen]=useState(true);
  const[dismissed,setDismissed]=useState(false);

  const roles=useMemo(()=>{
    const arr=toArray(currentUserRole)
      .map((r)=>String(r||"").trim())
      .filter(Boolean);
    return arr.length?arr:["Operator"];
  },[currentUserRole]);

  const primaryRole=roles[0];

  const isQaOrApprover=useMemo(()=>{
    const up=roles.map((r)=>r.toUpperCase());
    return up.includes("QA")||up.includes("APPROVER");
  },[roles]);

  const routeHint=useMemo(()=>{
    const path=(currentRoute||"").toLowerCase();
    if(path.includes("pallet")) return "Palletization • Put-away & FEFO/FIFO decisions";
    if(path.includes("material")&&path.includes("inward")) return "Material Inward • GRN, labels, and first put-in decisions";
    if(path.includes("qc")) return "Quality • QC status, retest and expiry oversight";
    return currentRoute||"Application Context";
  },[currentRoute]);

  const poText=activePo?String(activePo):null;

  const snapshotSummary=useMemo(()=>summarizeMaterials(materialSnapshot),[materialSnapshot]);

  const suggestionBlocks=useMemo(()=>{
    const blocks=[];

    blocks.push({
      title:"Check location health",
      items:[
        "Review FEFO/FIFO policy and confirm high-risk lots are at the front.",
        "Scan recent labels to confirm status matches physical pallet cards.",
        "Use QC status to prioritize QUARANTINE/RESTRICTED vs UNRESTRICTED material."
      ]
    });

    if(isQaOrApprover){
      blocks.push({
        title:"QA / Approver focus",
        items:[
          "Confirm QC_RELEASED lots have valid retest/expiry and storage conditions.",
          "Review recent location movements for unusual transfers or rapid consume/empty events.",
          "Cross-check put-away reasons against SOP (QC sampling, dispensing, returns, disposal, etc.)."
        ]
      });
    }else{
      blocks.push({
        title:"Operator focus",
        items:[
          "Ensure every PUT IN has a clear movement reason and reference (batch, order, ticket).",
          "Avoid ad-hoc locations for quarantined or rejected material.",
          "Confirm final location on the pallet card before physically moving containers."
        ]
      });
    }

    if(poText){
      blocks.push({
        title:`PO context • ${poText}`,
        items:[
          `Verify all GRN labels for PO ${poText} are fully mapped to locations.`,
          `Check that production returns linked to PO ${poText} are tagged with clear reasons.`,
          `Confirm no rejected/expired lots for PO ${poText} are still mapped IN active locations.`
        ]
      });
    }

    return blocks;
  },[isQaOrApprover,poText]);

  const contextPayload=useMemo(()=>( {
    route:currentRoute||null,
    activePo:poText,
    roles,
    materialSnapshot:{
      total:snapshotSummary.total,
      exp:snapshotSummary.exp,
      expSoon:snapshotSummary.expSoon,
      retDue:snapshotSummary.retDue,
      retSoon:snapshotSummary.retSoon
    }
  } ),[currentRoute,poText,roles,snapshotSummary]);

  const handleClose=useCallback(()=>{
    if(onClose){
      onClose();
    }else{
      setDismissed(true);
    }
  },[onClose]);

  if(dismissed) return null;

  return(
    <div className="mt-3">
      <Card className="border-dashed border-sky-300 bg-sky-50/70">
        <div className="px-3 py-2 border-b border-sky-200 flex items-center gap-2">
          <div className="inline-flex items-center gap-2">
            <div className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm">
              <MessageCircle className="w-4 h-4"/>
            </div>
            <div>
              <div className="text-xs font-semibold text-sky-900">DigitizerX Agentic Assistant</div>
              <div className="text-[11px] text-sky-800/80">
                Context-aware helper for this screen (no backend calls yet).
              </div>
            </div>
          </div>

          <Button
            variant="outline"
            className="ml-auto h-7 px-2 text-[11px]"
            onClick={()=>setOpen((v)=>!v)}
            type="button"
          >
            {open?<ChevronUp className="w-3 h-3 mr-1"/>:<ChevronDown className="w-3 h-3 mr-1"/>}
            {open?"Hide":"Show"}
          </Button>

          <Button
            variant="ghost"
            className="ml-2 h-7 w-7 p-0 rounded-full"
            onClick={handleClose}
            title="Close assistant"
            type="button"
          >
            <X className="w-3 h-3"/>
          </Button>
        </div>

        {open?(
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-[2px] rounded-full bg-white text-sky-900 border border-sky-200">
                <ClipboardList className="w-3 h-3"/>
                Route: <span className="font-semibold">{routeHint}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-[2px] rounded-full bg-white text-sky-900 border border-sky-200">
                Role: <span className="font-semibold">{primaryRole}</span>
                {roles.length>1?<span className="text-[10px] opacity-70">(+{roles.length-1} more)</span>:null}
              </span>

              {poText?(
                <span className="inline-flex items-center gap-1 px-2 py-[2px] rounded-full bg-white text-sky-900 border border-sky-200">
                  PO: <span className="font-semibold">{poText}</span>
                </span>
              ):null}

              {snapshotSummary.total>0?(
                <span className="inline-flex items-center gap-1 px-2 py-[2px] rounded-full bg-white text-sky-900 border border-sky-200">
                  {snapshotSummary.total} label(s) here •
                  {snapshotSummary.exp>0?<span>{snapshotSummary.exp} expired</span>:null}
                  {snapshotSummary.expSoon>0?<span>{snapshotSummary.expSoon} exp ≤15d</span>:null}
                  {snapshotSummary.retDue>0?<span>{snapshotSummary.retDue} retest overdue</span>:null}
                  {snapshotSummary.retSoon>0?<span>{snapshotSummary.retSoon} retest ≤15d</span>:null}
                </span>
              ):null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {suggestionBlocks.map((b,idx)=>(
                <div key={`blk-${idx}`} className="rounded-lg border border-sky-100 bg-white/80 px-3 py-2">
                  <div className="flex items-center gap-1 mb-1.5">
                    <Lightbulb className="w-3 h-3 text-amber-500"/>
                    <div className="text-xs font-semibold text-sky-950">{b.title}</div>
                  </div>
                  <ul className="space-y-1 list-disc list-inside text-[11px] text-sky-900/90">
                    {b.items.map((it,i)=>(
                      <li key={`it-${idx}-${i}`}>{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-1 text-[10px] text-sky-900/80 flex items-start gap-1">
              <Info className="w-3 h-3 mt-[2px]"/>
              <div>
                <div className="font-semibold mb-0.5">Debug context (what we would send to an agent):</div>
                <pre className="bg-sky-900/90 text-sky-50 rounded-md px-2 py-1 overflow-x-auto max-h-32">
{JSON.stringify(contextPayload,null,2)}
                </pre>
              </div>
            </div>
          </div>
        ):null}
      </Card>
    </div>
  );
}