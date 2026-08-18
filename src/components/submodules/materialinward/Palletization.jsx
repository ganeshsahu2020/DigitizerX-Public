// src/components/submodules/materialinward/Palletization.jsx
import React,{useEffect,useMemo,useRef,useState,useCallback}from"react";
import toast from"react-hot-toast";
import{
  Boxes,
  Building2,
  Factory,
  MapPin,
  PackageSearch,
  QrCode,
  ScanLine,
  ArrowLeftRight,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Info,
  Search,
  X,
  ShieldCheck,
  FlagTriangleRight,
  Bell,
  CalendarClock,
  LockKeyhole,
}from"lucide-react";

import {supabase}from"../../../utils/supabaseClient";
import{getUserSafe}from"../../../utils/authSession";
import{useAuth}from"../../../contexts/AuthContext";
import Button from"../../ui/button";
import{Card}from"../../ui/card";
import Input from"../../ui/input";
import Label from"../../ui/label";
import{Skeleton}from"../../ui/skeleton";
import AgenticAssistantPanel from"../../ai/AgenticAssistantPanel";

import LocationHealthCard from"./LocationHealthCard";
import{summarizeMaterials}from"./materialSnapshotUtils";
import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* ---------------- utils ---------------- */
const nowISO=()=>new Date().toISOString();
const toShort=(s)=>(s??"").toString().trim();
const uniqBy=(arr,keyFn)=>
  Array.from(new Map((arr||[]).map((x)=>[keyFn(x),x])).values());
const chunk=(arr,n)=>
  Array.from(
    {length:Math.ceil((arr||[]).length/n)},
    (_,i)=>(arr||[]).slice(i*n,i*n+n)
  );

const normalizeUid=(s)=>
  toShort(s).replace(/^uid:\s*/i,"").trim().toUpperCase();

const uidCandidates=(input)=>{
  const rawIn=normalizeUid(input).replace(/\s+/g,"");
  const withLbl=rawIn.startsWith("LBL-")?rawIn:`LBL-${rawIn}`;
  const noLbl=rawIn.replace(/^LBL-/,"");

  const expand=(s)=>{
    const noColon=s.replace(/:\d+$/i,"");
    const noOneBlock=s.replace(/-\d+$/i,"");
    const noTwoBlocks=s.replace(/-\d+-\d+$/i,"");
    return[s,noColon,noOneBlock,noTwoBlocks];
  };

  return Array.from(new Set([...expand(withLbl),...expand(noLbl)])).filter(Boolean);
};

const normalizeLoc=(s)=>toShort(s).replace(/^loc:\s*/i,"");
const round3=(n)=>Math.round(Number(n||0)*1000)/1000;
const fixed3=(n)=>Number(n||0).toFixed(3);
const fmtQty=(val,dec=3)=>Number(val??0).toFixed(dec);
const getUid=(r)=>r?.label_uid??r?.uid??"";

/* ---- tones & pills ---- */
const TONE_CLS={
  emerald:"bg-emerald-50 text-emerald-700 border-emerald-200",
  amber:"bg-amber-50 text-amber-700 border-amber-200",
  violet:"bg-violet-50 text-violet-700 border-violet-200",
  rose:"bg-rose-50 text-rose-700 border-rose-200",
  blue:"bg-blue-50 text-blue-700 border-blue-200",
};

const parseDate=(s)=>{
  if(!s)return null;
  const d=new Date(s);
  return Number.isNaN(d.getTime())?null:d;
};
const daysUntil=(s)=>{
  const d=parseDate(s);
  if(!d)return null;
  const one=24*60*60*1000;
  const diff=Math.ceil((d.getTime()-Date.now())/one);
  return diff;
};
const dateBadge=(dateStr,label="Expiry")=>{
  if(!dateStr)return<span>-</span>;
  const d=daysUntil(dateStr);
  let tone="blue";
  let msg=`${label}: ${dateStr}`;

  if(d!=null){
    if(d<0){
      tone="rose";
      msg=`${label}: ${dateStr} • overdue ${Math.abs(d)}d`;
    }else if(d<=15){
      tone="amber";
      msg=`${label}: ${dateStr} • in ${d}d`;
    }
  }
  const toneCls=TONE_CLS[tone]||TONE_CLS.blue;
  return(
    <span className={`inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${toneCls}`}>
      <CalendarClock className="w-3 h-3"/>
      {msg}
    </span>
  );
};

/* normalize view row */
const normalizeViewRow=(d)=>{
  const uid=d?.uid??d?.label_uid;

  const uom_code=d?.uom_code??d?.uom??d?.label_uom??d?.uom_id??null;
  const uom_name=d?.uom_name??d?.uom_base??d?.uom_desc??d?.base_uom??null;
  const uom_display=uom_name||uom_code||null;

  return{
    ...d,
    uid,
    label_uid:uid,

    uom_code,
    uom_name,
    uom_display,
    uom:uom_display??uom_code??d?.uom??null,

    line_no:d?.line_no??d?.grn_line_no??d?.label_line_no??null,

    net_qty:
      d?.net_qty??
      d?.label_net_qty??
      d?.label_qty??
      d?.net_qty_label??
      null,
    num_containers:
      d?.num_containers??
      d?.label_containers??
      d?.num_of_containers??
      null,
    container_index:
      d?.container_index??
      d?.label_container_index??
      d?.container_no??
      null,

    item_batch_no:d?.item_batch_no??d?.item_batch_no_alias??null,

    printed_by:d?.printed_by??d?.label_printed_by??d?.printed_user??null,
    printed_at:d?.printed_at??d?.label_printed_at??null,

    vendor_code:d?.vendor_code??d?.label_vendor_code??null,
    vendor_batch_no:d?.vendor_batch_no??d?.label_vendor_batch_no??null,
    manufacturer:d?.manufacturer??d?.label_manufacturer??null,
    mfg_date:d?.mfg_date??d?.label_mfg_date??null,
    exp_date:d?.exp_date??d?.label_exp_date??null,
    next_inspection_date:
      d?.next_inspection_date??d?.label_next_inspection_date??null,
    storage_condition:
      d?.storage_condition??d?.label_storage_condition??null,
    lr_no:d?.lr_no??d?.label_lr_no??null,
    lr_date:d?.lr_date??d?.label_lr_date??null,
    transporter_name:
      d?.transporter_name??d?.label_transporter_name??null,
    vehicle:d?.vehicle??d?.label_vehicle??null,
    invoice_no:d?.invoice_no??d?.label_invoice_no??null,
  };
};

/* ---- auth / roles ---- */
const extractRoles=(session)=>{
  const r1=session?.user?.app_metadata?.roles??[];
  const r2=session?.user?.user_metadata?.roles??[];
  const raw=[]
    .concat(Array.isArray(r1)?r1:[r1].filter(Boolean))
    .concat(Array.isArray(r2)?r2:[r2].filter(Boolean));

  return Array.from(
    new Set(
      raw
        .map((x)=>String(x||"").trim().toUpperCase())
        .map((x)=>x.replace(/\s+/g,"_"))
    )
  );
};

const pillTone=(status)=>{
  switch((status||"").toUpperCase()){
    case "QC_RELEASED":
    case "UNRESTRICTED":
      return"emerald";
    case "UNDER_QC":
    case "RESTRICTED":
      return"amber";
    case "PROD_RETURNED":
      return"violet";
    case "REJECTED":
      return"rose";
    case "QUARANTINE":
      return"blue";
    default:
      return"blue";
  }
};

const deriveStatus=(row)=>{
  const labelQty=Number(row?.net_qty??0);
  const liveQty=Number(row?.qty??row?.net_qty??0);

  const isPerContainer=row?.container_index!=null;
  const labelC=row?.num_containers!=null?Number(row.num_containers):null;
  let liveC=row?.containers!=null?Number(row.containers):null;

  if(isPerContainer){
    if(liveC==null)liveC=1;
    if(liveC>1)liveC=1;
  }

  let usage="FULL";
  if(row?.status==="OUT"||liveQty===0||(liveC!==null&&liveC===0)){
    usage="EMPTY";
  }else if(
    liveQty<labelQty||
    (labelC!==null&&liveC!==null&&liveC<labelC)
  ){
    usage="PARTIAL";
  }

  const consumed=Math.max(0,labelQty-liveQty);
  const pct=labelQty>0?(liveQty/labelQty)*100:null;

  return{
    usage,
    labelQty,
    liveQty,
    consumedQty:consumed,
    pctRemaining:pct,
    labelContainers:labelC,
    liveContainers:liveC,
  };
};

const containerText=(row)=>{
  const idx=row?.container_index;
  const total=row?.num_containers;
  if(idx!=null&&total!=null)return`${idx} of ${total}`;
  const live=row?.containers;
  if(live!=null&&total!=null)return`${live} / ${total}`;
  return live!=null?String(live):"-";
};

const usagePillClass=(t)=>{
  const tone=t==="FULL"?"emerald":t==="PARTIAL"?"amber":"rose";
  return`inline-flex items-center px-2 py-[2px] rounded border text-xs ${TONE_CLS[tone]}`;
};
const qcPillClass=(status)=>
  `inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${TONE_CLS[pillTone(
    status
  )]}`;

/* ---------------- material reasons ---------------- */
const MAPPED_VIEW="vw_mapped_in_with_dates"; // uses qty+dates from vw_mapped_in_full + vw_palletize_cards
const PUTIN_REASONS=[
  {value:"GRN_RECEIPT_AGAINST_PO",label:"Material Received Against PO"},
  {value:"PRODUCTION_RETURN_UNUSED",label:"Production Return — Unused"},
  {value:"PRODUCTION_RETURN_LEFTOVER",label:"Production Return — Left Over"},
  {value:"REJECTED_RETURN",label:"Rejected — Return to Store"},
  {value:"REWORK_RETURN",label:"Rework / Rescreen Return"},
  {value:"CMO_RETURN",label:"Return from CMO / Third-Party"},
  {value:"INTERPLANT_TRANSFER_IN",label:"Inter-plant / Warehouse Transfer (IN)"},
  {value:"OTHER_PUTIN",label:"Other (Put In)"},
];

const MOVEMENT_REASONS=[
  {value:"QC_SAMPLING",label:"QC Sampling"},
  {value:"DISP_STAGEOUT_RELOC",label:"Stage-out leftover relocate"},
  {value:"DISPENSING",label:"Dispensing for Production Use"},
  {value:"RETURN_TO_VENDOR",label:"Return to Vendor"},
  {value:"REJECTED",label:"Rejected Material"},
  {value:"DAMAGED",label:"Damaged Material"},
  {value:"EXPIRED_OBSOLETE",label:"Expiry / Obsolete Material"},
  {value:"INTERNAL_TRANSFER",label:"Others — Internal Transfer"},
  {value:"SHIP_TO_CMO",label:"Others — Shipment to Third-Party (CMO)"},
  {value:"DISPOSAL",label:"Others — Destruction / Disposal"},
  {value:"RECALL",label:"Others — Recall"},
  {value:"REWORK",label:"Others — Rework"},
  {value:"STABILITY_ISSUANCE",label:"Others — Issuance to Stability Study"},
  {value:"OTHER",label:"Others — Other"},
];

const ALL_REASONS=[...PUTIN_REASONS,...MOVEMENT_REASONS];
const DISP_REASONS=MOVEMENT_REASONS.map((r)=>r.value);
const movementReasonLabel=(code)=>{
  if(!code)return"-";
  const c=String(code).toUpperCase();
  const hit=ALL_REASONS.find((r)=>r.value===c);
  return hit?hit.label:code;
};

/* ---------------- reason guards (GMP realistic) ---------------- */
const isPutInReason=(v)=>
  PUTIN_REASONS.some((r)=>r.value===String(v||"").toUpperCase());

const isMoveReason=(v)=>
  MOVEMENT_REASONS.some((r)=>r.value===String(v||"").toUpperCase());

/* Tiny modal */
const Modal=({open,title,onClose,children,footer})=>{
  if(!open)return null;
  return(
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40"onClick={onClose}/>
      <div className="relative bg-white rounded-xl shadow-xl w-[95%] max-w-4xl">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div className="font-semibold">{title}</div>
          <button className="p-1 rounded hover:bg-slate-100"onClick={onClose}>
            <X className="w-4 h-4"/>
          </button>
        </div>
        <div className="p-4">{children}</div>
        {footer&&<div className="px-4 py-3 border-t bg-slate-50">{footer}</div>}
      </div>
    </div>
  );
};

const relocToneClass=(status)=>{
  const s=(status||"").toUpperCase();
  if(s==="MATCHED"||s==="FULLY_ISSUED"||s==="BATCH_MATCHED")return TONE_CLS.emerald;
  if(s==="MISMATCH"||s==="BATCH_MISMATCH")return TONE_CLS.rose;
  if(s==="PARTIAL_ISSUE"||s==="BATCH_PARTIAL")return TONE_CLS.amber;
  if(s==="NO_RELOC"||s==="NO_ISSUE"||s==="BATCH_NO_RELOC"||s==="BATCH_NO_ISSUE")return TONE_CLS.blue;
  return TONE_CLS.blue;
};

const RelocStatusPill=({label})=>(
  <span
    className={`inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${relocToneClass(
      label
    )}`}
  >
    <ArrowLeftRight className="w-3 h-3"/>
    {label}
  </span>
);

/* -------------------------------------------------------------------------- */
/* RelocationStatusPanel: per-label + per-batch dashboard                     */
/* -------------------------------------------------------------------------- */
const RelocationStatusPanel=({labelUid,materialCode,itemBatchNo,labelQty,refreshKey})=>{
  const [activeTab,setActiveTab]=useState("QC");

  const [qcSummary,setQcSummary]=useState(null);
  const [qcLog,setQcLog]=useState([]);
  const [qcLoading,setQcLoading]=useState(false);
  const [qcError,setQcError]=useState("");

  const [qcBatchSummary,setQcBatchSummary]=useState(null);
  const [qcBatchRows,setQcBatchRows]=useState([]);

  const [dispSummary,setDispSummary]=useState(null);
  const [dispLog,setDispLog]=useState([]);
  const [dispLoading,setDispLoading]=useState(false);
  const [dispError,setDispError]=useState("");

  const [dispBatchSummary,setDispBatchSummary]=useState(null);
  const [dispBatchLog,setDispBatchLog]=useState([]);

  /* =============================== QC side =============================== */
  useEffect(()=>{
    if(!labelUid&&!materialCode&&!itemBatchNo)return;

    const loadQc=async()=>{
      setQcLoading(true);
      setQcError("");
      setQcSummary(null);
      setQcLog([]);
      setQcBatchSummary(null);
      setQcBatchRows([]);

      try{
        if(labelUid){
          const {data:logRows,error:logErr}=await supabase
            .from("vw_qc_sampling_reloc_log_v1")
            .select("*")
            .eq("label_uid",labelUid)
            .order("reloc_event_at",{ascending:false});

          if(logErr){
            if(/relation .* does not exist/i.test(logErr.message||"")){
              setQcError("QC sampling relocation log view not configured.");
            }else{
              throw logErr;
            }
          }else if(logRows&&logRows.length){
            setQcLog(logRows);

            const totalSample=Number(
              logRows.reduce((acc,r)=>acc+Number(r.sample_qty??0),0)              
            );
            const totalReloc=Number(
              logRows.reduce(
                (acc,r)=>acc+Number(r.reloc_qty??0),
                0
              )
            );

            const statusSet=new Set(
              logRows.map((r)=>(r.reloc_status||"").toUpperCase())
            );
            let relocStatus="NO_RELOC";
            if(statusSet.has("MISMATCH"))relocStatus="MISMATCH";
            else if(statusSet.has("MATCHED"))relocStatus="MATCHED";
            else if(totalReloc>0)relocStatus="PARTIAL";

            setQcSummary({
              reloc_status:relocStatus,
              total_sample_mass_kg:totalSample,
              total_reloc_qty:totalReloc,
              reloc_event_count:logRows.length,
            });
          }
        }

        if(materialCode&&itemBatchNo){
          const {data:batchRows,error:batchErr}=await supabase
            .from("vw_qc_sampling_reloc_summary_v1")
            .select("*")
            .eq("material_code",materialCode)
            .eq("item_batch_no",itemBatchNo)
            .order("completed_at",{ascending:true});

          if(batchErr){
            if(/relation .* does not exist/i.test(batchErr.message||"")){
              setQcError((v)=>v||"QC sampling relocation summary view not configured.");
            }else{
              throw batchErr;
            }
          }else if(batchRows&&batchRows.length){
            setQcBatchRows(batchRows);

            const totalSample=Number(
              batchRows.reduce(
                (acc,r)=>acc+Number(r.total_sample_mass_kg??r.total_sample_qty_uom??0),
                0
              )
            );
            const totalReloc=Number(
              batchRows.reduce(
                (acc,r)=>acc+Number(r.total_reloc_qty??0),
                0
              )
            );

            const statusSet=new Set(
              batchRows.map((r)=>(r.reloc_status||"").toUpperCase())
            );

            let batchStatus="BATCH_NO_RELOC";
            if(statusSet.has("MISMATCH"))batchStatus="BATCH_MISMATCH";
            else if(statusSet.has("MATCHED")&&statusSet.size===1)
              batchStatus="BATCH_MATCHED";
            else if(statusSet.has("MATCHED")||statusSet.has("MISMATCH"))
              batchStatus="BATCH_PARTIAL";

            setQcBatchSummary({
              material_code:materialCode,
              item_batch_no:itemBatchNo,
              total_sample:totalSample,
              total_reloc:totalReloc,
              sessions_count:batchRows.length,
              batch_status:batchStatus,
            });
          }
        }
      }catch(e){
        console.warn("QC reloc load error",e);
        setQcError(e?.message||"Failed to load QC relocation");
      }finally{
        setQcLoading(false);
      }
    };

    loadQc();
  },[labelUid,materialCode,itemBatchNo,refreshKey]);

  /* ========================== Dispensing / Issue ========================== */
  useEffect(()=>{
    if(!labelUid&&!materialCode&&!itemBatchNo)return;

    const loadDisp=async()=>{
      setDispLoading(true);
      setDispError("");
      setDispSummary(null);
      setDispLog([]);
      setDispBatchSummary(null);
      setDispBatchLog([]);

      try{
        if(labelUid){
          const {data,error}=await supabase
            .from("material_location_events")
            .select(
              "id,label_uid,event_type,qty,delta_qty,container_count,delta_containers,movement_reason,movement_note,event_at,material_code,item_batch_no,event_ref"
            )
            .eq("label_uid",labelUid)
            .in("movement_reason",DISP_REASONS)
            .order("event_at",{ascending:false});

          if(error){
            if(error.code!=="PGRST116")throw error;
          }else if(data&&data.length){
            const rows=data;
            setDispLog(rows);

            const consumeRows=rows.filter((r)=>{
              const t=String(r.event_type||"").toUpperCase();
              return t==="CONSUME"||t==="CONSUMPTION"||t==="ISSUE";
            });

            const totalDisp=consumeRows.reduce((acc,r)=>{
              const dq=r.delta_qty!=null?Number(r.delta_qty):0;
              const q=r.qty!=null?Number(r.qty):0;
              const val=dq!==0?dq:q;
              return acc+(val||0);
            },0);

            const labelQtyNum=labelQty!=null?Number(labelQty):null;
            let status="NO_ISSUE";
            if(labelQtyNum!=null){
              if(totalDisp<=0.0000001)status="NO_ISSUE";
              else if(totalDisp+0.0005>=labelQtyNum)status="FULLY_ISSUED";
              else status="PARTIAL_ISSUE";
            }else{
              status=totalDisp>0?"PARTIAL_ISSUE":"NO_ISSUE";
            }

            setDispSummary({
              total_dispensed:totalDisp,
              events_count:consumeRows.length,
              status,
            });
          }
        }

        if(materialCode&&itemBatchNo){
          const {data,error}=await supabase
            .from("material_location_events")
            .select(
              "id,label_uid,event_type,qty,delta_qty,container_count,delta_containers,movement_reason,movement_note,event_at,material_code,item_batch_no,event_ref"
            )
            .eq("material_code",materialCode)
            .eq("item_batch_no",itemBatchNo)
            .in("movement_reason",DISP_REASONS)
            .order("event_at",{ascending:false});

          if(error){
            if(error.code!=="PGRST116")throw error;
          }else if(data&&data.length){
            const rows=data;
            setDispBatchLog(rows);

            const consumeRows=rows.filter((r)=>{
              const t=String(r.event_type||"").toUpperCase();
              return t==="CONSUME"||t==="CONSUMPTION"||t==="ISSUE";
            });

            const totalDisp=consumeRows.reduce((acc,r)=>{
              const dq=r.delta_qty!=null?Number(r.delta_qty):0;
              const q=r.qty!=null?Number(r.qty):0;
              const val=dq!==0?dq:q;
              return acc+(val||0);
            },0);

            let status="BATCH_NO_ISSUE";
            if(totalDisp<=0.0000001)status="BATCH_NO_ISSUE";
            else status="BATCH_PARTIAL";

            setDispBatchSummary({
              material_code:materialCode,
              item_batch_no:itemBatchNo,
              total_dispensed:totalDisp,
              events_count:consumeRows.length,
              batch_status:status,
            });
          }
        }
      }catch(e){
        console.warn("Dispensing reloc load error",e);
        setDispError(e?.message||"Failed to load dispensing / issue events");
      }finally{
        setDispLoading(false);
      }
    };

    loadDisp();
  },[labelUid,materialCode,itemBatchNo,labelQty,refreshKey]);

  if(!labelUid&&!materialCode&&!itemBatchNo){
    return(
      <div className="text-xs text-slate-500">
        Relocation / Issue status will appear once a label or batch is available.
      </div>
    );
  }

  return(
    <div className="border rounded-lg p-3 bg-slate-50/60">
      <div className="flex items-center gap-2 mb-2">
        <button
          type="button"
          className={`text-xs px-2 py-1 rounded border ${
            activeTab==="QC"
              ?"bg-white border-blue-500 text-blue-700"
              :"bg-transparent border-transparent text-slate-600"
          }`}
          onClick={()=>setActiveTab("QC")}
        >
          QC Sampling
        </button>
        <button
          type="button"
          className={`text-xs px-2 py-1 rounded border ${
            activeTab==="DISP"
              ?"bg-white border-blue-500 text-blue-700"
              :"bg-transparent border-transparent text-slate-600"
          }`}
          onClick={()=>setActiveTab("DISP")}
        >
          Dispensing / Issue
        </button>
      </div>

      {/* QC TAB */}
      {activeTab==="QC"&&(
        <div className="space-y-3">
          {qcLoading&&(
            <div className="text-xs text-slate-500">Loading QC relocation…</div>
          )}

          {qcError&&(
            <div className={`text-xs px-2 py-1 rounded border ${TONE_CLS.rose}`}>
              {qcError}
            </div>
          )}

          {qcSummary&&(
            <div>
              <div className="text-[11px] font-semibold mb-1">
                This Label (QC Sampling)
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                <RelocStatusPill label={qcSummary.reloc_status}/>
                <span>
                  Sampled:{" "}
                  <b>
                    {Number(
                      qcSummary.total_sample_mass_kg??qcSummary.total_sample_qty_uom??0
                    ).toFixed(3)}
                  </b>{" "}
                  KG
                </span>
                <span>
                  Relocated:{" "}
                  <b>{Number(qcSummary.total_reloc_qty??0).toFixed(3)}</b> KG
                </span>
                <span>
                  Events: <b>{qcSummary.reloc_event_count||0}</b>
                </span>
              </div>
            </div>
          )}

          {!qcSummary&&!qcLog.length&&!qcLoading&&!qcError&&labelUid&&(
            <div className="text-[11px] text-slate-500">
              No QC sampling relocation logged for this specific label.
            </div>
          )}

          {qcLog.length>0&&(
            <div className="max-h-36 overflow-auto border rounded bg-white">
              <table className="min-w-full text-[11px]">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-2 py-1 text-left">Sampling UID</th>
                    <th className="px-2 py-1 text-left">Serial</th>
                    <th className="px-2 py-1 text-left">AMA</th>
                    <th className="px-2 py-1 text-left">RM Location</th>
                    <th className="px-2 py-1 text-left">Sample (KG)</th>
                    <th className="px-2 py-1 text-left">Reloc (KG)</th>
                    <th className="px-2 py-1 text-left">At</th>
                    <th className="px-2 py-1 text-left">By</th>
                  </tr>
                </thead>
                <tbody>
                  {qcLog.map((r)=>(
                    <tr key={r.event_id||`${r.sampling_uid}:${r.label_uid}`}>
                      <td className="px-2 py-1 border-t font-mono">
                        {r.sampling_uid}
                      </td>
                      <td className="px-2 py-1 border-t">{r.serial_code}</td>
                      <td className="px-2 py-1 border-t">{r.ama_no}</td>
                      <td className="px-2 py-1 border-t">
                        {r.rm_location_code}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {Number(
                          r.sample_qty_mass_kg??r.sample_qty??0
                        ).toFixed(3)}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {Number(r.reloc_qty??0).toFixed(3)}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {r.reloc_event_at
                          ?new Date(r.reloc_event_at).toLocaleString()
                          :"-"}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {r.reloc_done_by||"-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {qcBatchSummary&&(
            <div>
              <div className="mt-2 text-[11px] font-semibold mb-1">
                Batch Relocation Dashboard (QC Sampling)
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                <RelocStatusPill label={qcBatchSummary.batch_status}/>
                <span>
                  Material: <b>{qcBatchSummary.material_code}</b>
                </span>
                <span>
                  Batch: <b>{qcBatchSummary.item_batch_no}</b>
                </span>
                <span>
                  Total sampled:{" "}
                  <b>{qcBatchSummary.total_sample.toFixed(3)}</b> KG
                </span>
                <span>
                  Total relocated:{" "}
                  <b>{qcBatchSummary.total_reloc.toFixed(3)}</b> KG
                </span>
                <span>
                  Sessions: <b>{qcBatchSummary.sessions_count}</b>
                </span>
              </div>

              {qcBatchRows.length>0&&(
                <div className="max-h-40 overflow-auto border rounded bg-white">
                  <table className="min-w-full text-[11px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-2 py-1 text-left">Sampling UID</th>
                        <th className="px-2 py-1 text-left">Serial</th>
                        <th className="px-2 py-1 text-left">AMA</th>
                        <th className="px-2 py-1 text-left">Completed</th>
                        <th className="px-2 py-1 text-left">Sample (KG)</th>
                        <th className="px-2 py-1 text-left">Reloc (KG)</th>
                        <th className="px-2 py-1 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {qcBatchRows.map((r)=>(
                        <tr key={r.sampling_uid}>
                          <td className="px-2 py-1 border-t font-mono">
                            {r.sampling_uid}
                          </td>
                          <td className="px-2 py-1 border-t">{r.serial_code}</td>
                          <td className="px-2 py-1 border-t">{r.ama_no}</td>
                          <td className="px-2 py-1 border-t">
                            {r.completed_at
                              ?new Date(r.completed_at).toLocaleString()
                              :"-"}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {Number(
                              r.total_sample_mass_kg??
                                r.total_sample_qty_uom??
                                0
                            ).toFixed(3)}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {Number(r.total_reloc_qty??0).toFixed(3)}
                          </td>
                          <td className="px-2 py-1 border-t">
                            <RelocStatusPill label={r.reloc_status}/>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {!qcSummary&&!qcBatchSummary&&!qcLoading&&!qcError&&(
            <div className="text-[11px] text-slate-500">
              No QC sampling relocation found for this label or batch.
            </div>
          )}
        </div>
      )}

      {/* DISP TAB */}
      {activeTab==="DISP"&&(
        <div className="space-y-3">
          {dispLoading&&(
            <div className="text-xs text-slate-500">
              Loading dispensing / issue events…
            </div>
          )}

          {dispError&&(
            <div className={`text-xs px-2 py-1 rounded border ${TONE_CLS.rose}`}>
              {dispError}
            </div>
          )}

          {dispSummary&&(
            <div>
              <div className="text-[11px] font-semibold mb-1">
                This Label (Dispensing / Issue)
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                <RelocStatusPill label={dispSummary.status}/>
                <span>
                  Total issued:{" "}
                  <b>{Number(dispSummary.total_dispensed||0).toFixed(3)}</b>
                </span>
                <span>
                  Events: <b>{dispSummary.events_count||0}</b>
                </span>
                {labelQty!=null&&(
                  <span>
                    Label qty: <b>{Number(labelQty).toFixed(3)}</b>
                  </span>
                )}
              </div>
            </div>
          )}

          {!dispSummary&&!dispLog.length&&!dispLoading&&!dispError&&labelUid&&(
            <div className="text-[11px] text-slate-500">
              No dispensing/issue events recorded for this label.
            </div>
          )}

          {dispLog.length>0&&(
            <div className="max-h-56 overflow-auto border rounded bg-white">
              <table className="min-w-full text-[11px]">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-2 py-1 text-left">When</th>
                    <th className="px-2 py-1 text-left">Type</th>
                    <th className="px-2 py-1 text-left">Reason</th>
                    <th className="px-2 py-1 text-left">Qty</th>
                    <th className="px-2 py-1 text-left">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {dispLog.map((r)=>(
                    <tr key={r.id}>
                      <td className="px-2 py-1 border-t">
                        {r.event_at
                          ?new Date(r.event_at).toLocaleString()
                          :"-"}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {r.event_type||"-"}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {movementReasonLabel(r.movement_reason)}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {(()=>{
                          const dq=r.delta_qty!=null?Number(r.delta_qty):0;
                          const q=r.qty!=null?Number(r.qty):0;
                          const v=
                            String(r.event_type||"").toUpperCase()==="CONSUME"||
                            dq>0
                              ?dq
                              :q;
                          return v.toFixed(3);
                        })()}
                      </td>
                      <td className="px-2 py-1 border-t">
                        {r.movement_note||"-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {dispBatchSummary&&(
            <div>
              <div className="mt-2 text-[11px] font-semibold mb-1">
                Batch Relocation Dashboard (Dispensing / Issue)
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                <RelocStatusPill label={dispBatchSummary.batch_status}/>
                <span>
                  Material: <b>{dispBatchSummary.material_code}</b>
                </span>
                <span>
                  Batch: <b>{dispBatchSummary.item_batch_no}</b>
                </span>
                <span>
                  Total issued:{" "}
                  <b>
                    {Number(dispBatchSummary.total_dispensed||0).toFixed(3)}
                  </b>
                </span>
                <span>
                  Events: <b>{dispBatchSummary.events_count||0}</b>
                </span>
              </div>

              {dispBatchLog.length>0&&(
                <div className="max-h-56 overflow-auto border rounded bg-white">
                  <table className="min-w-full text-[11px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-2 py-1 text-left">When</th>
                        <th className="px-2 py-1 text-left">Label UID</th>
                        <th className="px-2 py-1 text-left">Type</th>
                        <th className="px-2 py-1 text-left">Reason</th>
                        <th className="px-2 py-1 text-left">Qty</th>
                        <th className="px-2 py-1 text-left">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dispBatchLog.map((r)=>(
                        <tr key={`batch-${r.id}`}>
                          <td className="px-2 py-1 border-t">
                            {r.event_at
                              ?new Date(r.event_at).toLocaleString()
                              :"-"}
                          </td>
                          <td className="px-2 py-1 border-t font-mono text-[10px]">
                            {r.label_uid}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {r.event_type||"-"}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {movementReasonLabel(r.movement_reason)}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {(()=>{
                              const dq=r.delta_qty!=null?Number(r.delta_qty):0;
                              const q=r.qty!=null?Number(r.qty):0;
                              const v=
                                String(r.event_type||"").toUpperCase()==="CONSUME"||
                                dq>0
                                  ?dq
                                  :q;
                              return v.toFixed(3);
                            })()}
                          </td>
                          <td className="px-2 py-1 border-t">
                            {r.movement_note||"-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {!dispSummary&&!dispBatchSummary&&!dispLoading&&!dispError&&(
            <div className="text-[11px] text-slate-500">
              No dispensing/issue events found for this label or batch.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ---------------- small helpers for details modal ---------------- */
const fmtDT=(s)=>(s?new Date(s).toLocaleString():"");
const fmtNum=(n,dec=3)=>Number(n??0).toFixed(dec);
const KV=({k,v})=>(
  <div className="grid grid-cols-5 gap-2 text-[13px]">
    <div className="col-span-2 text-slate-500">{k}</div>
    <div className="col-span-3 font-medium break-words">{v??"-"}</div>
  </div>
);

/* ============================== MAIN COMPONENT ============================ */
export default function Palletization(){
  const {session}=useAuth()||{};
  const user=session?.user||null;
  
  const requireAuth=async()=>{
    const u=await getUserSafe();
    if(!u?.id){
      toast.error("You're signed out. Please log in and try again.");
      throw new Error("No session");
    }
    return u.id;
  };

  const insertEvents=async(rows)=>{
    const uid=await requireAuth();
    const payload=(Array.isArray(rows)?rows:[rows]).map((r)=>({
      ...r,
      event_at:r?.event_at??nowISO(),
      done_by:r?.done_by??user?.email??user?.id??null,
      event_by:r?.event_by??uid,
    }));

    const {error}=await supabase
      .from("material_location_events")
      .insert(payload);

    if(error)throw error;
    return null;
  };

  const insertQualityEvent=async(row)=>{
    const uid=await requireAuth();

    const {error}=await supabase
      .from("material_quality_events")
      .insert({
        ...row,
        changed_by:uid,
        changed_by_name:user?.email||user?.id||null,
      });

    if(error)throw error;
    return null;
  };

  useEffect(()=>{
    getUserSafe().then((u)=>console.warn("has user?",!!u));    
  },[]);

  const ALLOW_ANY_QC_RELEASE=false;
  
  const roles=useMemo(()=>extractRoles(session),[session]);

  const normalizeRole=(r)=>String(r||"").trim().toUpperCase().replace(/\s+/g,"_");
  const hasRole=(r)=>roles.includes(normalizeRole(r));

  const canSetQCReleased=
    ALLOW_ANY_QC_RELEASE||hasRole("QA")||hasRole("SUPER_ADMIN")||hasRole("ADMIN");
  const canVoidLabel=
    hasRole("QA")||hasRole("SUPER_ADMIN")||hasRole("ADMIN");

  const [locations,setLocations]=useState([]);
  const [locLoading,setLocLoading]=useState(true);

  const [plants,setPlants]=useState([]);
  const [subplants,setSubplants]=useState([]);
  const [departments,setDepartments]=useState([]);
  const [areas,setAreas]=useState([]);

  const [plant,setPlant]=useState("");
  const [subplant,setSubplant]=useState("");
  const [department,setDepartment]=useState("");
  const [area,setArea]=useState("");

  const [locationId,setLocationId]=useState("");
  const [locationCode,setLocationCode]=useState("");

  const [scanLoc,setScanLoc]=useState("");
  const [scanUID,setScanUID]=useState("");
  const scanLocRef=useRef(null);
  const scanUIDRef=useRef(null);

  const [labelLoading,setLabelLoading]=useState(false);
  const [preview,setPreview]=useState(null);

  const [putQty,setPutQty]=useState("");
  const [putContainers,setPutContainers]=useState("");
  const [doneBy,setDoneBy]=useState((user?.email||user?.id||"").toString());

  const [moveReason,setMoveReason]=useState("");
  const [moveNote,setMoveNote]=useState("");
  const [reasonMode,setReasonMode]=useState("MOVE"); // "PUTIN" | "MOVE"

  const reasonGroupsForMode=useMemo(()=>{
    return reasonMode==="PUTIN"
      ?[{group:"Put In / Put-Away",options:PUTIN_REASONS}]
      :[{group:"General Movement",options:MOVEMENT_REASONS}];
  },[reasonMode]);

  const [pickQty,setPickQty]=useState("0.000");
  const [pickContainers,setPickContainers]=useState("0");

  const [policy,setPolicy]=useState("FEFO");
  const [listLoading,setListLoading]=useState(false);
  const [current,setCurrent]=useState([]);
  const [transferTo,setTransferTo]=useState("");

  const [tab,setTab]=useState("location");
  const [showAssistant]=useState(true);
  const [globalLoading,setGlobalLoading]=useState(false);
  const [globalRaw,setGlobalRaw]=useState([]);
  const [globalQuery,setGlobalQuery]=useState("");

  const [consumeOpen,setConsumeOpen]=useState(false);
  const [consumeRow,setConsumeRow]=useState(null);
  const [consumeQty,setConsumeQty]=useState("0.000");
  const [consumeContainers,setConsumeContainers]=useState("0");
  const [consumeReason,setConsumeReason]=useState("");
  const [consumeNote,setConsumeNote]=useState("");

  const [samplingUID,setSamplingUID]=useState("");

  const [qcRefreshTick,setQcRefreshTick]=useState(0);

  // ✅ Pro-learning gate: unlock only after successful Put-In verified in DB
const [putInVerified,setPutInVerified]=useState(false);
const [lastPutIn,setLastPutIn]=useState({uid:"",loc:""});

const verifyPutInAtLocation=useCallback(async({uid,loc})=>{
  const u=toShort(uid);
  const l=toShort(loc);
  if(!u||!l)return false;

  // 1) best source: your mapped view
  try{
    const {data,error}=await supabase
      .from(MAPPED_VIEW)
      .select("uid,location_code,status")
      .eq("uid",u)
      .eq("location_code",l)
      .maybeSingle();

    if(!error&&data?.uid){
      const st=String(data.status||"").toUpperCase();
      return st==="IN"||st==="MAPPED"||st==="AVAILABLE"||!data.status;
    }
  }catch{}

  // 2) fallback: material_location table
  try{
    const {data,error}=await supabase
      .from("material_location")
      .select("label_uid,location_code,status")
      .eq("label_uid",u)
      .eq("location_code",l)
      .eq("status","IN")
      .maybeSingle();

    if(!error&&data?.label_uid)return true;
  }catch{}

  // 3) last fallback: current screen data after refresh
  return(current||[]).some((r)=>
    toShort(getUid(r))===u&&toShort(r.location_code)===l
  );
},[current]);

  const [detailRow,setDetailRow]=useState(null);

  const [qcOpen,setQcOpen]=useState(false);
  const [qcLocation,setQcLocation]=useState(locationCode||"");
  const [qcQty,setQcQty]=useState("");
  const [qcContainers,setQcContainers]=useState("");
  const [qcNote,setQcNote]=useState("");

  useEffect(()=>{
    if(!qcOpen)return;
    setQcLocation((v)=>toShort(v)||toShort(locationCode)||"");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[qcOpen,locationCode]);

  const [datesModal,setDatesModal]=useState({
    open:false,
    row:null,
    exp:"",
    retest:"",
  });

  const openDates=(row)=>{
    setDatesModal({
      open:true,
      row,
      exp:(row?.exp_date||"").toString().slice(0,10),
      retest:(row?.next_inspection_date||"").toString().slice(0,10),
    });
  };
  const closeDates=()=>
    setDatesModal({open:false,row:null,exp:"",retest:""});

  const labelSelectView=
    "uid,grn_no,line_no,kind,item_code,material_code,material_desc,uom,net_qty,num_containers,container_index,item_batch_no,invoice_no,printed_by,printed_at,vendor_code,vendor_batch_no,manufacturer,mfg_date,exp_date,next_inspection_date,lr_no,lr_date,transporter_name,vehicle,storage_condition,pack_size";

  const labelSelectBase=
    "uid,grn_no,line_no,kind,item_code,material_code,material_desc,uom,net_qty,num_containers,container_index,item_batch_no,invoice_no,vendor_code,vendor_batch_no,manufacturer,mfg_date,exp_date,next_inspection_date,lr_no,lr_date,transporter_name,vehicle,storage_condition,pack_size,printed_by,printed_at";

  const fetchLatestLabelsByUids=async(uids)=>{
    if(!uids?.length)return new Map();

    try{
      const {data,error}=await supabase
        .from("vw_label_prints_latest")
        .select(labelSelectView)
        .in("uid",uids);
      if(!error&&data?.length){
        const arr=data.map(normalizeViewRow);
        return new Map(arr.map((r)=>[r.uid,r]));
      }
    }catch(e){
      console.warn("vw_label_prints_latest fetch error:",e?.message);
    }

    const m=new Map();
    const {data}=await supabase
      .from("label_prints")
      .select(labelSelectBase)
      .in("uid",uids)
      .order("printed_at",{ascending:false});

    for(const row of data||[]){
      const norm=normalizeViewRow(row);
      if(norm.uid&&!m.has(norm.uid))m.set(norm.uid,norm);
    }
    return m;
  };

  const fetchQualityByUids=async(uids)=>{
    if(!uids?.length)return new Map();
    const {data,error}=await supabase
      .from("vw_material_quality_latest")
      .select("label_uid,quality_status,quality_changed_at,quality_reason")
      .in("label_uid",uids);
    if(error){
      console.warn("quality fetch error",error.message);
      return new Map();
    }
    return new Map((data||[]).map((r)=>[r.label_uid,r]));
  };

  const lookupLabel=async(uidInput)=>{
    setLabelLoading(true);
    const candidates=uidCandidates(uidInput);

    const tryEq=async(table,col,val,selectCols)=>{
      const {data,error}=await supabase
        .from(table)
        .select(selectCols)
        .eq(col,val)
        .limit(1)
        .maybeSingle();
      if(error){
        console.warn(`[lookupLabel] ${table}.${col}=${val} →`,error.message);
        return null;
      }
      return data?normalizeViewRow(data):null;
    };

    const tryCards=async(val)=>{
      const {data,error}=await supabase
        .from("vw_palletize_cards")
        .select(`
        uid, location_code, status,
        grn_no, line_no, kind,
        material_code, material_desc, item_code,
        uom, uom_name, uom_decimals,
        label_net_qty, label_containers, container_index,
        item_batch_no, invoice_no, vendor_code, vendor_batch_no,
        manufacturer, mfg_date, exp_date, next_inspection_date,
        lr_no, lr_date, transporter_name, vehicle,
        storage_condition, pack_size, printed_by, printed_at
      `)
        .eq("uid",val)
        .limit(1)
        .maybeSingle();
      if(error){
        console.warn(`[lookupLabel] cards uid=${val} →`,error.message);
        return null;
      }
      return data
        ?normalizeViewRow({
          ...data,
          net_qty:data.label_net_qty,
          num_containers:data.label_containers,
        })
        :null;
    };

    try{
      for(const c of candidates){
        const hit=
          (await tryEq("vw_label_prints_latest","uid",c,labelSelectView))||
          (await tryEq("label_prints","uid",c,labelSelectBase));
        if(hit)return hit;
      }

      for(const c of candidates){
        const hit=await tryCards(c);
        if(hit)return hit;
      }

      const basePrefix=normalizeUid(uidInput).replace(/(:\d+|-\d+-\d+|-\d+)$/i,"");
      if(basePrefix.length>=10){
        const like=`${basePrefix}%`;
        let rows=[];
        const {data,error}=await supabase
          .from("label_prints")
          .select("uid, printed_at")
          .ilike("uid",like)
          .limit(50);
        if(!error&&data)rows=rows.concat(data);

        const uniq=Array.from(new Set(rows.map((r)=>r.uid)));
        if(uniq.length===1){
          const onlyUid=uniq[0];
          return(
            (await tryEq("vw_label_prints_latest","uid",onlyUid,labelSelectView))||
            (await tryEq("label_prints","uid",onlyUid,labelSelectBase))
          );
        }
      }

      return null;
    }finally{
      setLabelLoading(false);
    }
  };

  const computeCurrentFromEvents=async(loc)=>{
    const first=await supabase
      .from("material_location_events")
      .select("label_uid")
      .or(`to_location.eq.${loc},from_location.eq.${loc}`)
      .order("event_at",{ascending:false})
      .limit(5000);

    if(first.error){
      if(first.status===403||/permission denied/i.test(first.error.message||"")){
        console.warn("No SELECT policy on material_location_events; skipping events fallback");
        return[];
      }
      throw first.error;
    }

    const uids=uniqBy(
      (first.data||[]).map((r)=>r.label_uid).filter(Boolean),
      (x)=>x
    ).slice(0,1200);
    if(!uids.length)return[];

    let allEvents=[];
    for(const part of chunk(uids,200)){
      const ev=await supabase
        .from("material_location_events")
        .select(
          "label_uid,event_type,from_location,to_location,qty,container_count,delta_qty,delta_containers,event_at,created_at"
        )
        .in("label_uid",part)
        .order("event_at",{ascending:true});

      if(ev.error){
        if(ev.status===403||/permission denied/i.test(ev.error.message||"")){
          console.warn("RLS blocked detailed events; aborting fallback");
          return[];
        }
        throw ev.error;
      }
      allEvents=allEvents.concat(ev.data||[]);
    }

    const labelMap=await fetchLatestLabelsByUids(uids);
    const qualityMap=await fetchQualityByUids(uids);

    const stateByUid=new Map();
    for(const uid of uids){
      const label=labelMap.get(uid)||{};
      const q=qualityMap.get(uid)||{};
      const baselineQty=Number(label.net_qty||0);
      const baselineC=Number(label.num_containers||0);

      const evts=allEvents.filter((e)=>e.label_uid===uid);
      let location=null;
      let status="OUT";
      let qty=baselineQty;
      let containers=baselineC;
      let placedAt=null;
      let updatedAt=null;

      for(const e of evts){
        const ts=e.event_at||e.created_at||null;
        updatedAt=ts||updatedAt;

        switch((e.event_type||"").toUpperCase()){
          case "PUTAWAY":{
            location=e.to_location||location;
            status=location?"IN":"OUT";
            qty=e.qty!=null?Number(e.qty):qty;
            containers=e.container_count!=null?Number(e.container_count):containers;
            if(location===loc)placedAt=ts||placedAt;
            break;
          }
          case "TRANSFER":{
            if(e.to_location){
              location=e.to_location;
              status="IN";
              if(location===loc)placedAt=ts||placedAt;
            }
            if(e.qty!=null)qty=Number(e.qty);
            if(e.container_count!=null)containers=Number(e.container_count);
            break;
          }
          case "CONSUME":{
            const dq=Number(e.delta_qty||0);
            const dc=Number(e.delta_containers||0);
            qty=Math.max(0,qty-dq);
            containers=Math.max(0,containers-dc);
            break;
          }
          case "EMPTY_OUT":{
            location=null;
            status="OUT";
            qty=0;
            containers=0;
            break;
          }
          default:
            break;
        }
      }

      if(location===loc&&status==="IN"){
        stateByUid.set(
          uid,
          normalizeViewRow({
            label_uid:uid,
            location_code:loc,
            status:"IN",
            qty,
            containers,
            placed_at:placedAt,
            updated_at:updatedAt,
            quality_status:q.quality_status||"QUARANTINE",
            ...label,
          })
        );
      }
    }
    return Array.from(stateByUid.values());
  };

  const loadCurrentAtLocation=async(code=locationCode)=>{
  const loc=toShort(code);
  if(!loc){
    setCurrent([]);
    return;
  }
  setListLoading(true);
  try{
    // 1) Primary: use FEFO/FIFO-ready view with exp/retest dates
    const q=await supabase.from(MAPPED_VIEW).select("*").eq("location_code",loc);

    if(!q.error&&(q.data||[]).length){
      const baseRows=(q.data||[]).map((d)=>normalizeViewRow(d));
      const uids=uniqBy(
        baseRows.map((r)=>r.uid).filter(Boolean),
        (x)=>x
      );
      const [labelMap,qMap]=await Promise.all([
        fetchLatestLabelsByUids(uids),
        fetchQualityByUids(uids),
      ]);
      const rows=baseRows.map((r)=>{
        const qrow=qMap.get(r.uid);
        return normalizeViewRow({
          ...r,
          ...(labelMap.get(r.uid)||{}),
          ...(qrow
            ?{
              quality_status:qrow.quality_status,
              quality_changed_at:qrow.quality_changed_at,
              quality_reason:qrow.quality_reason,
            }
            :{}),
        });
      });
      setCurrent(rows);
      return;
    }

    // 2) Fallback: old material_location table (if still in use)
    const ml=await supabase
      .from("material_location")
      .select("label_uid,location_code,status,qty,containers,placed_at,updated_at")
      .eq("location_code",loc)
      .eq("status","IN");
    if(!ml.error&&(ml.data||[]).length){
      const uids=(ml.data||[]).map((d)=>d.label_uid);
      const [labelMap,qMap]=await Promise.all([
        fetchLatestLabelsByUids(uids),
        fetchQualityByUids(uids),
      ]);
      const rows=(ml.data||[]).map((d)=>
        normalizeViewRow({
          ...d,
          ...(labelMap.get(d.label_uid)||{}),
          ...(qMap.get(d.label_uid)
            ?{quality_status:qMap.get(d.label_uid).quality_status}
            :{}),
        })
      );
      setCurrent(rows);
      return;
    }

    // 3) Last resort: reconstruct from events
    const derived=await computeCurrentFromEvents(loc);
    setCurrent(derived);
    if(!q.error&&!(q.data||[]).length){
      toast("Using events fallback for this location.");
    }
  }catch(e){
    console.error(e);
    toast.error(e?.message||"Failed to load materials in location");
    setCurrent([]);
  }finally{
    setListLoading(false);
  }
};

  const loadGlobal=useCallback(async()=>{
    setGlobalLoading(true);
    try{
      const tryView=await supabase
        .from(MAPPED_VIEW)
        .select("*")
        .order("updated_at",{ascending:false})
        .limit(800);

      if(!tryView.error&&(tryView.data||[]).length){
        const baseRows=(tryView.data||[]).map((d)=>normalizeViewRow(d));
        const uids=uniqBy(baseRows.map((r)=>r.uid).filter(Boolean),(x)=>x);

        const [labelMap,qMap]=await Promise.all([
          fetchLatestLabelsByUids(uids),
          fetchQualityByUids(uids),
        ]);

        const rows=baseRows.map((r)=>{
          const qrow=qMap.get(r.uid);
          return normalizeViewRow({
            ...r,
            ...(labelMap.get(r.uid)||{}),
            ...(qrow
              ?{
                quality_status:qrow.quality_status,
                quality_changed_at:qrow.quality_changed_at,
                quality_reason:qrow.quality_reason,
              }
              :{}),
          });
        });

        setGlobalRaw(rows);
        return;
      }

      const base=await supabase
        .from("material_location")
        .select("label_uid,location_code,status,qty,containers,updated_at,placed_at")
        .eq("status","IN");

      if(!base.error&&(base.data||[]).length){
        const uids=uniqBy((base.data||[]).map((d)=>d.label_uid),(x)=>x);

        const [labelMap,qMap]=await Promise.all([
          fetchLatestLabelsByUids(uids),
          fetchQualityByUids(uids),
        ]);

        const rows=(base.data||[]).map((d)=>
          normalizeViewRow({
            ...d,
            ...(labelMap.get(d.label_uid)||{}),
            ...(qMap.get(d.label_uid)
              ?{quality_status:qMap.get(d.label_uid).quality_status}
              :{}),
          })
        );

        setGlobalRaw(rows);
        return;
      }

      const cand=await supabase
        .from("material_location_events")
        .select("label_uid")
        .order("event_at",{ascending:false})
        .limit(4000);

      if(cand.error){
        if(cand.status===403||/permission denied/i.test(cand.error.message||"")){
          console.warn("No SELECT policy on material_location_events; skipping global events fallback");
          setGlobalRaw([]);
          return;
        }
        throw cand.error;
      }

      const uids=uniqBy(
        (cand.data||[]).map((r)=>r.label_uid).filter(Boolean),
        (x)=>x
      ).slice(0,1200);

      let allRows=[];
      for(const part of chunk(uids,200)){
        const [labelMap,qMap]=await Promise.all([
          fetchLatestLabelsByUids(part),
          fetchQualityByUids(part),
        ]);

        const evRes=await supabase
          .from("material_location_events")
          .select("label_uid,event_type,from_location,to_location,qty,container_count,delta_qty,delta_containers,event_at,created_at")
          .in("label_uid",part)
          .order("event_at",{ascending:true});

        if(evRes.error){
          if(evRes.status===403||/permission denied/i.test(evRes.error.message||"")){
            console.warn("RLS blocked detailed events; aborting global fallback");
            setGlobalRaw([]);
            return;
          }
          throw evRes.error;
        }

        const byUid=new Map();
        for(const uid of part){
          const label=labelMap.get(uid)||{};
          let location=null;
          let status="OUT";
          let qty=Number(label.net_qty||0);
          let containers=Number(label.num_containers||0);
          let updatedAt=null;

          const evts=(evRes.data||[]).filter((e)=>e.label_uid===uid);
          for(const e of evts){
            const ts=e.event_at||e.created_at||null;
            updatedAt=ts||updatedAt;

            switch((e.event_type||"").toUpperCase()){
              case "PUTAWAY":
                location=e.to_location||location;
                status="IN";
                if(e.qty!=null)qty=Number(e.qty);
                if(e.container_count!=null)containers=Number(e.container_count);
                break;
              case "TRANSFER":
                if(e.to_location){
                  location=e.to_location;
                  status="IN";
                }
                if(e.qty!=null)qty=Number(e.qty);
                if(e.container_count!=null)containers=Number(e.container_count);
                break;
              case "CONSUME":
                qty=Math.max(0,Number(qty)-Number(e.delta_qty||0));
                containers=Math.max(0,Number(containers)-Number(e.delta_containers||0));
                break;
              case "EMPTY_OUT":
                location=null;
                status="OUT";
                qty=0;
                containers=0;
                break;
              default:
                break;
            }
          }

          if(status==="IN"&&location){
            byUid.set(
              uid,
              normalizeViewRow({
                uid,
                location_code:location,
                status,
                qty,
                containers,
                updated_at:updatedAt,
                quality_status:(qMap.get(uid)||{}).quality_status||"QUARANTINE",
                ...label,
              })
            );
          }
        }

        allRows=allRows.concat(Array.from(byUid.values()));
      }

      setGlobalRaw(allRows);
      toast("Using events fallback (global).");
    }catch(e){
      console.error("Global load error:",e);
      toast.error(e?.message||"Failed to load global view");
      setGlobalRaw([]);
    }finally{
      setGlobalLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  useEffect(()=>{
    if(tab==="global")loadGlobal();
  },[tab,loadGlobal]);

  useEffect(()=>{
    if(!moveReason)return;
    if(reasonMode==="PUTIN"&&!isPutInReason(moveReason)) setMoveReason("");
    if(reasonMode==="MOVE"&&!isMoveReason(moveReason)) setMoveReason("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[reasonMode]);

  const filteredGlobal=useMemo(()=>{
    const q=toShort(globalQuery).toLowerCase();
    if(!q)return globalRaw;
    return(globalRaw||[]).filter((r)=>{
      const fields=[
        r.uid||r.label_uid,
        r.location_code,
        r.location_name,
        r.area_name,
        r.department_name,
        r.subplant_name,
        r.plant_name,
        r.material_code,
        r.material_desc,
        r.item_code,
        r.item_batch_no,
        r.grn_no,
        r.vendor_batch_no,
        r.invoice_no,
        r.vendor_code,
        r.manufacturer,
        r.quality_status,
      ].map((x)=>String(x||"").toLowerCase());
      return fields.some((f)=>f.includes(q));
    });
  },[globalRaw,globalQuery]);

  const handleScanLocation=()=>{
    const code=normalizeLoc(scanLoc);
    if(!code)return;
    setScanLoc("");

    const hit=locations.find((l)=>l.code===code);
    if(!hit){
      toast.error("Unknown location code");
      return;
    }

    setPlant(hit.plant||"");
    setSubplant(hit.subplant||"");
    setDepartment(hit.department||"");
    setArea(hit.area||"");

    setLocationId(hit.id||"");
    setLocationCode(hit.code||"");

    loadCurrentAtLocation(hit.code);
    setTimeout(()=>scanUIDRef.current?.focus(),60);
  };

  const handleScanUID=async()=>{
    const raw=normalizeUid(scanUID);
    if(!raw)return;
    setScanUID("");

    if(!locationCode){
      toast.error("Choose/scan a location first");
      setTimeout(()=>scanLocRef.current?.focus(),60);
      return;
    }

    const loc=toShort(locationCode);
    if(!loc)return toast.error("Choose a location");

    try{
      const label=await toast.promise(lookupLabel(raw),{
        loading:"Looking up label…",
        success:(d)=>(d?"Label found":"UID not in labels — ad-hoc mode enabled"),
        error:(e)=>e?.message||"Lookup failed",
      });

      const uid=label?.uid||raw;

      // ✅ reset learning gate on every new UID scan
      setPutInVerified(false);
      setLastPutIn({uid:"",loc:toShort(locationCode)});

      if(!label){
        setPreview({
          uid,
          label_uid:uid,
          material_code:"",
          material_desc:"",
          net_qty:null,
          num_containers:null,
          _existsRow:null,
          alreadyAt:"",
          __adhoc:true,
        });
        setPutQty("");
        setPutContainers("");
        setPickQty("0.000");
        setPickContainers("0");
        return;
      }

      let exists=null;
      try{
        const v=await supabase
          .from("material_location")
          .select("location_code,status,qty,containers,placed_at,updated_at")
          .eq("label_uid",uid)
          .eq("status","IN")
          .maybeSingle();
        exists=v.data||null;
      }catch{}

      const labelQty=label.net_qty??label.label_net_qty??null;
      const labelCntr=label.num_containers??label.label_containers??null;

      setPreview({
        ...label,
        uid,
        label_uid:uid,
        alreadyAt:exists?.location_code||"",
        _existsRow:exists,
      });

      setPutQty(labelQty!=null?fixed3(labelQty):"");
      setPutContainers(labelCntr!=null?String(labelCntr):"");
      setPickQty("0.000");
      setPickContainers("0");
    }catch(e){
      console.error(e);
    }
  };

  const recordPutawayRPC=async({uid,locationCode,qtyVal,contVal,reason,note})=>{
    const toLoc=toShort(locationCode);
    if(!toLoc)throw new Error("PUTAWAY requires a destination location (to_location).");

    let exists=null;
    try{
      const q=await supabase
        .from("material_location")
        .select("location_code,status,qty,containers")
        .eq("label_uid",uid)
        .eq("status","IN")
        .maybeSingle();
      exists=q.data||null;
    }catch{
      exists=null;
    }

    const isTransfer=!!exists&&exists.location_code!==toLoc;

    const payload={
      label_uid:uid,
      from_location:exists?.location_code||null,
      to_location:toLoc,
      event_type:isTransfer?"TRANSFER":"PUTAWAY",
      qty:qtyVal??(exists?exists.qty:null),
      container_count:contVal??(exists?exists.containers:null),
      movement_reason:reason||null,
      movement_note:note||null,
      event_at:nowISO(),
      done_by:doneBy||user?.email||null,
    };

    await insertEvents(payload);
    return{location_code:toLoc};
  };

  const smartPutAway=async()=>{
    if(!preview?.uid)return toast.error("Scan a material label first");
    if(!locationCode)return toast.error("Choose a location");

    const loc=toShort(locationCode);
    if(!loc)return toast.error("Choose a location");

    setReasonMode("PUTIN");

    if(!moveReason||!isPutInReason(moveReason)){
      toast.error("Put In requires a 'Put In / Put-Away' reason.");
      return;
    }

    const qtyValInput=putQty!==""?round3(putQty):null;
    const contValInput=putContainers!==""?Number(putContainers):null;

    if(qtyValInput!==null&&!(qtyValInput>0))
      return toast.error("Enter a valid quantity");
    if(contValInput!==null&&!(contValInput>=0))
      return toast.error("Enter a valid container count");

    let exists=null;
    try{
      const q=await supabase
        .from("material_location")
        .select("location_code,status,qty,containers")
        .eq("label_uid",preview.uid)
        .eq("status","IN")
        .maybeSingle();
      exists=q.data||null;
    }catch{
      exists=null;
    }

    const qtyForRPC=
      qtyValInput!==null
        ?qtyValInput
        :!exists
          ?(preview?.net_qty??preview?.label_net_qty??null)
          :null;

    const contForRPC=
      contValInput!==null
        ?contValInput
        :!exists
          ?(preview?.num_containers??preview?.label_containers??null)
          :null;

    try{
      const row=await toast.promise(
        recordPutawayRPC({
          uid:preview.uid,
          locationCode:loc,
          qtyVal:qtyForRPC,
          contVal:contForRPC,
          reason:String(moveReason).toUpperCase(),
          note:moveNote,
        }),
        {
          loading:"Recording…",
          success:"Put In recorded",
          error:(e)=>e?.message||"Put In failed",
        }
      );

      try{
        const chk=await supabase
          .from("vw_material_quality_latest")
          .select("label_uid")
          .eq("label_uid",preview.uid)
          .maybeSingle();
        if(!chk.data){
          await insertQualityEvent({
            label_uid:preview.uid,
            new_status:"QUARANTINE",
            reason:"Auto: first put-in",
          });
        }
      }catch{}

      setPutQty("");
      setPutContainers("");
      setPreview(null);
      setMoveReason("");
      setMoveNote("");

      await loadCurrentAtLocation(row?.location_code||loc);
      
      // ✅ verify IN at location then unlock the learning step button
      const putLoc=toShort(row?.location_code||loc);
      const ok=await verifyPutInAtLocation({uid:preview.uid,loc:putLoc});
      setLastPutIn({uid:preview.uid,loc:putLoc});
      setPutInVerified(!!ok);

      setTimeout(()=>scanUIDRef.current?.focus(),80);
    }catch(e){
      console.error(e);
    }
  };

  const pickFromPreview=async()=>{
    if(!preview?.uid)return toast.error("Scan a material label first");
    if(!locationCode)return toast.error("Choose a location");

    setReasonMode("MOVE");

    if(!moveReason||!isMoveReason(moveReason)){
      toast.error("Picking requires a 'General Movement' reason.");
      return;
    }

    const exists=preview._existsRow;
    const loc=toShort(locationCode);
    if(!loc)return toast.error("Choose a location");

    
    if(!exists||toShort(exists.location_code)!==loc){
      return toast.error("Label is not IN this location. Cannot pick.");
    }

    const dq=round3(pickQty||"0");
    const dc=Number(pickContainers||"0");
    if(!(dq>=0)||!(dc>=0))return toast.error("Enter valid non-negative numbers.");
    if(dq===0&&dc===0)return;

    await toast.promise(
      insertEvents({
        label_uid:preview.uid,
        from_location:locationCode,
        to_location:null,
        event_type:"CONSUME",
        delta_qty:dq,
        delta_containers:dc,
        movement_reason:String(moveReason).toUpperCase(),
        movement_note:moveNote||null,
        event_at:nowISO(),
        done_by:doneBy||user?.email||null,
      }),
      {
        loading:"Recording pick…",
        success:"Pick recorded",
        error:(e)=>e?.message||"Pick failed",
      }
    );

    setMoveReason("");
    setMoveNote("");
    await loadCurrentAtLocation();
  };

  const putawayOutFromPreview=async()=>{
    if(!preview?.uid)return toast.error("Scan a material label first");

    setReasonMode("MOVE");

    if(!moveReason||!isMoveReason(moveReason)){
      toast.error("Moving OUT requires a 'General Movement' reason.");
      return;
    }

    const exists=preview._existsRow;
    if(!exists){
      return toast.error("Label is not IN any location.");
    }

    await toast.promise(
      insertEvents({
        label_uid:preview.uid,
        from_location:exists.location_code,
        to_location:null,
        event_type:"EMPTY_OUT",
        qty:0,
        container_count:0,
        movement_reason:String(moveReason).toUpperCase(),
        movement_note:moveNote||null,
        event_at:nowISO(),
        done_by:doneBy||user?.email||null,
      }),
      {
        loading:"Moving OUT…",
        success:"Moved OUT",
        error:(e)=>e?.message||"Failed to move OUT",
      }
    );

    setMoveReason("");
    setMoveNote("");
    await loadCurrentAtLocation();
  };

  const transfer=async(row)=>{
    const destCode=normalizeLoc(transferTo);
    if(!destCode)return toast.error("Enter/scan destination location code");
    const dest=locations.find((l)=>l.code===destCode);
    if(!dest)return toast.error("Unknown destination location");

    setReasonMode("MOVE");

    if(!moveReason||!isMoveReason(moveReason)){
      toast.error("Transfer requires a 'General Movement' reason.");
      return;
    }

    const labelUid=getUid(row);

    let exists=null;
    try{
      const q=await supabase
        .from("material_location")
        .select("location_code,status,qty,containers")
        .eq("label_uid",labelUid)
        .eq("status","IN")
        .maybeSingle();
      exists=q.data||null;
    }catch{
      exists={location_code:row.location_code,status:"IN"};
    }
    if(!exists)return toast.error("Label is not IN anywhere. Put In first.");

    await toast.promise(
      insertEvents({
        label_uid:labelUid,
        from_location:exists.location_code||row.location_code||null,
        to_location:dest.code,
        event_type:"TRANSFER",
        movement_reason:String(moveReason).toUpperCase(),
        movement_note:moveNote||null,
        event_at:nowISO(),
        done_by:doneBy||user?.email||null,
      }),
      {
        loading:"Transferring…",
        success:"Transferred",
        error:(e)=>e?.message||"Transfer failed",
      }
    );

    setTransferTo("");
    await loadCurrentAtLocation();
  };

  const removeRow=async(row)=>{
    const labelUid=getUid(row);
    await toast.promise(
      insertEvents({
        label_uid:labelUid,
        from_location:row.location_code||locationCode||null,
        to_location:null,
        event_type:"EMPTY_OUT",
        qty:0,
        container_count:0,
        movement_reason:moveReason||null,
        movement_note:moveNote||null,
        event_at:nowISO(),
        done_by:doneBy||user?.email||null,
      }),
      {loading:"Removing…",success:"Removed (OUT)",error:(e)=>e?.message||"Remove failed"}
    );
    await loadCurrentAtLocation();
  };

  const emptyOutLocation=async()=>{
    if(!locationCode)return;
    if(!confirm(`Remove all IN materials at ${locationCode}?`))return;
    const rows=current||[];
    if(!rows.length)return;

    await toast.promise(
      insertEvents(
        rows.map((r)=>({
          label_uid:getUid(r),
          from_location:r.location_code||locationCode||null,
          to_location:null,
          event_type:"EMPTY_OUT",
          qty:0,
          container_count:0,
          movement_reason:moveReason||null,
          movement_note:moveNote||null,
          event_at:nowISO(),
          done_by:doneBy||user?.email||null,
        }))
      ),
      {
        loading:"Emptying location…",
        success:"Location emptied",
        error:(e)=>e?.message||"Failed to empty location",
      }
    );

    await loadCurrentAtLocation();
  };

  const openConsume=(row)=>{
    setReasonMode("MOVE");
    setConsumeRow(row);
    setConsumeQty("0.000");
    setConsumeContainers("0");
    setConsumeReason(moveReason&&isMoveReason(moveReason)?moveReason:"");
    setConsumeNote("");
    setConsumeOpen(true);
  };

  const openQCSampling=()=>{
    if(!samplingUID)return toast.error("Enter / select a Sampling UID first");
    if(!preview?.uid)return toast.error("Scan a material label first");
    setQcOpen(true);
  };

  const saveQCSampling=async()=>{
    if(!samplingUID)return toast.error("Sampling session missing");
    if(!preview?.uid)return toast.error("Scan a material label first");

    const loc=toShort(qcLocation);
    if(!loc)return toast.error("Enter QC location");

    const qty=qcQty!==""?round3(qcQty):null;
    const cont=qcContainers!==""?Number(qcContainers):null;

    if(qty===null||!(qty>0))return toast.error("Enter a valid sample quantity");
    if(cont===null||!(cont>0))return toast.error("Enter a valid sample containers");

    const {error}=await toast.promise(
      supabase.rpc("rpc_qc_sampling_upsert_label",{
        p_sampling_uid:samplingUID,
        p_label_uid:preview.uid,
        p_location_code:loc,
        p_sample_qty:qty,
        p_sample_containers:cont,
        p_note:qcNote||null,
      }),
      {
        loading:"Saving QC sample…",
        success:"QC sample saved",
        error:(e)=>e?.message||"QC sample failed",
      }
    );
    if(error)return;

    // refresh MV used by worklists (non-blocking)
    await supabase.rpc("qc_sampling_reloc_refresh");

    setQcQty("");
    setQcContainers("");
    setQcNote("");
    setQcOpen(false);

    // force relocation panel reload (Details modal)
    setQcRefreshTick((v)=>v+1);
  };

  const submitConsume=async()=>{
    if(!consumeRow)return;

    const reason=consumeReason||moveReason;
    if(!reason||!isMoveReason(reason)){
      toast.error("Consumption requires a 'General Movement' reason.");
      return;
    }

    const dq=round3(consumeQty||"0");
    const dc=Number(consumeContainers||"0");
    if(!(dq>=0)||!(dc>=0))return toast.error("Enter valid non-negative numbers.");
    if(dq===0&&dc===0)return;

    await toast.promise(
      insertEvents({
        label_uid:getUid(consumeRow),
        from_location:consumeRow.location_code,
        to_location:null,
        event_type:"CONSUME",
        delta_qty:dq,
        delta_containers:dc,
        movement_reason:String(reason).toUpperCase(),
        movement_note:consumeNote||null,
        event_at:nowISO(),
        done_by:doneBy||user?.email||null,
      }),
      {
        loading:"Recording consumption…",
        success:"Consumption recorded",
        error:(e)=>e?.message||"Failed to record",
      }
    );

    setConsumeOpen(false);
    setConsumeRow(null);
    await loadCurrentAtLocation();
  };

  const [qcModal,setQcModal]=useState({
    open:false,
    row:null,
    newStatus:"UNDER_QC",
    reason:"",
  });

  const [voidModal,setVoidModal]=useState({
    open:false,
    row:null,
    reason:"",
    approver:"",
    note:"",
  });

  const openVoid=(row)=>{
    setVoidModal({
      open:true,
      row,
      reason:"",
      approver:"",
      note:"",
    });
  };

  const closeVoid=()=>
    setVoidModal({
      open:false,
      row:null,
      reason:"",
      approver:"",
      note:"",
    });

  const submitVoid=async()=>{
    if(!voidModal.row)return;
    const labelUid=getUid(voidModal.row);
    if(!labelUid)return;

    if(!voidModal.reason){
      toast.error("Enter a reason for voiding this label");
      return;
    }
    if(!voidModal.approver){
      toast.error("Enter approver name / ID for dual-auth");
      return;
    }

    try{
      const payload={
        status:"VOID",
        void_reason:`Reason: ${voidModal.reason} | Approver: ${voidModal.approver}${
          voidModal.note?` | Note: ${voidModal.note}`:""
        }`,
        voided_at:nowISO(),
        voided_by:user?.email||user?.id||null,
      };

      const {error}=await supabase
        .from("label_registry")
        .update(payload)
        .eq("uid",labelUid);

      if(error)throw error;

      toast.success("Label voided in registry");

      closeVoid();

      if(locationCode)await loadCurrentAtLocation(locationCode);
      if(tab==="global")await loadGlobal();
    }catch(e){
      console.error(e);
      toast.error(e?.message||"Failed to void label");
    }
  };

  const openQC=(row)=>setQcModal({open:true,row,newStatus:"UNDER_QC",reason:""});
  const closeQC=()=>setQcModal({open:false,row:null,newStatus:"UNDER_QC",reason:""});

  const submitQC=async()=>{
    const row=qcModal.row;
    const labelUid=getUid(row);
    if(!labelUid)return;

    if(qcModal.newStatus==="QC_RELEASED"&&!canSetQCReleased){
      toast.error("Only QA can set QC Released");
      return;
    }

    await toast.promise(
      insertQualityEvent({
        label_uid:labelUid,
        new_status:qcModal.newStatus,
        reason:qcModal.reason||null,
      }),
      {
        loading:"Updating QC status…",
        success:"QC status updated",
        error:(e)=>e?.message||"QC update failed",
      }
    );

    closeQC();
    setQcRefreshTick((v)=>v+1);
    await loadCurrentAtLocation();
    if(tab==="global")await loadGlobal();
  };

  const [selected,setSelected]=useState(new Set());
  useEffect(()=>{
    if(locationCode){
      setSelected(new Set());
      loadCurrentAtLocation(locationCode);
    }else{
      setCurrent([]);
      setSelected(new Set());
    }

    // ✅ reset learning gate when location changes
    setPutInVerified(false);
    setLastPutIn({uid:"",loc:""});

    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[locationCode]);

  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        setLocLoading(true);
        const [locRes,areaRes,depRes,subRes,plantRes]=await Promise.all([
          supabase
            .from("location_master")
            .select("id,location_id,location_name,area_uid,status")
            .order("location_id",{ascending:true}),
          supabase.from("area_master").select("id,area_name,department_uid,status"),
          supabase
            .from("department_master")
            .select("id,department_name,subplant_uid,status"),
          supabase.from("subplant_master").select("id,subplant_name,plant_uid,status"),
          supabase
            .from("plant_master")
            .select("id,plant_name,plant_code,plant_id,status"),
        ]);
        for(const r of [locRes,areaRes,depRes,subRes,plantRes])
          if(r.error)throw r.error;

        const areasById=new Map((areaRes.data||[]).map((x)=>[x.id,x]));
        const depsById=new Map((depRes.data||[]).map((x)=>[x.id,x]));
        const subsById=new Map((subRes.data||[]).map((x)=>[x.id,x]));
        const plantsById=new Map((plantRes.data||[]).map((x)=>[x.id,x]));

        const std=(locRes.data||[])
          .filter((l)=>!!l.location_id)
          .map((l)=>{
            const area=areasById.get(l.area_uid);
            const dep=area?depsById.get(area.department_uid):undefined;
            const sub=dep?subsById.get(dep.subplant_uid):undefined;
            const pla=sub?plantsById.get(sub.plant_uid):undefined;
            const isActive=
              (l.status||"Active")!=="Inactive"&&
              (area?.status||"Active")!=="Inactive"&&
              (dep?.status||"Active")!=="Inactive"&&
              (sub?.status||"Active")!=="Inactive"&&
              (pla?.status||"Active")!=="Inactive";
            return{
              id:l.id,
              code:l.location_id,
              name:l.location_name||l.location_id,
              plant:pla?.plant_name||pla?.plant_code||pla?.plant_id||"",
              subplant:sub?.subplant_name||"",
              department:dep?.department_name||"",
              area:area?.area_name||"",
              is_active:isActive,
            };
          });

        if(!active)return;
        setLocations(std);
        setPlants(uniqBy(std.map((r)=>r.plant).filter(Boolean),(x)=>x));
        setSubplants([]);
        setDepartments([]);
        setAreas([]);
      }catch(e){
        console.error(e);
        toast.error(e?.message||"Failed to load locations");
      }finally{
        if(active)setLocLoading(false);
      }
    })();
    return()=>{
      active=false;
    };
  },[]);

  const scopedLocations=useMemo(
    ()=>
      locations.filter(
        (r)=>
          r.is_active!==false&&
          (!plant||r.plant===plant)&&
          (!subplant||r.subplant===subplant)&&
          (!department||r.department===department)&&
          (!area||r.area===area)
      ),
    [locations,plant,subplant,department,area]
  );

  useEffect(()=>{
    const subs=uniqBy(
      scopedLocations.map((r)=>r.subplant).filter(Boolean),
      (x)=>x
    );
    setSubplants(subs);
    setSubplant((v)=>(v&&subs.includes(v)?v:""));
  },[scopedLocations]);

  useEffect(()=>{
    const deps=uniqBy(
      scopedLocations.map((r)=>r.department).filter(Boolean),
      (x)=>x
    );
    setDepartments(deps);
    setDepartment((v)=>(v&&deps.includes(v)?v:""));
  },[scopedLocations]);

  useEffect(()=>{
    const ars=uniqBy(
      scopedLocations.map((r)=>r.area).filter(Boolean),
      (x)=>x
    );
    setAreas(ars);
    setArea((v)=>(v&&ars.includes(v)?v:""));
  },[scopedLocations]);

  const locationOptions=useMemo(
    ()=>
      scopedLocations.map((r)=>({
        id:r.id,
        code:r.code,
        label:r.code+(r.name&&r.name!==r.code?` — ${r.name}`:""),
      })),
    [scopedLocations]
  );

  useEffect(()=>{
    if(!locationId)return;
    if(!locationOptions.some((o)=>o.id===locationId)){
      setLocationId("");
      setLocationCode("");
      setCurrent([]);
    }
  },[locationOptions,locationId]);

  const allSelected=useMemo(
    ()=>current.length>0&&selected.size===current.length,
    [current,selected]
  );
  const toggleSelect=(uid)=>{
    setSelected((prev)=>{
      const next=new Set(prev);
      if(next.has(uid))next.delete(uid);
      else next.add(uid);
      return next;
    });
  };
  const clearSelection=()=>setSelected(new Set());
  const toggleSelectAll=()=>{
    if(allSelected)return clearSelection();
    setSelected(new Set(current.map((r)=>getUid(r))));
  };

  const emptySelected=async()=>{
  if(!locationCode)return;

  const rows=(current||[])
    .filter((r)=>{
      const uid=toShort(getUid(r));
      return uid&&selected.has(uid);
    });

  if(!rows.length)return toast.error("Select at least one material.");
  if(!confirm(`Remove ${rows.length} selected material(s) from ${locationCode}?`))return;

  await toast.promise(
    insertEvents(
      rows.map((r)=>{
        const uid=toShort(getUid(r));
        return{
          label_uid:uid,
          from_location:r.location_code||locationCode||null,
          to_location:null,
          event_type:"EMPTY_OUT",
          qty:0,
          container_count:0,
          movement_reason:moveReason||null,
          movement_note:moveNote||null,
          event_at:nowISO(),
          done_by:doneBy||user?.email||null,
        };
      })
    ),
    {
      loading:"Removing selected…",
      success:"Selected removed",
      error:(e)=>e?.message||"Failed to remove selected",
    }
  );

  clearSelection();
  await loadCurrentAtLocation();
};

  const sortByPolicy=(rows)=>{
  const arr=[...(rows||[])];

  if(policy==="FIFO"){
    arr.sort((a,b)=>{
      const ra=a.fifo_rank??999999;
      const rb=b.fifo_rank??999999;
      if(ra!==rb)return ra-rb;
      return(
        new Date(a.printed_at||a.placed_at||0)-
        new Date(b.printed_at||b.placed_at||0)
      );
    });
  }else if(policy==="FEFO"){
    arr.sort((a,b)=>{
      const fa=a.fefo_rank??999999;
      const fb=b.fefo_rank??999999;
      if(fa!==fb)return fa-fb;
      const ea=a.exp_date?new Date(a.exp_date).getTime():Number.MAX_SAFE_INTEGER;
      const eb=b.exp_date?new Date(b.exp_date).getTime():Number.MAX_SAFE_INTEGER;
      if(ea!==eb)return ea-eb;
      return(
        new Date(a.printed_at||a.placed_at||0)-
        new Date(b.printed_at||b.placed_at||0)
      );
    });
  }else{
    // MANUAL: do not sort (keep incoming order)
  }

  return arr;
};

  const sortedCurrent=useMemo(()=>sortByPolicy(current),[current,policy]);
  const sortedGlobal=useMemo(()=>sortByPolicy(filteredGlobal),[filteredGlobal,policy]);
  const locationSummary=useMemo(
    ()=>summarizeMaterials(sortedCurrent),
    [sortedCurrent]
  );

  const [cards,setCards]=useState([]);
  const [cardsLoading,setCardsLoading]=useState(false);

  const fetchCardsForLocation=async(locCode)=>{
    if(!locCode)return[];
    const {data,error}=await supabase
      .from("vw_palletize_cards")
      .select(`
        uid, location_code, status,
        grn_no, line_no, kind,
        material_code, material_desc, item_code,
        uom, uom_name, uom_decimals,
        label_net_qty, label_containers, container_index,
        item_batch_no, invoice_no,
        vendor_code, lr_no, vehicle, pack_size,
        printed_by, printed_at
      `)
      .eq("location_code",locCode)
      .order("printed_at",{ascending:false});

    if(error){
      console.warn("palletize load error:",error);
      return[];
    }
    return data||[];
  };

  useEffect(()=>{
    let active=true;
    (async()=>{
      if(!locationCode){
        setCards([]);
        return;
      }
      setCardsLoading(true);
      try{
        const rows=await fetchCardsForLocation(locationCode);
        if(active)setCards(rows);
      }finally{
        if(active)setCardsLoading(false);
      }
    })();
    return()=>{
      active=false;
    };
  },[locationCode]);

  const locationAlerts=useMemo(()=>{
    let expDue=0,
      expSoon=0,
      retDue=0,
      retSoon=0;
    for(const r of sortedCurrent){
      const de=daysUntil(r.exp_date);
      const dr=daysUntil(r.next_inspection_date);
      if(de!=null){
        if(de<0)expDue++;
        else if(de<=15)expSoon++;
      }
      if(dr!=null){
        if(dr<0)retDue++;
        else if(dr<=15)retSoon++;
      }
    }
    return{expDue,expSoon,retDue,retSoon};
  },[sortedCurrent]);

  const openDetails=async(row)=>{
    const uid=getUid(row);
    setDetailRow(row);
    try{
      const [labelMap,qMap]=await Promise.all([
        fetchLatestLabelsByUids([uid]),
        fetchQualityByUids([uid]),
      ]);
      const qrow=qMap.get(uid);
      const merged=normalizeViewRow({
        ...(row||{}),
        ...(labelMap.get(uid)||{}),
        ...(qrow
          ?{
            quality_status:qrow.quality_status,
            quality_changed_at:qrow.quality_changed_at,
            quality_reason:qrow.quality_reason,
          }
          :{}),
      });
      setDetailRow(merged);
    }catch(e){
      console.warn("detail enrich failed",e);
    }
  };
  const closeDetails=()=>setDetailRow(null);

  const locationAlertsTotal=
    locationAlerts.expDue+
    locationAlerts.expSoon+
    locationAlerts.retDue+
    locationAlerts.retSoon;

  const [isAdmin,setIsAdmin]=useState(false);

  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const {data}=await supabase.rpc("dx_is_admin");
        if(active)setIsAdmin(!!data);
      }catch{
        if(active)setIsAdmin(false);
      }
    })();
    return()=>{active=false;};
  },[]);

  const canRemove=isAdmin;

  return(
    <div className="p-3 sm:p-4">
      {/* Header */}
      <div className="rounded-xl overflow-hidden mb-3">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-3 sm:px-4 py-2.5 flex items-center gap-2">
          <Boxes className="w-5 h-5 opacity-90"/>
          <div className="text-lg font-semibold">Palletization / Put-Away</div>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/95 text-blue-800 px-2 py-[2px] text-[11px] border border-white/70 shadow-sm">
            <CheckCircle2 className="w-3 h-3"/> Scan Location → Scan Material
          </span>
        </div>

        {/* Filters + selector */}
        <div className="bg-white p-3 border-b">
          {locLoading?(
            <div className="grid grid-cols-12 gap-3">
              {Array.from({length:6}).map((_,i)=>(
                <Skeleton
                  className="h-9 w-full col-span-12 md:col-span-6 xl:col-span-3"
                  key={`sk-loc-${i}`}
                />
              ))}
            </div>
          ):(
            <div className="grid grid-cols-12 gap-3 items-end">
              <div className="col-span-12 md:col-span-6 xl:col-span-3">
                <Label className="text-xs flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-700"/> Plant
                </Label>
                <select
                  className="w-full border rounded-md h-10 px-2"
                  value={plant}
                  onChange={(e)=>setPlant(e.target.value)}
                >
                  <option value="">All</option>
                  {plants.map((p)=>(
                    <option key={p}value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12 md:col-span-6 xl:col-span-3">
                <Label className="text-xs flex items-center gap-2">
                  <Factory className="w-4 h-4 text-blue-700"/> Sub-plant
                </Label>
                <select
                  className="w-full border rounded-md h-10 px-2"
                  value={subplant}
                  onChange={(e)=>setSubplant(e.target.value)}
                >
                  <option value="">All</option>
                  {subplants.map((p)=>(
                    <option key={p}value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12 md:col-span-6 xl:col-span-3">
                <Label className="text-xs flex items-center gap-2">
                  <PackageSearch className="w-4 h-4 text-blue-700"/> Department
                </Label>
                <select
                  className="w-full border rounded-md h-10 px-2"
                  value={department}
                  onChange={(e)=>setDepartment(e.target.value)}
                >
                  <option value="">All</option>
                  {departments.map((p)=>(
                    <option key={p}value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12 md:col-span-6 xl:col-span-3">
                <Label className="text-xs flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-700"/> Area
                </Label>
                <select
                  className="w-full border rounded-md h-10 px-2"
                  value={area}
                  onChange={(e)=>setArea(e.target.value)}
                >
                  <option value="">All</option>
                  {areas.map((p)=>(
                    <option key={p}value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12">
                <Label className="text-xs flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-700"/> Location
                </Label>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    className="w-[320px] border rounded-md h-10 px-2"
                    value={locationId}
                    onChange={(e)=>{
                      const id=e.target.value;
                      const hit=locations.find((l)=>l.id===id);
                      setLocationId(id);
                      setLocationCode(hit?.code||"");
                      if(hit?.code)loadCurrentAtLocation(hit.code);
                    }}
                  >
                    <option value="">— Select —</option>
                    {locationOptions.map((o)=>(
                      <option key={o.id||o.code}value={o.id||""}>
                        {o.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Policy</Label>
                    <select
                      className="border rounded-md h-10 px-2"
                      value={policy}
                      onChange={(e)=>setPolicy(e.target.value)}
                    >
                      <option value="FEFO">FEFO (Expiry)</option>
                      <option value="FIFO">FIFO (Arrival)</option>
                      <option value="MANUAL">Manual</option>
                    </select>
                  </div>

                  <Button
                    variant="outline"
                    className="h-10 gap-1"
                    onClick={()=>{
                      setPlant("");
                      setSubplant("");
                      setDepartment("");
                      setArea("");
                      setLocationId("");
                      setLocationCode("");
                      setCurrent([]);
                      setCards([]);
                      setPreview(null);
                      setScanLoc("");
                      setScanUID("");
                      setSelected(new Set());
                      setMoveReason("");
                      setMoveNote("");
                    }}
                  >
                    <RefreshCw className="w-4 h-4"/> Clear
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-2 flex items-center gap-2">
        <Button
          variant={tab==="location"?"default":"outline"}
          onClick={()=>setTab("location")}
        >
          Location Mode
        </Button>
        <Button
          variant={tab==="global"?"default":"outline"}
          onClick={()=>setTab("global")}
        >
          Global View
        </Button>
      </div>

      {/* Location Mode */}
      {tab==="location"&&(
        <>
          <Card className="overflow-hidden mb-3">
            <div className="px-3 py-2 border-b bg-slate-100 text-sm font-semibold">Scan</div>
            <div className="p-3 grid grid-cols-12 gap-3">
              <div className="col-span-12 md:col-span-6">
                <Label className="text-xs flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-700"/> Scan Location
                </Label>
                <div className="flex gap-2">
                  <Input
                    ref={scanLocRef}
                    className="h-10"
                    placeholder="Scan/enter location code"
                    value={scanLoc}
                    onChange={(e)=>setScanLoc(e.target.value)}
                    onKeyDown={(e)=>e.key==="Enter"&&handleScanLocation()}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  <Button className="h-10 gap-1"onClick={handleScanLocation}>
                    <ScanLine className="w-4 h-4"/> Set
                  </Button>
                </div>
              </div>

              <div className="col-span-12 md:col-span-6">
                <Label className="text-xs flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-blue-700"/> Scan Material Label (UID)
                </Label>
                <div className="flex gap-2">
                  <Input
                    ref={scanUIDRef}
                    className="h-10"
                    placeholder="Scan/enter label UID"
                    value={scanUID}
                    onChange={(e)=>setScanUID(e.target.value)}
                    onKeyDown={(e)=>e.key==="Enter"&&handleScanUID()}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  <Button className="h-10 gap-1"onClick={handleScanUID}>
                    {labelLoading?(
                      <Loader2 className="w-4 h-4 animate-spin"/>
                    ):(
                      <ScanLine className="w-4 h-4"/>
                    )}
                    Lookup
                  </Button>
                </div>
                <div className="text-[11px] text-slate-600 mt-1 flex items-center gap-1">
                  <Info className="w-3 h-3"/> Duplicate scans are handled (smart transfer/adjust).
                </div>
              </div>
            </div>

            {preview&&(
              <div className="px-3 pb-3">
                <div className="rounded border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm mb-2">
                    <code className="px-1.5 py-[2px] rounded bg-slate-50 border text-xs">
                      {preview.uid}
                    </code>
                    {preview?.__adhoc&&(
                      <span className={`inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${TONE_CLS.amber}`}>
                        Ad-hoc UID (not printed)
                      </span>
                    )}
                    {"alreadyAt"in preview&&preview.alreadyAt?(
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${TONE_CLS.rose}`}
                      >
                        Currently at {preview.alreadyAt}
                      </span>
                    ):(
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-[2px] rounded border text-xs ${TONE_CLS.blue}`}
                      >
                        Location → {locationCode||"-"}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-12 gap-2 text-sm">
                    <div className="col-span-12 md:col-span-6">
                      <div className="font-medium">
                        {preview.material_code} • {preview.material_desc}
                      </div>
                      <div className="text-[12px] text-slate-600">
                        Item: {preview.item_code||"-"} • UOM: {preview.uom_display||preview.uom||"-"}
                      </div>
                      <div className="text-[12px] text-slate-600">
                        GRN: {preview.grn_no} • Line: {preview.line_no}
                      </div>
                    </div>
                    <div className="col-span-12 md:col-span-6">
                      <div className="text-[12px]">
                        Qty (label): <b>{fixed3(preview.net_qty)}</b>
                      </div>
                      <div className="text-[12px]">
                        Container: <b>{preview.container_index||"-"}</b> of{" "}
                        <b>{preview.num_containers||"-"}</b>
                      </div>
                      <div className="text-[12px]">
                        Item Batch No.: <b>{preview.item_batch_no||"-"}</b>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-4">
                      <Label className="text-xs">Movement Reason</Label>
                      <select
                        className="w-full border rounded-md h-9 px-2"
                        value={moveReason}
                        onChange={(e)=>setMoveReason(e.target.value)}
                      >
                        <option value="">
                          {reasonMode==="PUTIN"
                          ?"— Select Put In / Put-Away reason —"
                          :"— Select General Movement reason —"}
                        </option>

                        {reasonGroupsForMode.map((g)=>(
                          <optgroup key={g.group}label={g.group}>
                            {g.options.map((r)=>(
                              <option key={r.value}value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-12 sm:col-span-8">
                      <Label className="text-xs">Reason Note / Reference</Label>
                      <Input
                        className="h-9"
                        placeholder="e.g. MFG-ORD-1234 / DEV-42 / note"
                        value={moveNote}
                        onChange={(e)=>setMoveNote(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-12 gap-2">
                   <div className="col-span-12 sm:col-span-4">
                   <Label className="text-xs">Sampling UID</Label>
                    <Input
                      value={samplingUID}
                      onChange={(e)=>setSamplingUID(e.target.value)}
                      placeholder="Paste sampling_uid (uuid)"
                      className="h-9 font-mono text-xs"
                   />
                    </div>

                  <div className="col-span-12 sm:col-span-8 flex items-end gap-2">
                    <Button
                       variant="outline"
                       className="h-9 gap-1"
                       onClick={openQCSampling}
                       title="Record QC sampling against this label"
                     >
                       <FlagTriangleRight className="w-4 h-4"/> QC Sampling
                     </Button>

                     <div className="text-[11px] text-slate-600">
                      Records sampling label details and supports relocation reconciliation.
                    </div>
                  </div>
                </div>

                  <div className="mt-3 grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-3">
                      <Label className="text-xs">Put-In Quantity (abs)</Label>
                      <Input
                        value={putQty}
                        onChange={(e)=>setPutQty(e.target.value)}
                        placeholder="e.g. 1.000"
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-12 sm:col-span-3">
                      <Label className="text-xs">Put-In Containers (abs)</Label>
                      <Input
                        value={putContainers}
                        onChange={(e)=>setPutContainers(e.target.value)}
                        placeholder="e.g. 1"
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-12 sm:col-span-4">
                      <Label className="text-xs">Done by</Label>
                      <Input
                        value={doneBy}
                        onChange={(e)=>setDoneBy(e.target.value)}
                        placeholder="operator name / id"
                        className="h-9"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-3">
                      <Label className="text-xs">Pick Qty (consume)</Label>
                      <Input
                        value={pickQty}
                        onChange={(e)=>setPickQty(e.target.value)}
                        placeholder="e.g. 0.250"
                        className="h-9"
                      />
                    </div>
                    <div className="col-span-12 sm:col-span-3">
                      <Label className="text-xs">Pick Containers</Label>
                      <Input
                        value={pickContainers}
                        onChange={(e)=>setPickContainers(e.target.value)}
                        placeholder="e.g. 1"
                        className="h-9"
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      onClick={()=>{
                        setReasonMode("PUTIN");
                        smartPutAway();
                        }}
                      >
                        Put In
                      </Button>
                    
                    <Button
                      variant="outline"
                      onClick={()=>{
                        setReasonMode("MOVE");
                        pickFromPreview();
                      }}
                      title="Consume from this location"                      
                    >
                      Picking
                    </Button>

                    <Button
                      variant="outline"
                      onClick={()=>{
                        setReasonMode("MOVE");
                        putawayOutFromPreview();
                      }}
                      title="Set OUT from its current location"
                    >
                      Putaway (OUT)
                    </Button>
                    <div className="text-[11px] text-slate-600 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3"/> Defaults to <b>QUARANTINE</b> after first put-in.                      
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>

          <div className="mt-3 flex items-center gap-2">
            {putInVerified?(
              <CompleteLearningStepButton flowKey="material-inward" stepId="palletization"/>
            ):(
              <Button variant="outline"disabled className="gap-1"title="Complete Put-In first (material must be IN the location)">
                <LockKeyhole className="w-4 h-4"/> Complete Step (Locked)
              </Button>
            )}

            {!!lastPutIn.uid&&(
              <div className="text-[11px] text-slate-600">
                Last Put-In: <span className="font-mono">{lastPutIn.uid}</span> →{" "}
                <b>{lastPutIn.loc||"-"}</b>
              </div>
            )}
          </div>

          <div className="mt-3">
            <LocationHealthCard
              totalLabels={locationSummary.total}
              expiredLabels={locationSummary.exp}
              labelsDueSoon={locationSummary.expSoon}
              retestDue={locationSummary.retDue}
            />
          </div>

          <Card className="overflow-hidden">
            <div className="px-3 py-2 border-b bg-slate-100 flex items-center justify-between">
              <div className="text-sm font-semibold">
                Current at Location • {locationCode||"—"}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  className="h-9 w-60"
                  placeholder="Transfer → location (code)"
                  value={transferTo}
                  onChange={(e)=>setTransferTo(e.target.value)}
                  autoCapitalize="characters"
                />
                <Button
                  variant="outline"
                  className="gap-1"
                  onClick={()=>loadCurrentAtLocation()}
                >
                  <RefreshCw className="w-4 h-4"/> Refresh
                </Button>
                <Button
                  variant="outline"
                  className="gap-1"
                  onClick={emptySelected}
                  disabled={!selected.size}
                  title="Remove only the ticked rows"
                >
                  <Trash2 className="w-4 h-4"/> Empty Selected
                </Button>
                <Button
                  variant="outline"
                  className="gap-1"
                  onClick={emptyOutLocation}
                  disabled={!locationCode}
                >
                  <Trash2 className="w-4 h-4"/> Empty Location
                </Button>
              </div>
            </div>

            {locationAlertsTotal>0&&(
              <div className="px-3 pt-3">
                <div className={`text-xs px-3 py-2 rounded border ${TONE_CLS.amber} flex items-center gap-2`}>
                  <Bell className="w-4 h-4"/>
                  <div className="font-medium">Upcoming / Overdue:</div>
                  {locationAlerts.expDue>0&&(
                    <span><b>{locationAlerts.expDue}</b> expired</span>
                  )}
                  {locationAlerts.expSoon>0&&(
                    <span><b>{locationAlerts.expSoon}</b> expire ≤15d</span>
                  )}
                  {locationAlerts.retDue>0&&(
                    <span><b>{locationAlerts.retDue}</b> retest overdue</span>
                  )}
                  {locationAlerts.retSoon>0&&(
                    <span><b>{locationAlerts.retSoon}</b> retest ≤15d</span>
                  )}
                </div>
              </div>
            )}

            <div className="p-3 overflow-x-auto">
              {listLoading?(
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Array.from({length:6}).map((_,i)=>(
                    <Skeleton key={`sk-list-${i}`}className="h-16 w-full"/>
                  ))}
                </div>
              ):sortedCurrent.length?(
                <table className="min-w-[1750px] w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left w-[44px]">
                        <input type="checkbox"checked={allSelected}onChange={toggleSelectAll}/>
                      </th>
                      <th className="p-2 text-left">UID</th>
                      <th className="p-2 text-left">Material</th>
                      <th className="p-2 text-left">Item</th>
                      <th className="p-2 text-left">Qty (current)</th>
                      <th className="p-2 text-left">Containers</th>
                      <th className="p-2 text-left">Item Batch No.</th>
                      <th className="p-2 text-left">Expiry</th>
                      <th className="p-2 text-left">Retest</th>
                      <th className="p-2 text-left">QC</th>
                      <th className="p-2 text-left">Policy Rank</th>
                      <th className="p-2 text-left w-[640px]">Actions</th>
                      <th className="p-2 text-left w-[120px]">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedCurrent.map((r)=>(
                      <tr key={getUid(r)}>
                        <td className="p-2 border-b">
                          <input
                            type="checkbox"
                            checked={selected.has(getUid(r))}
                            onChange={()=>toggleSelect(getUid(r))}
                          />
                        </td>
                        <td className="p-2 border-b font-mono text-xs">{getUid(r)}</td>
                        <td className="p-2 border-b">
                          <div className="font-medium">{r.material_code}</div>
                          <div className="text-xs text-slate-600">{r.material_desc}</div>
                        </td>
                        <td className="p-2 border-b">{r.item_code||"-"}</td>
                        <td className="p-2 border-b">
                          {fixed3(r.qty??r.net_qty??0)} {r.uom_display||r.uom||""}
                        </td>
                        <td className="p-2 border-b">{containerText(r)}</td>
                        <td className="p-2 border-b">{r.item_batch_no||"-"}</td>
                        <td className="p-2 border-b">{dateBadge(r.exp_date,"Expiry")}</td>
                        <td className="p-2 border-b">{dateBadge(r.next_inspection_date,"Retest")}</td>
                        <td className="p-2 border-b">
                          <span className={qcPillClass(r.quality_status)}>
                            <ShieldCheck className="w-3 h-3"/>
                            {r.quality_status||"QUARANTINE"}
                          </span>
                        </td>
                        <td className="p-2 border-b">
                          {policy==="FEFO"
                            ?r.fefo_rank??"-"
                            :policy==="FIFO"
                              ?r.fifo_rank??"-"
                              :"-"}
                        </td>
                        <td className="p-2 border-b">
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              className="gap-1"
                              onClick={()=>transfer(r)}
                              title="Transfer to destination"
                            >
                              <ArrowLeftRight className="w-4 h-4"/> Transfer
                            </Button>
                            <Button
                              variant="outline"
                              className="gap-1"
                              onClick={()=>openConsume(r)}
                              title="Use / Consume"
                            >
                              <ScanLine className="w-4 h-4"/> Consume
                            </Button>
                            <Button
                              variant="outline"
                              className="gap-1"
                              onClick={()=>canRemove?removeRow(r):toast.error("Admin only")}
                              disabled={!canRemove}
                              title={canRemove?"Remove (set OUT)":"Admin only"}
                            >
                              <Trash2 className="w-4 h-4"/> Remove
                            </Button>
                            {canVoidLabel&&(
                              <Button
                                variant="outline"
                                className="gap-1"
                                onClick={()=>openVoid(r)}
                                title="Void this label in registry"
                              >
                                <Trash2 className="w-4 h-4"/> Void Label
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              className="gap-1"
                              onClick={()=>openQC(r)}
                              title="Change QC status"
                            >
                              <FlagTriangleRight className="w-4 h-4"/> Change QC
                            </Button>
                            <Button
                              variant="outline"
                              className="gap-1"
                              onClick={()=>openDates(r)}
                              title="Edit expiry / retest dates"
                            >
                              <CalendarClock className="w-4 h-4"/> Edit Dates
                            </Button>
                          </div>
                        </td>
                        <td className="p-2 border-b">
                          <Button
                            variant="outline"
                            className="h-8 px-2"
                            onClick={()=>openDetails(r)}
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ):(
                <div className="text-sm text-slate-500">
                  {locationCode
                    ?"No materials mapped yet."
                    :"Choose/scan a location to see mapped materials."}
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden mt-3">
            <div className="px-3 py-2 border-b bg-slate-100 flex items-center justify-between">
              <div className="text-sm font-semibold">
                Cards in this location (from labels) • {locationCode||"—"}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="gap-1"
                  onClick={async()=>{
                    if(!locationCode)return;
                    setCardsLoading(true);
                    try{
                      const rows=await fetchCardsForLocation(locationCode);
                      setCards(rows);
                    }finally{
                      setCardsLoading(false);
                    }
                  }}
                >
                  <RefreshCw className="w-4 h-4"/> Refresh
                </Button>
              </div>
            </div>

            <div className="p-3 overflow-x-auto">
              {cardsLoading?(
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Array.from({length:6}).map((_,i)=>(
                    <Skeleton key={`sk-cards-${i}`}className="h-16 w-full"/>
                  ))}
                </div>
              ):(cards||[]).length?(
                <table className="min-w-[1100px] w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left">UID</th>
                      <th className="p-2 text-left">Material</th>
                      <th className="p-2 text-left">Kind</th>
                      <th className="p-2 text-left">UOM</th>
                      <th className="p-2 text-left">Label Qty</th>
                      <th className="p-2 text-left">#Cntrs</th>
                      <th className="p-2 text-left">Invoice</th>
                      <th className="p-2 text-left">Vendor</th>
                      <th className="p-2 text-left">LR No.</th>
                      <th className="p-2 text-left">Vehicle</th>
                      <th className="p-2 text-left">Batch</th>
                      <th className="p-2 text-left">Printed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cards.map((r)=>(
                      <tr key={r.uid}className="align-top">
                        <td className="p-2 border-b">{r.uid}</td>
                        <td className="p-2 border-b">
                          <div className="font-medium">{r.material_code}</div>
                          <div className="text-xs text-slate-600">{r.material_desc||"-"}</div>
                        </td>
                        <td className="p-2 border-b">{r.kind||"-"}</td>
                        <td className="p-2 border-b">
                          <div className="font-medium">{r.uom||"-"}</div>
                          <div className="text-[11px] text-slate-500">{r.uom_name||""}</div>
                        </td>
                        <td className="p-2 border-b">{fmtQty(r.label_net_qty,r.uom_decimals??3)}</td>
                        <td className="p-2 border-b">{r.label_containers??"-"}</td>
                        <td className="p-2 border-b">{r.invoice_no??"-"}</td>
                        <td className="p-2 border-b">{r.vendor_code??"-"}</td>
                        <td className="p-2 border-b">{r.lr_no??"-"}</td>
                        <td className="p-2 border-b">{r.vehicle??"-"}</td>
                        <td className="p-2 border-b">{r.item_batch_no??"-"}</td>
                        <td className="p-2 border-b">
                          {r.printed_at?new Date(r.printed_at).toLocaleString():"-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ):(
                <div className="text-sm text-slate-500">
                  {locationCode?"No label cards found for this location.":"Choose a location."}
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden mt-3">
            <div className="px-3 py-2 border-b bg-slate-100 text-sm font-semibold">
              Status at Location • {locationCode||"—"}
            </div>
            <div className="p-3 overflow-x-auto">
              {listLoading?(
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Array.from({length:6}).map((_,i)=>(
                    <Skeleton key={`sk-status-${i}`}className="h-16 w-full"/>
                  ))}
                </div>
              ):sortedCurrent.length?(
                <table className="min-w-[1500px] w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left">UID</th>
                      <th className="p-2 text-left">Material</th>
                      <th className="p-2 text-left">Label Qty</th>
                      <th className="p-2 text-left">Live Qty</th>
                      <th className="p-2 text-left">Consumed</th>
                      <th className="p-2 text-left">% Rem</th>
                      <th className="p-2 text-left">Container</th>
                      <th className="p-2 text-left">Usage</th>
                      <th className="p-2 text-left">QC</th>
                      <th className="p-2 text-left w-[120px]">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedCurrent.map((r)=>{
                      const s=deriveStatus(r);
                      return(
                        <tr key={`status-${getUid(r)}`}>
                          <td className="p-2 border-b font-mono text-xs">{getUid(r)}</td>
                          <td className="p-2 border-b">
                            <div className="font-medium">{r.material_code}</div>
                            <div className="text-xs text-slate-600">{r.material_desc}</div>
                          </td>
                          <td className="p-2 border-b">
                            {fixed3(s.labelQty)} {r.uom||""}
                          </td>
                          <td className="p-2 border-b">
                            {fixed3(s.liveQty)} {r.uom||""}
                          </td>
                          <td className="p-2 border-b">
                            {fixed3(s.consumedQty)} {r.uom||""}
                          </td>
                          <td className="p-2 border-b">
                            {s.pctRemaining==null?"-":`${s.pctRemaining.toFixed(1)}%`}
                          </td>
                          <td className="p-2 border-b">{containerText(r)}</td>
                          <td className="p-2 border-b">
                            <span className={usagePillClass(s.usage)}>{s.usage}</span>
                          </td>
                          <td className="p-2 border-b">
                            <span className={qcPillClass(r.quality_status)}>
                              <ShieldCheck className="w-3 h-3"/>
                              {r.quality_status||"QUARANTINE"}
                            </span>
                          </td>
                          <td className="p-2 border-b">
                            <Button
                              variant="outline"
                              className="h-8 px-2"
                              onClick={()=>openDetails(r)}
                            >
                              Details
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ):(
                <div className="text-sm text-slate-500">No materials mapped yet.</div>
              )}
            </div>
          </Card>
        </>
      )}

      {/* Global View */}
      {tab==="global"&&(
        <Card className="overflow-hidden">
          <div className="px-3 py-2 border-b bg-slate-100 flex items-center justify-between">
            <div className="text-sm font-semibold">Global View • Mapped Materials (IN)</div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-slate-500"/>
                <Input
                  className="h-9 pl-8 w-[520px]"
                  placeholder="Search UID / material / item / batch / vendor / invoice / location / GRN / plant / QC"
                  value={globalQuery}
                  onChange={(e)=>setGlobalQuery(e.target.value)}
                />
              </div>
              <Label className="text-xs">Policy</Label>
              <select
                className="border rounded-md h-9 px-2"
                value={policy}
                onChange={(e)=>setPolicy(e.target.value)}
              >
                <option value="FEFO">FEFO</option>
                <option value="FIFO">FIFO</option>
                <option value="MANUAL">MANUAL</option>
              </select>
              <Button variant="outline"className="gap-1"onClick={loadGlobal}>
                <RefreshCw className="w-4 h-4"/> Refresh
              </Button>
            </div>
          </div>

          <div className="p-3 overflow-x-auto">
            {globalLoading?(
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Array.from({length:6}).map((_,i)=>(
                  <Skeleton key={`sk-gl-${i}`}className="h-16 w-full"/>
                ))}
              </div>
            ):(sortedGlobal||[]).length?(
              <table className="min-w-[1750px] w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="p-2 text-left">UID</th>
                    <th className="p-2 text-left">Location</th>
                    <th className="p-2 text-left">Material</th>
                    <th className="p-2 text-left">Item</th>
                    <th className="p-2 text-left">Qty (current)</th>
                    <th className="p-2 text-left">Containers</th>
                    <th className="p-2 text-left">Item Batch No.</th>
                    <th className="p-2 text-left">Expiry</th>
                    <th className="p-2 text-left">Retest</th>
                    <th className="p-2 text-left">QC</th>
                    <th className="p-2 text-left">Updated</th>
                    <th className="p-2 text-left w-[120px]">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {(sortedGlobal||[]).map((r)=>{
                    const key=`${getUid(r)}:${r.location_code}`;
                    return(
                      <tr key={key}>
                        <td className="p-2 border-b font-mono text-xs">{getUid(r)}</td>
                        <td className="p-2 border-b">{r.location_code}</td>
                        <td className="p-2 border-b">
                          <div className="font-medium">{r.material_code}</div>
                          <div className="text-xs text-slate-600">{r.material_desc}</div>
                        </td>
                        <td className="p-2 border-b">{r.item_code||"-"}</td>
                        <td className="p-2 border-b">
                          {fixed3((r.qty??r.net_qty)||0)} {r.uom_display||r.uom||""}
                        </td>
                        <td className="p-2 border-b">{r.containers??"-"}</td>
                        <td className="p-2 border-b">{r.item_batch_no||"-"}</td>
                        <td className="p-2 border-b">{dateBadge(r.exp_date,"Expiry")}</td>
                        <td className="p-2 border-b">{dateBadge(r.next_inspection_date,"Retest")}</td>
                        <td className="p-2 border-b">
                          <span className={qcPillClass(r.quality_status)}>
                            <ShieldCheck className="w-3 h-3"/>
                            {r.quality_status||"QUARANTINE"}
                          </span>
                        </td>
                        <td className="p-2 border-b">
                          {new Date(r.updated_at||r.printed_at||Date.now()).toLocaleString()}
                        </td>
                        <td className="p-2 border-b">
                          <Button
                            variant="outline"
                            className="h-8 px-2"
                            onClick={()=>openDetails(r)}
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ):(
              <div className="text-sm text-slate-500">No IN materials found.</div>
            )}
          </div>
        </Card>
      )}

      {/* Consume Modal */}
      <Modal
        open={consumeOpen}
        onClose={()=>setConsumeOpen(false)}
        title={`Consume • ${getUid(consumeRow)||""} @ ${consumeRow?.location_code||""}`}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline"onClick={()=>setConsumeOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitConsume}>Record Consumption</Button>
          </div>
        }
      >
        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-12 sm:col-span-6">
            <Label className="text-xs">Quantity to consume</Label>
            <Input
              value={consumeQty}
              onChange={(e)=>setConsumeQty(e.target.value)}
              placeholder="e.g. 0.250"
              className="h-9"
            />
          </div>
          <div className="col-span-12 sm:col-span-6">
            <Label className="text-xs">Containers to consume</Label>
            <Input
              value={consumeContainers}
              onChange={(e)=>setConsumeContainers(e.target.value)}
              placeholder="e.g. 1"
              className="h-9"
            />
          </div>

            <div className="col-span-12 sm:col-span-6">
            <Label className="text-xs">Movement Reason</Label>
            <select
              className="w-full border rounded-md h-9 px-2"
              value={consumeReason}
              onChange={(e)=>setConsumeReason(e.target.value)}
            >
              <option value="">— Select General Movement reason —</option>
              
                <optgroup label="General Movement">
                  {MOVEMENT_REASONS.map((r)=>(
                    <option key={r.value}value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </optgroup>              
            </select>
          </div>

          <div className="col-span-12">
            <Label className="text-xs">Reason Note / Reference</Label>
            <Input
              className="h-9"
              placeholder="e.g. MFG-ORD-1234 / DEV-42 / note"
              value={consumeNote}
              onChange={(e)=>setConsumeNote(e.target.value)}
            />
          </div>

          <div className="col-span-12 text-[11px] text-slate-600">
            This will be recorded as consumption from{" "}
            <b>{consumeRow?.location_code||"-"}</b> by{" "}
            <b>{doneBy||user?.email||"operator"}</b>.
          </div>
        </div>
      </Modal>

      {/* QC Status Modal */}
      <Modal
        open={qcModal.open}
        onClose={closeQC}
        title={`Change QC Status • ${getUid(qcModal.row)||""}`}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline"onClick={closeQC}>
              Cancel
            </Button>
            <Button onClick={submitQC}>Update QC</Button>
          </div>
        }
      >
        {qcModal.row?(
          <div className="space-y-3">
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <span>Current status:</span>
              <span className={qcPillClass(qcModal.row.quality_status)}>
                <ShieldCheck className="w-3 h-3"/>
                {qcModal.row.quality_status||"QUARANTINE"}
              </span>
            </div>

            <div>
              <Label className="text-xs">New QC Status</Label>
              <select
                className="w-full border rounded-md h-9 px-2 mt-1"
                value={qcModal.newStatus}
                onChange={(e)=>
                  setQcModal((prev)=>({...prev,newStatus:e.target.value}))
                }
              >
                <option value="UNDER_QC">Under QC</option>
                <option value="QUARANTINE">Quarantine</option>
                <option value="QC_RELEASED">QC Released</option>
                <option value="REJECTED">Rejected</option>
              </select>
              {qcModal.newStatus==="QC_RELEASED"&&!canSetQCReleased&&(
                <div className={`mt-2 text-[11px] px-2 py-1 rounded border ${TONE_CLS.rose}`}>
                  Only QA / Admin roles can set QC Released. You appear to have view-only access.
                </div>
              )}
            </div>

            <div>
              <Label className="text-xs">Reason / Comment</Label>
              <Input
                className="h-9"
                placeholder="e.g. All tests within limits"
                value={qcModal.reason}
                onChange={(e)=>
                  setQcModal((prev)=>({...prev,reason:e.target.value}))
                }
              />
            </div>
          </div>
        ):(
          <div className="text-sm text-slate-500">No label selected.</div>
        )}
      </Modal>

      {/* QC Sampling Modal */}
<Modal
  open={qcOpen}
  onClose={()=>setQcOpen(false)}
  title="QC Sampling"
  footer={
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline"onClick={()=>setQcOpen(false)}>Cancel</Button>
      <Button onClick={saveQCSampling}>Save</Button>
    </div>
  }
>
  <div className="space-y-4">
    <div className="text-sm text-slate-600">
      Label:{" "}
      <span className="font-mono text-slate-900">{preview?.uid}</span>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div className="md:col-span-1">
        <div className="text-xs text-slate-600 mb-1">RM Location (sample taken from)</div>
        <Input
          value={qcLocation}
          onChange={(e)=>setQcLocation(e.target.value)}
          className="h-9"
          placeholder={locationCode||"RM-001-A005"}
        />
      </div>

      <div className="md:col-span-1">
        <div className="text-xs text-slate-600 mb-1">
         Sample Qty ({preview?.uom_display||preview?.uom||"UOM"})
        </div>
        <Input
          value={qcQty}
          onChange={(e)=>setQcQty(e.target.value)}
          className="h-9"
          placeholder="0.000"
        />
      </div>

      <div className="md:col-span-1">
        <div className="text-xs text-slate-600 mb-1">Containers</div>
        <Input
          value={qcContainers}
          onChange={(e)=>setQcContainers(e.target.value)}
          className="h-9"
          placeholder="0"
        />
      </div>
    </div>

    <div>
      <div className="text-xs text-slate-600 mb-1">Note (optional)</div>
      <Input
        value={qcNote}
        onChange={(e)=>setQcNote(e.target.value)}
        className="h-9"
        placeholder="Sampling remarks…"
      />
    </div>

    <div className="text-[11px] text-slate-600">
      Saves sampling-label mapping (atomic), then refreshes the QC relocation worklist view.
    </div>
  </div>
</Modal>

      {/* Void Label Modal */}
      <Modal
        open={voidModal.open}
        onClose={closeVoid}
        title={`Void Label • ${getUid(voidModal.row)||""}`}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline"onClick={closeVoid}>
              Cancel
            </Button>
            <Button variant="destructive"onClick={submitVoid}>
              Void Label
            </Button>
          </div>
        }
      >
        {voidModal.row?(
          <div className="space-y-3">
            <div className="text-xs text-slate-600">
              This will mark the label as <b>VOID</b> in the label registry. Material mappings are
              not automatically removed; use <b>Empty</b> actions if needed.
            </div>

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-12">
                <Label className="text-xs">Reason for voiding</Label>
                <Input
                  className="h-9"
                  placeholder="e.g. Misprinted UID / wrong batch"
                  value={voidModal.reason}
                  onChange={(e)=>
                    setVoidModal((prev)=>({...prev,reason:e.target.value}))
                  }
                />
              </div>
              <div className="col-span-12 sm:col-span-6">
                <Label className="text-xs">Approver (name / ID)</Label>
                <Input
                  className="h-9"
                  placeholder="QA approver / supervisor"
                  value={voidModal.approver}
                  onChange={(e)=>
                    setVoidModal((prev)=>({...prev,approver:e.target.value}))
                  }
                />
              </div>
              <div className="col-span-12 sm:col-span-6">
                <Label className="text-xs">Additional note (optional)</Label>
                <Input
                  className="h-9"
                  placeholder="optional comment"
                  value={voidModal.note}
                  onChange={(e)=>
                    setVoidModal((prev)=>({...prev,note:e.target.value}))
                  }
                />
              </div>
            </div>
          </div>
        ):(
          <div className="text-sm text-slate-500">No label selected.</div>
        )}
      </Modal>

      {/* Edit Dates Modal */}
      <Modal
        open={datesModal.open}
        onClose={closeDates}
        title={`Edit Dates • ${getUid(datesModal.row)||""}`}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline"onClick={closeDates}>
              Cancel
            </Button>
            <Button
              onClick={async()=>{
                if(!datesModal.row)return;
                const uid=getUid(datesModal.row);
                if(!uid){
                  closeDates();
                  return;
                }
                try{
                  const payload={
                    exp_date:datesModal.exp||null,
                    next_inspection_date:datesModal.retest||null,
                  };
                  const {error}=await supabase
                    .from("label_registry")
                    .update(payload)
                    .eq("uid",uid);
                  if(error)throw error;
                  toast.success("Dates updated");
                  closeDates();
                  if(locationCode)await loadCurrentAtLocation(locationCode);
                  if(tab==="global")await loadGlobal();
                }catch(e){
                  console.error(e);
                  toast.error(e?.message||"Failed to update dates");
                }
              }}
            >
              Save Dates
            </Button>
          </div>
        }
      >
        {datesModal.row?(
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-12 sm:col-span-6">
              <Label className="text-xs">Expiry Date</Label>
              <Input
                type="date"
                className="h-9"
                value={datesModal.exp}
                onChange={(e)=>
                  setDatesModal((prev)=>({...prev,exp:e.target.value}))
                }
              />
            </div>
            <div className="col-span-12 sm:col-span-6">
              <Label className="text-xs">Retest / Next inspection</Label>
              <Input
                type="date"
                className="h-9"
                value={datesModal.retest}
                onChange={(e)=>
                  setDatesModal((prev)=>({...prev,retest:e.target.value}))
                }
              />
            </div>
            <div className="col-span-12 text-[11px] text-slate-600">
              Dates are stored in the label registry; FEFO policy will respect the updated expiry.
            </div>
          </div>
        ):(
          <div className="text-sm text-slate-500">No label selected.</div>
        )}
      </Modal>

{/* Details Modal */}
<Modal
  open={!!detailRow}
  onClose={closeDetails}
  title={`Label Details • ${getUid(detailRow)||""}`}
  footer={
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline"onClick={closeDetails}>
        Close
      </Button>
    </div>
  }
>
  {detailRow?(
    <div className="grid grid-cols-12 gap-4 text-sm">
      <div className="col-span-12 lg:col-span-7 space-y-2">
        <KV
          k="Material"
          v={
            (detailRow.material_code||"")+
            (detailRow.material_desc?` • ${detailRow.material_desc}`:"")
          }
        />
        <KV k="Item Code"v={detailRow.item_code}/>
        <KV k="Item Batch No."v={detailRow.item_batch_no}/>
        <KV
          k="GRN / Line"
          v={`${detailRow.grn_no||"-"} / ${detailRow.line_no||"-"}`}
        />
        <KV k="UOM"v={detailRow.uom_display||detailRow.uom}/>
        <KV
          k="Label Qty"
          v={`${fmtNum(detailRow.net_qty??detailRow.label_net_qty)} ${
            detailRow.uom_display||detailRow.uom||""
          }`}
        />
        <KV
          k="Current Qty"
          v={`${fmtNum(detailRow.qty??detailRow.net_qty)} ${
            detailRow.uom_display||detailRow.uom||""
          }`}
        />
        <KV k="Containers"v={containerText(detailRow)}/>
        <KV k="Location"v={detailRow.location_code}/>
        <KV k="Expiry"v={detailRow.exp_date?fmtDT(detailRow.exp_date):"-"}/>
        <KV
          k="Retest / Next Inspection"
          v={detailRow.next_inspection_date?fmtDT(detailRow.next_inspection_date):"-"}
        />
        <KV k="QC Status"v={detailRow.quality_status||"QUARANTINE"}/>
        <KV
          k="QC Changed At"
          v={detailRow.quality_changed_at?fmtDT(detailRow.quality_changed_at):"-"}
        />
        <KV k="QC Reason"v={detailRow.quality_reason}/>
        <KV k="Vendor"v={detailRow.vendor_code}/>
        <KV k="Vendor Batch"v={detailRow.vendor_batch_no}/>
        <KV k="Manufacturer"v={detailRow.manufacturer}/>
        <KV k="LR No."v={detailRow.lr_no}/>
        <KV k="Vehicle"v={detailRow.vehicle}/>
        <KV k="Invoice"v={detailRow.invoice_no}/>
        <KV k="Printed By"v={detailRow.printed_by}/>
        <KV k="Printed At"v={detailRow.printed_at?fmtDT(detailRow.printed_at):"-"}/>
      </div>

      <div className="col-span-12 lg:col-span-5 space-y-3">
        <div className="text-xs font-semibold flex items-center gap-2">
          <ArrowLeftRight className="w-3 h-3"/>
          Relocation / Issue Status
        </div>

        <RelocationStatusPanel
          key={`${getUid(detailRow)}:${qcRefreshTick}`}
          labelUid={getUid(detailRow)}
          materialCode={detailRow.material_code}
          itemBatchNo={detailRow.item_batch_no}
          labelQty={detailRow.net_qty??detailRow.qty}
          refreshKey={qcRefreshTick}
        />
      </div>
    </div>
  ):(
    <div className="text-sm text-slate-500">No label selected.</div>
  )}
</Modal>

{/* Assistant Panel (optional, simple attach) */}
{showAssistant&&(
  <div className="mt-4">
    <AgenticAssistantPanel/>
  </div>
)}
    </div>
  );
}
