// src/components/submodules/Dispensing/AreaEquipmentCleaning.jsx
import React,{useEffect,useMemo,useRef,useState,memo,useCallback}from "react";
import toast from "react-hot-toast";
import {
  RefreshCw,QrCode,ListChecks,CheckCheck,ShieldCheck,
  Play,StopCircle,Search,ChevronsRight,Loader2,BadgeCheck,
  ClipboardList,PlusCircle,Lock,Eye,Trash2,Printer,FileText,Info,X
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {useAuth}from "../../../contexts/AuthContext";
import logo from "../../../assets/logo.png";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* --------------- small helpers --------------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const todayYMD=()=>{const d=new Date(); const p=(n)=>String(n).padStart(2,"0"); return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
const fmtDT=(v)=>{if(!v)return"-"; try{const d=new Date(v); const p=(n)=>String(n).padStart(2,"0"); return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;}catch{return String(v);}};
const uniqBy=(arr,key)=>{const m=new Map(); for(const it of arr)if(!m.has(it[key]))m.set(it[key],it); return[...m.values()];};

/* --------------- UI constants --------------- */
const TYPE_OPTIONS=[
  {value:"Type-A",label:"Type-A (Product→Product Changeover)"},
  {value:"Type-B",label:"Type-B (Batch→Batch Changeover)"},
  {value:"Routine",label:"Routine Cleaning"},
  {value:"Sanitization",label:"Sanitization & Disinfection"},
  {value:"Deep",label:"Deep Cleaning"}
];

const STATUS_COLORS={
  DRAFT:"bg-gray-100 text-gray-700",
  UNDER_PROCESS:"bg-blue-100 text-blue-800",
  CLEANED:"bg-amber-100 text-amber-800",
  CHECKED:"bg-indigo-100 text-indigo-800",
  SUBMITTED:"bg-purple-100 text-purple-800",
  CANCELLED:"bg-red-100 text-red-700"
};

const LC_STATUS_COLORS={
  REQUIRED:"bg-amber-100 text-amber-800",
  NOT_REQUIRED:"bg-gray-100 text-gray-700",
  COMPLETED:"bg-emerald-100 text-emerald-800",
  PENDING:"bg-purple-100 text-purple-800"
};

const isAdminLike=(role)=>
  Array.isArray(role)
    ?role.some((r)=>["Super Admin","Admin"].includes(String(r||"").trim()))
    :["Super Admin","Admin"].includes(String(role||"").trim());

/* --------------- Dispensing defaults (area & equipment) --------------- */
const DEFAULT_DISPENSING_CHECKLIST=[
  "Entry log done; secondary gowning as per SOP",
  "Differential pressure within limits; indicator stickers OK",
  "RLAF/Dispensing booth filters & grill surfaces clean",
  "Booth glass/visor & light diffusers streak-free",
  "Floor & corners vacuumed/mopped; no spills/powder residue",
  "Walls/doors/handles wiped; pass-box inner/outer clean",
  "Weighing bench & working tops clean and dry",
  "Waste bin emptied, clean; fresh liner affixed",
  "Cleaning/sanitizer solution prepared & labeled (name, % w/v, prep/expiry)",
  "Environmental monitors (if installed) intact & covers clean",
  "Weighing balance pan, draft shield & housing clean and dry",
  "Scoop/spatula/thief cleaned, dry, free of burrs/rust",
  "Sieve set frame & mesh clean, intact; no deformation",
  "SS containers/bins/liners clean, dry, labeled 'CLEAN'",
  "Tare containers/boats clean & dry",
  "Scoops/sieves/tools stored in designated clean locations",
  "No previous product/labels/printouts present",
  "Counters free of unnecessary items; materials segregated",
  "Visual inspection completed; deviations/remarks recorded",
  "Documentation performed in real-time (ERES/initials)"
];
const buildChecklist=()=>DEFAULT_DISPENSING_CHECKLIST.map((item)=>({item,ok:true,remarks:""}));

/* --------------- instruction modal --------------- */
const InstructionsModal=({open,onClose,canAdmin})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Area & Equipment Cleaning (Dispensing)</div>
            <div className="text-sm text-white/90">Guided execution with create-first workflow and GMP-significant audit trail</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-3 py-1.5"
          >
            <X className="w-4 h-4"/>Close
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-auto space-y-4 text-sm text-slate-700">
          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="font-semibold text-slate-900 mb-1">Purpose</div>
            <div>
              This screen records dispensing area and equipment cleaning activity before material handling or related dispensing operations.
              It supports run creation, checklist execution, cleaned confirmation, checked confirmation, line-clearance decision, printable report,
              and GMP history tracking.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Operational flow</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select or scan Area.</li>
                <li>Select or scan one or more active Equipment.</li>
                <li>Select Type of Cleaning.</li>
                <li>Click <b>Start</b> to create cleaning run.</li>
                <li>Execute checklist during cleaning.</li>
                <li>Use <b>Cleaned</b> with e-sign after execution.</li>
                <li>Use <b>Checked By</b> with e-sign after verification.</li>
                <li>Choose whether line clearance is required.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Create-focused behavior</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Standard and Pro users primarily create and progress runs.</li>
                <li>Preview and report remain available for review and printing.</li>
                <li>Delete remains restricted to Admin or Super Admin only.</li>
                <li>History is read-only and intended for audit visibility.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Status meaning</div>
              <ul className="list-disc pl-5 space-y-1">
                <li><b>UNDER_PROCESS</b> — cleaning started, checklist in progress.</li>
                <li><b>CLEANED</b> — done by operator with e-sign.</li>
                <li><b>CHECKED</b> — verified by checker with e-sign.</li>
                <li><b>SUBMITTED</b> — line clearance required, pending next step.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Access note</div>
              <div>
                {canAdmin
                  ?"Your current role has admin privileges, so delete actions are enabled where applicable."
                  :"Your current role is operating in create-focused mode. Delete actions are intentionally hidden."}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* --------------- gradient header --------------- */
const Header=({onRefresh,onOpenInstructions})=>(
  <div className="rounded-2xl overflow-hidden mb-4 print:hidden">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
          Dispensing • Area & Equipment Cleaning
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenInstructions}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
          >
            <FileText className="w-4 h-4 mr-1"/>Instructions
          </button>

          <button onClick={onRefresh}className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <RefreshCw className="w-4 h-4 mr-1"/>Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="dispensing"
            stepId="area-equipment-cleaning"
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
          />

          <span className="px-2 py-1 rounded bg-white/10 text-white text-xs">{todayYMD()}</span>
        </div>
      </div>
    </div>
  </div>
);

/* --------------- Row with uncontrolled inputs --------------- */
const ChecklistRow=memo(function ChecklistRow({r,i,onCommit,onRemove,readOnly}){
  const safe=r||{item:"",ok:true,remarks:""};
  const itemRef=useRef(null);
  const remarksRef=useRef(null);
  const okRef=useRef(safe.ok??true);

  useEffect(()=>{
    if(itemRef.current)itemRef.current.value=safe.item||"";
    if(remarksRef.current)remarksRef.current.value=safe.remarks||"";
    okRef.current=safe.ok??true;
  },[i,safe.item,safe.remarks,safe.ok]);

  const commit=useCallback(()=>{
    onCommit(i,{item:itemRef.current?.value??"",ok:!!okRef.current,remarks:remarksRef.current?.value??""});
  },[i,onCommit]);

  return(
    <tr>
      <td className="border p-2">
        <input
          ref={itemRef}
          defaultValue={safe.item||""}
          className="border rounded px-2 py-1 w-full"
          onBlur={commit}
          disabled={readOnly}
        />
      </td>
      <td className="border p-2 text-center">
        <input
          type="checkbox"
          defaultChecked={safe.ok===true}
          onChange={(e)=>{okRef.current=e.target.checked; commit();}}
          disabled={readOnly}
        />
      </td>
      <td className="border p-2">
        <textarea
          ref={remarksRef}
          defaultValue={safe.remarks||""}
          placeholder="Optional notes"
          className="border rounded px-2 py-1 w-full min-h-[36px]"
          onBlur={commit}
          disabled={readOnly}
        />
      </td>
      <td className="border p-2 text-center">
        {!readOnly?(
          <button className="text-red-600 text-xs"onClick={()=>onRemove(i)}>Delete</button>
        ):(
          <span className="text-xs text-slate-400">—</span>
        )}
      </td>
    </tr>
  );
});

/* --------------- Main --------------- */
const AreaEquipmentCleaning=()=>{
  const auth=useAuth()||{};
  const {session,role}=auth;
  const email=session?.user?.email||"";
  const canAdmin=isAdminLike(role);

  const printRef=useRef(null);
  const logbookRef=useRef(null);
  const [exporting,setExporting]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);

  /* lookup */
  const [lookupRows,setLookupRows]=useState([]);
  const [loadingLookup,setLoadingLookup]=useState(false);

  const [plantUid,setPlantUid]=useState(null);
  const [subplantUid,setSubplantUid]=useState(null);
  const [departmentUid,setDepartmentUid]=useState(null);
  const [areaUid,setAreaUid]=useState(null);
  const [equipmentUids,setEquipmentUids]=useState([]);

  const SELECT_LOOKUP="equipment_uid,equipment_name,equipment_status,area_uid,area_id,area_name,department_uid,department_id,department_name,subplant_uid,subplant_id,subplant_name,plant_uid,plant_id,plant_name";

  const loadLookup=async()=>{
    try{
      setLoadingLookup(true);
      const {data,error}=await supabase.from("vw_equipment_lookup").select(SELECT_LOOKUP)
        .order("plant_name",{ascending:true})
        .order("subplant_name",{ascending:true})
        .order("department_name",{ascending:true})
        .order("area_name",{ascending:true})
        .order("equipment_name",{ascending:true});
      if(error){toast.error(`Lookup load failed: ${error.message}`); return;}
      setLookupRows(data||[]);
    }catch(e){
      if(e?.name!=="AbortError")toast.error(`Lookup: ${e.message||"failed"}`);
    }finally{setLoadingLookup(false);}
  };
  useEffect(()=>{loadLookup();},[]);

  const plantOptions=useMemo(()=>uniqBy(lookupRows.map((r)=>({value:r.plant_uid,label:r.plant_name})),"value"),[lookupRows]);
  const subplantOptions=useMemo(()=>{
    const rows=plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.subplant_uid,label:r.subplant_name,plant_uid:r.plant_uid})),"value");
  },[lookupRows,plantUid]);
  const departmentOptions=useMemo(()=>{
    const rows=subplantUid?lookupRows.filter((r)=>r.subplant_uid===subplantUid)
      :plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.department_uid,label:r.department_name,subplant_uid:r.subplant_uid})),"value");
  },[lookupRows,plantUid,subplantUid]);
  const areaOptions=useMemo(()=>{
    const rows=departmentUid?lookupRows.filter((r)=>r.department_uid===departmentUid)
      :subplantUid?lookupRows.filter((r)=>r.subplant_uid===subplantUid)
      :plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.area_uid,label:r.area_name,department_uid:r.department_uid})),"value");
  },[lookupRows,plantUid,subplantUid,departmentUid]);
  const equipmentOptions=useMemo(()=>{
    let rows=lookupRows;
    if(areaUid)rows=rows.filter((r)=>r.area_uid===areaUid);
    else if(departmentUid)rows=rows.filter((r)=>r.department_uid===departmentUid);
    else if(subplantUid)rows=rows.filter((r)=>r.subplant_uid===subplantUid);
    else if(plantUid)rows=rows.filter((r)=>r.plant_uid===plantUid);
    rows=rows.filter((r)=>((r.equipment_status||"").toLowerCase())==="active");
    return uniqBy(rows.map((r)=>({value:r.equipment_uid,label:r.equipment_name,area_uid:r.area_uid})),"value");
  },[lookupRows,plantUid,subplantUid,departmentUid,areaUid]);

  useEffect(()=>{setSubplantUid(null); setDepartmentUid(null); setAreaUid(null); setEquipmentUids([]);},[plantUid]);
  useEffect(()=>{setDepartmentUid(null); setAreaUid(null); setEquipmentUids([]);},[subplantUid]);
  useEffect(()=>{setAreaUid(null); setEquipmentUids([]);},[departmentUid]);
  useEffect(()=>{setEquipmentUids([]);},[areaUid]);

  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||"-";
  const equipmentName=(uid)=>lookupRows.find((r)=>r.equipment_uid===uid)?.equipment_name||uid||"-";

  /* main state */
  const [typeOfCleaning,setTypeOfCleaning]=useState("");
  const [scanArea,setScanArea]=useState("");
  const [scanEquip,setScanEquip]=useState("");
  const [current,setCurrent]=useState(null);
  const [siblings,setSiblings]=useState([]);
  const [checklistRows,setChecklistRows]=useState([]);
  const [lineClearanceReq,setLineClearanceReq]=useState(null);

  const [tab,setTab]=useState("manage");
  const [q,setQ]=useState("");
  const [tableRows,setTableRows]=useState([]);
  const [searching,setSearching]=useState(false);

  const [historyRows,setHistoryRows]=useState([]);
  const [historyQ,setHistoryQ]=useState("");
  const [loadingHistory,setLoadingHistory]=useState(false);

  const [cleanEsign,setCleanEsign]=useState({open:false,signedBy:"",remark:"",tsText:""});
  const [checkEsign,setCheckEsign]=useState({open:false,signedBy:"",remark:"",tsText:""});
  const [cleanSubmitting,setCleanSubmitting]=useState(false);
  const [checkSubmitting,setCheckSubmitting]=useState(false);

  const TBL="disp_area_equipment_cleaning";

  /* GMP history logger */
  const logCleaningHistory=useCallback(async({cleaning_id,serial_code,event_type,actor_esign,reason,snapshot})=>{
    try{
      if(!cleaning_id||!event_type)return;
      const payload={
        cleaning_id,
        serial_code:serial_code||null,
        event_type,
        actor_email:email||null,
        actor_esign:actor_esign||null,
        event_source:"AreaEquipmentCleaning",
        reason:reason||null,
        snapshot:snapshot||null
      };
      const {error}=await supabase.from("disp_area_equipment_cleaning_history").insert(payload);
      if(error)console.error("[DAEC history] insert failed",error);
    }catch(e){
      console.error("[DAEC history] unexpected",e);
    }
  },[email]);

  const reloadTable=async()=>{
    setSearching(true);
    try{
      let base=supabase.from(TBL).select("*").limit(200);
      if(q&&q.trim().length>1)base=base.or(`serial_code.ilike.%${q}%,type_of_cleaning.ilike.%${q}%`);
      let {data,error}=await base.order("created_at",{ascending:false});
      if(error){
        ({data,error}=await supabase.from(TBL).select("*").order("id",{ascending:false}).limit(200));
      }
      if(error)throw error;
      setTableRows(data||[]);
    }catch(err){
      if(err?.name!=="AbortError")toast.error(err.message||"Failed to load list");
      setTableRows([]);
    }
    setSearching(false);
  };
  useEffect(()=>{reloadTable();},[]);

  const loadHistory=useCallback(async()=>{
    setLoadingHistory(true);
    try{
      let base=supabase.from("vw_daec_history_flat").select("*").limit(500);
      const term=historyQ.trim();
      if(term.length>1){
        base=base.or(`serial_code.ilike.%${term}%,event_type.ilike.%${term}%,actor_email.ilike.%${term}%,actor_esign.ilike.%${term}%,module_scope.ilike.%${term}%`);
      }
      const {data,error}=await base.order("created_at",{ascending:false});
      if(error)throw error;
      setHistoryRows(data||[]);
    }catch(e){
      if(e?.name!=="AbortError")toast.error(e.message||"Failed to load history");
      setHistoryRows([]);
    }
    setLoadingHistory(false);
  },[historyQ]);
  useEffect(()=>{if(tab==="history")loadHistory();},[tab,loadHistory]);

  /* QR helpers */
  const applyAreaScan=(code)=>{
    setScanArea(code);
    if(!code)return;
    const byId=lookupRows.find((r)=>String(r.area_uid)===String(code));
    const byName=byId?null:lookupRows.find((r)=>((r.area_name||"").toLowerCase())===String(code).toLowerCase());
    const row=byId||byName;
    if(!row)return;
    setPlantUid(row.plant_uid);
    setSubplantUid(row.subplant_uid);
    setDepartmentUid(row.department_uid);
    setAreaUid(row.area_uid);
  };
  const applyEquipScan=(code)=>{
    setScanEquip(code);
    if(!code)return;
    const byId=lookupRows.find((r)=>String(r.equipment_uid)===String(code));
    const byName=byId?null:lookupRows.find((r)=>((r.equipment_name||"").toLowerCase())===String(code).toLowerCase());
    const row=byId||byName;
    if(!row)return;
    setPlantUid(row.plant_uid);
    setSubplantUid(row.subplant_uid);
    setDepartmentUid(row.department_uid);
    setAreaUid(row.area_uid);
    setEquipmentUids((prev)=>Array.from(new Set([...(prev||[]),row.equipment_uid])));
  };

  /* siblings by serial */
  const loadSiblingsBySerial=async(serial)=>{
    if(!serial){setSiblings([]); return;}
    const {data,error}=await supabase.from(TBL).select("*").eq("serial_code",serial).order("created_at",{ascending:true});
    if(!error)setSiblings(data||[]);
  };

  /* start run */
  const startRun=async()=>{
    if(!areaUid||!equipmentUids.length||!typeOfCleaning){
      toast.error("Select Area, ≥1 Equipment and Type of Cleaning.");
      return;
    }
    const runUid=(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():`${Date.now()}-tmp`;
    const runCode=`DAEC-${runUid.slice(0,8).toUpperCase()}`;

    const base={
      type_of_cleaning:typeOfCleaning,
      plant_uid:plantUid||null,
      subplant_uid:subplantUid||null,
      department_uid:departmentUid||null,
      area_uid:areaUid,
      status:"UNDER_PROCESS",
      started_at:new Date().toISOString(),
      started_by:email,
      stopped_at:null,
      cleaned_by:null,
      checked_at:null,
      checked_by:null,
      line_clearance_required:null,
      remarks:null,
      checklist:buildChecklist(),
      run_uid:runUid,
      run_code:runCode
    };

    try{
      const first=equipmentUids[0];
      const {data:firstIns,error:firstErr}=await supabase
        .from(TBL)
        .insert([{...base,equipment_uid:first}],{returning:"representation"})
        .select()
        .single();
      if(firstErr)throw firstErr;

      const serial=firstIns.serial_code;
      const rest=equipmentUids.slice(1).map((eu)=>({...base,equipment_uid:eu,serial_code:serial}));
      if(rest.length){
        const {error:restErr}=await supabase.from(TBL).insert(rest,{returning:"minimal"});
        if(restErr)throw restErr;
      }

      setCurrent(firstIns);
      setChecklistRows(firstIns.checklist||buildChecklist());
      setLineClearanceReq(null);

      await logCleaningHistory({
        cleaning_id:firstIns.id,
        serial_code:firstIns.serial_code||serial,
        event_type:"START",
        actor_esign:null,
        reason:null,
        snapshot:{
          ...base,
          plant_uid:plantUid||null,
          subplant_uid:subplantUid||null,
          department_uid:departmentUid||null,
          area_uid:areaUid,
          equipment_uid:firstIns.equipment_uid,
          run_uid:runUid,
          run_code:runCode,
          serial_code:serial,
          status_before:null,
          status_after:"UNDER_PROCESS"
        }
      });

      await loadSiblingsBySerial(serial);
      await reloadTable();
      toast.success(`Run started: ${serial} • ${equipmentUids.length} equipment`);
    }catch(e){
      if(e?.name!=="AbortError")toast.error(e.message||"Start failed");
    }
  };

  /* checklist editing */
  const addChecklistRow=()=>setChecklistRows((arr)=>[...arr,{item:"",ok:true,remarks:""}]);
  const onCommitRow=useCallback((i,patch)=>{setChecklistRows((arr)=>{const next=[...arr]; next[i]={...next[i],...patch}; return next;});},[]);
  const removeRow=(i)=>setChecklistRows((arr)=>arr.filter((_,idx)=>idx!==i));

  const saveCleaned=async({signedBy,remark}={})=>{
    if(!current?.id)return;
    const beforeStatus=current.status;
    const nowIso=new Date().toISOString();
    const payload={
      status:"CLEANED",
      stopped_at:nowIso,
      cleaned_by:email,
      cleaned_esign:signedBy||null,
      cleaned_remark:remark||null,
      checklist:checklistRows
    };
    setCurrent((c)=>({...c,...payload}));
    const {error}=await supabase.from(TBL).update(payload,{returning:"minimal"}).eq("id",current.id);
    if(error){toast.error(error.message); return;}
    await logCleaningHistory({
      cleaning_id:current.id,
      serial_code:current.serial_code||current.id,
      event_type:"CLEANED",
      actor_esign:signedBy||null,
      reason:remark||null,
      snapshot:{
        plant_uid:current.plant_uid||null,
        subplant_uid:current.subplant_uid||null,
        department_uid:current.department_uid||null,
        area_uid:current.area_uid||null,
        equipment_uid:current.equipment_uid||null,
        run_uid:current.run_uid||null,
        run_code:current.run_code||null,
        type_of_cleaning:current.type_of_cleaning||typeOfCleaning||"",
        status_before:beforeStatus||null,
        status_after:"CLEANED",
        started_at:current.started_at||null,
        started_by:current.started_by||null,
        stopped_at:nowIso,
        cleaned_by:email,
        cleaned_esign:signedBy||null,
        cleaned_remark:remark||null,
        line_clearance_required:current.line_clearance_required
      }
    });
    await reloadTable();
  };

  const setCheckedBy=async({signedBy,remark}={})=>{
    if(!current?.id)return;
    const beforeStatus=current.status;
    const nowIso=new Date().toISOString();
    const payload={
      status:"CHECKED",
      checked_at:nowIso,
      checked_by:email,
      checked_esign:signedBy||null,
      checked_remark:remark||null
    };
    setCurrent((c)=>({...c,...payload}));
    const {error}=await supabase.from(TBL).update(payload,{returning:"minimal"}).eq("id",current.id);
    if(error){toast.error(error.message); return;}
    setLineClearanceReq(null);
    await logCleaningHistory({
      cleaning_id:current.id,
      serial_code:current.serial_code||current.id,
      event_type:"CHECKED",
      actor_esign:signedBy||null,
      reason:remark||null,
      snapshot:{
        plant_uid:current.plant_uid||null,
        subplant_uid:current.subplant_uid||null,
        department_uid:current.department_uid||null,
        area_uid:current.area_uid||null,
        equipment_uid:current.equipment_uid||null,
        run_uid:current.run_uid||null,
        run_code:current.run_code||null,
        type_of_cleaning:current.type_of_cleaning||"",
        status_before:beforeStatus||null,
        status_after:"CHECKED",
        checked_at:nowIso,
        checked_by:email,
        checked_esign:signedBy||null,
        checked_remark:remark||null,
        line_clearance_required:current.line_clearance_required
      }
    });
    await reloadTable();
  };

  const chooseLC=async(val)=>{
    if(!current?.id)return;
    setLineClearanceReq(val);
    const beforeStatus=current.status;
    try{
      if(val===true){
        const {error}=await supabase.from(TBL).update({status:"SUBMITTED",line_clearance_required:true},{returning:"minimal"}).eq("id",current.id);
        if(error)throw error;
        setCurrent((c)=>({...c,status:"SUBMITTED",line_clearance_required:true}));
        await logCleaningHistory({
          cleaning_id:current.id,
          serial_code:current.serial_code||current.id,
          event_type:"LINE_CLEARANCE",
          actor_esign:null,
          reason:"REQUIRED",
          snapshot:{
            plant_uid:current.plant_uid||null,
            subplant_uid:current.subplant_uid||null,
            department_uid:current.department_uid||null,
            area_uid:current.area_uid||null,
            equipment_uid:current.equipment_uid||null,
            run_uid:current.run_uid||null,
            run_code:current.run_code||null,
            type_of_cleaning:current.type_of_cleaning||"",
            status_before:beforeStatus||null,
            status_after:"SUBMITTED",
            line_clearance_required:true
          }
        });
        toast("Submitted (Pending Line Clearance).");
      }else{
        const {error}=await supabase.from(TBL).update({line_clearance_required:false},{returning:"minimal"}).eq("id",current.id);
        if(error)throw error;
        setCurrent((c)=>({...c,line_clearance_required:false}));
        await logCleaningHistory({
          cleaning_id:current.id,
          serial_code:current.serial_code||current.id,
          event_type:"LINE_CLEARANCE",
          actor_esign:null,
          reason:"NOT_REQUIRED",
          snapshot:{
            plant_uid:current.plant_uid||null,
            subplant_uid:current.subplant_uid||null,
            department_uid:current.department_uid||null,
            area_uid:current.area_uid||null,
            equipment_uid:current.equipment_uid||null,
            run_uid:current.run_uid||null,
            run_code:current.run_code||null,
            type_of_cleaning:current.type_of_cleaning||"",
            status_before:beforeStatus||null,
            status_after:current.status||null,
            line_clearance_required:false
          }
        });
        toast.success("Completed (No Line Clearance required).");
        setTab("report");
      }
      await reloadTable();
    }catch(e){
      if(e?.name!=="AbortError")toast.error(e.message||"Failed to update Line Clearance decision");
    }
  };

  const startRecleaning=async()=>{
    if(!current)return;
    const payload={
      type_of_cleaning:current.type_of_cleaning,
      plant_uid:current.plant_uid||null,
      subplant_uid:current.subplant_uid||null,
      department_uid:current.department_uid||null,
      area_uid:current.area_uid,
      equipment_uid:current.equipment_uid,
      status:"UNDER_PROCESS",
      started_at:new Date().toISOString(),
      started_by:email,
      stopped_at:null,
      cleaned_by:null,
      checked_at:null,
      checked_by:null,
      line_clearance_required:null,
      remarks:"Re-Cleaning",
      checklist:buildChecklist(),
      serial_code:current.serial_code,
      run_uid:current.run_uid,
      run_code:current.run_code
    };
    const {data:newRow,error}=await supabase.from(TBL).insert([payload]).select().single();
    if(error){toast.error(error.message); return;}
    await logCleaningHistory({
      cleaning_id:newRow.id,
      serial_code:newRow.serial_code||newRow.id,
      event_type:"START",
      actor_esign:null,
      reason:"RE_CLEANING",
      snapshot:{
        ...payload,
        status_before:null,
        status_after:"UNDER_PROCESS"
      }
    });
    toast.success("Re-Cleaning started for same DAEC.");
    await loadSiblingsBySerial(current.serial_code);
    await reloadTable();
  };

  const deleteRun=async(row)=>{
    if(!row?.id)return;
    if(!canAdmin){toast.error("Only Admin can delete runs."); return;}
    if(!window.confirm(`Delete cleaning run ${row.serial_code||row.id}?`))return;
    const p=(async()=>{
      await logCleaningHistory({
        cleaning_id:row.id,
        serial_code:row.serial_code||row.id,
        event_type:"DELETE",
        actor_esign:null,
        reason:"ROW_DELETED",
        snapshot:{
          ...row,
          status_before:row.status,
          status_after:"DELETED"
        }
      });
      const {error}=await supabase.from(TBL).delete().eq("id",row.id);
      if(error)throw error;
    })();
    await toast.promise(p,{loading:"Deleting…",success:"Deleted",error:(e)=>e.message||"Delete failed"});
    if(current?.id===row.id)setCurrent(null);
    await reloadTable();
  };

  /* ---------- PDF Export ---------- */
  const exportToPdf=async()=>{
    if(exporting)return;
    if(!printRef.current){toast.error("Nothing to export"); return;}
    setExporting(true);
    try{
      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);

      const toDataURL=(src)=>new Promise((resolve,reject)=>{
        const img=new Image();
        img.crossOrigin="anonymous";
        img.onload=()=>{
          try{
            const c=document.createElement("canvas");
            c.width=img.naturalWidth||img.width;
            c.height=img.naturalHeight||img.height;
            c.getContext("2d").drawImage(img,0,0);
            resolve(c.toDataURL("image/png"));
          }catch{resolve(null);}
        };
        img.onerror=reject;
        img.src=src;
      });

      const logoData=await toDataURL(logo).catch(()=>null);
      const doc=new jsPDF("p","mm","a4");
      const pageW=doc.internal.pageSize.getWidth();
      const margin=10;

      if(logoData)doc.addImage(logoData,"PNG",margin,10,10,10);
      doc.setFont("helvetica","bold");
      doc.setFontSize(16);
      doc.text("DigitizerX",margin+(logoData?14:0)+6,18);
      doc.setFontSize(13);
      doc.text("Area & Equipment Cleaning Log (Dispensing)",pageW/2,22,{align:"center"});

      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      const metaX=pageW-margin;
      doc.text("Document No: DAEC-LOG-001",metaX,12,{align:"right"});
      doc.text("Version: 1.0",metaX,17,{align:"right"});
      doc.text(`Effective Date: ${todayYMD()}`,metaX,22,{align:"right"});

      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      let y=30;
      const line=(label,val,x)=>{doc.setFont("helvetica","bold"); doc.text(`${label}`,x,y); doc.setFont("helvetica","normal"); doc.text(` ${val??"-"}`,x+doc.getTextWidth(label),y);};

      const eqList=siblings?.length>1?siblings.map((s)=>equipmentName(s.equipment_uid)).join(", "):equipmentName(current?.equipment_uid);

      line("DAEC Serial:",current?.serial_code||current?.id||"-",10);
      line("Type:",current?.type_of_cleaning||"-",pageW/2); y+=6;
      line("Area:",areaName(current?.area_uid),10);
      line("Equipment:",eqList||"-",pageW/2); y+=6;
      line("Started:",`${fmtDT(current?.started_at)} (${current?.started_by||"-"})`,10); y+=6;
      line("Cleaned:",`${fmtDT(current?.stopped_at)} (${current?.cleaned_by||"-"})`,10); y+=6;
      line("Checked:",`${fmtDT(current?.checked_at)} (${current?.checked_by||"-"})`,10); y+=4;

      const initials=(current?.checked_esign||current?.checked_by||"").split("@")[0]?.slice(0,3)?.toUpperCase()||"";
      const body=(Array.isArray(current?.checklist)?current.checklist:checklistRows||[]).map((c,i)=>[String(i+1),c.item||"",c.ok?"OK":"Not OK",c.remarks||"",initials]);

      autoTable(doc,{
        startY:y,
        head:[["Sr. No.","Checkpoint","OK/Not OK","Remarks","Initials"]],
        body,
        styles:{font:"helvetica",fontSize:9,halign:"center",valign:"middle",cellPadding:2},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:"center"},
        columnStyles:{1:{halign:"left"}},
        theme:"grid",
        margin:{left:10,right:10}
      });

      doc.save(`${current?.serial_code||"DAEC"}.pdf`);
    }catch(e){
      toast.error(e?.message||"Export failed");
    }finally{setExporting(false);}
  };

  /* --------------- UI blocks --------------- */
  const ManagePanel=()=>{
    const readOnlyChecklist=current?.status!=="UNDER_PROCESS";

    return(
      <>
        <div className="mb-4 rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
          This screen is create-focused for standard and Pro dispensing users. You can create and progress cleaning runs, record checklist completion, apply e-signatures, and generate reports. Admin users additionally retain delete control in Preview.
        </div>

        <div className="border rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <ClipboardList className="w-4 h-4"/>
            <div className="font-semibold">Area & Equipment Selection</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-sm text-gray-700">Scan Area QR / Enter Code</span>
              <div className="flex gap-2">
                <input className="border rounded px-3 py-2 w-full" placeholder="Area UID or Name" value={scanArea} onChange={(e)=>applyAreaScan(e.target.value)}/>
                <button className="border rounded px-3 py-2 inline-flex items-center gap-1" onClick={()=>{const v=window.prompt("Enter scanned Area code",""); if(v)applyAreaScan(v);}}>
                  <QrCode className="w-4 h-4"/>Scan
                </button>
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-gray-700">Scan Equipment QR / Enter Code</span>
              <div className="flex gap-2">
                <input className="border rounded px-3 py-2 w-full" placeholder="Equipment UID or Name" value={scanEquip} onChange={(e)=>applyEquipScan(e.target.value)}/>
                <button className="border rounded px-3 py-2 inline-flex items-center gap-1" onClick={()=>{const v=window.prompt("Enter scanned Equipment code",""); if(v)applyEquipScan(v);}}>
                  <QrCode className="w-4 h-4"/>Scan
                </button>
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-gray-700">Type of Cleaning</span>
              <select className="border rounded px-3 py-2" value={typeOfCleaning} onChange={(e)=>setTypeOfCleaning(e.target.value)}>
                <option value="">— Select —</option>
                {TYPE_OPTIONS.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </label>
          </div>

          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Plant</label>
              <select value={plantUid||""} onChange={(e)=>setPlantUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5">
                <option value="">— Select Plant —</option>
                {plantOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subplant</label>
              <select value={subplantUid||""} onChange={(e)=>setSubplantUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!plantUid}>
                <option value="">— Select Subplant —</option>
                {subplantOptions.filter((o)=>!plantUid||o.plant_uid===plantUid).map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <select value={departmentUid||""} onChange={(e)=>setDepartmentUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!subplantUid&&!plantUid}>
                <option value="">— Select Department —</option>
                {departmentOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Area</label>
              <select value={areaUid||""} onChange={(e)=>setAreaUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!departmentUid&&!subplantUid&&!plantUid}>
                <option value="">— Select Area —</option>
                {areaOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Equipment (Active) — multi</label>
              <select multiple value={equipmentUids} onChange={(e)=>setEquipmentUids([...e.target.selectedOptions].map((o)=>o.value))} className="w-full border rounded px-2 py-1.5 min-h-[110px]" disabled={!areaUid&&!departmentUid&&!subplantUid&&!plantUid}>
                {equipmentOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
              </select>
              {!!equipmentUids.length&&(<div className="text-xs text-gray-500 mt-1">Selected: {equipmentUids.length}</div>)}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button onClick={startRun} className="inline-flex items-center gap-2 px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">
              <Play className="w-4 h-4"/>Start
            </button>
          </div>
        </div>

        {current&&(
          <div className="border rounded-lg p-3 mt-4">
            <div className="flex items-center gap-2 mb-2">
              <BadgeCheck className="w-4 h-4"/>
              <div className="font-semibold">
                Run: <span className="font-mono">{current.serial_code||current.id}</span>
              </div>
              <span className={cls("text-xs px-2 py-0.5 rounded ml-2",STATUS_COLORS[current.status]||"bg-gray-100")}>{current.status}</span>
            </div>

            <div className="text-sm mb-2">
              <b>Area:</b> {areaName(current.area_uid)}&nbsp;•&nbsp;<b>Type:</b> {current.type_of_cleaning}
              {siblings?.length>1?(
                <div className="mt-1"><b>Equipment (all in this DAEC):</b> {siblings.map((s)=>equipmentName(s.equipment_uid)).join(", ")}</div>
              ):(
                <div className="mt-1"><b>Equipment:</b> {equipmentName(current.equipment_uid)}</div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <div>
                <div><b>Start:</b> {fmtDT(current.started_at)} ({current.started_by||"-"})</div>
                <div><b>Cleaned (stopped):</b> {fmtDT(current.stopped_at)} ({current.cleaned_by||"-"})</div>
              </div>
              <div>
                <div><b>Checked:</b> {fmtDT(current.checked_at)} ({current.checked_by||"-"})</div>
                <div><b>Updated:</b> {fmtDT(current.updated_at)}</div>
              </div>
            </div>

            {current.status==="UNDER_PROCESS"&&(
              <div className="mt-4">
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4"/>
                  <div className="font-semibold">Checklist</div>
                </div>

                <div className="mt-2 overflow-auto">
                  <table className="min-w-[700px] w-full border rounded">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="border p-2 text-left">Check Item</th>
                        <th className="border p-2 text-center">OK</th>
                        <th className="border p-2 text-left">Remarks</th>
                        <th className="border p-2 w-20"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {checklistRows.map((r,i)=>(
                        <ChecklistRow
                          key={`row-${i}`}
                          r={r}
                          i={i}
                          onCommit={onCommitRow}
                          onRemove={removeRow}
                          readOnly={readOnlyChecklist}
                        />
                      ))}
                      {checklistRows.length===0&&(<tr><td colSpan={4} className="text-center p-3 text-gray-500">No checklist rows. Click "Prepare Checklist".</td></tr>)}
                    </tbody>
                  </table>
                </div>

                <div className="mt-2 flex items-center gap-2 flex-wrap">
                  <button className="border rounded px-3 py-1.5 text-sm inline-flex items-center" onClick={()=>{if(checklistRows.length===0)setChecklistRows(buildChecklist());}}>
                    <PlusCircle className="w-4 h-4 mr-1"/>Prepare Checklist
                  </button>
                  <button className="border rounded px-3 py-1.5 text-sm inline-flex items-center" onClick={addChecklistRow}>
                    <PlusCircle className="w-4 h-4 mr-1"/>Add Row
                  </button>
                  <button
                    onClick={()=>{
                      if(!current){toast.error("Start a cleaning run first."); return;}
                      setCleanEsign({open:true,signedBy:"",remark:"",tsText:new Date().toLocaleString()});
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-amber-600 text-white hover:bg-amber-700"
                  >
                    <StopCircle className="w-4 h-4"/>Cleaned
                  </button>
                </div>
              </div>
            )}

            {current.status==="CLEANED"&&(
              <div className="mt-4">
                <div className="flex items-center gap-2">
                  <CheckCheck className="w-4 h-4"/>
                  <div className="font-semibold">Checked By</div>
                </div>
                <div className="mt-2">
                  <button
                    onClick={()=>{
                      if(!current){toast.error("Select a run first."); return;}
                      setCheckEsign({open:true,signedBy:"",remark:"",tsText:new Date().toLocaleString()});
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    <ShieldCheck className="w-4 h-4"/>Checked By (record)
                  </button>
                </div>
              </div>
            )}

            {current.status==="CHECKED"&&(
              <div className="mt-4 border-t pt-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4"/>
                  <div className="font-semibold">Line Clearance</div>
                </div>
                <div className="mt-2 flex items-center gap-4 flex-wrap">
                  <label className="inline-flex items-center gap-2">
                    <input type="radio" name="lc" checked={lineClearanceReq===false} onChange={()=>chooseLC(false)}/>Not Required (Complete)
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="radio" name="lc" checked={lineClearanceReq===true} onChange={()=>chooseLC(true)}/>Required → Submit (Pending LC)
                  </label>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <button className="border rounded px-3 py-1.5" onClick={startRecleaning}>Start Re-Cleaning (same DAEC)</button>
              <button className="border rounded px-3 py-1.5 inline-flex items-center gap-2" onClick={async()=>{await loadSiblingsBySerial(current.serial_code); setTab("report");}}>
                <Printer className="w-4 h-4"/>Report / Print
              </button>
              <button className="border rounded px-3 py-1.5 inline-flex items-center gap-2" onClick={exportToPdf} disabled={exporting}>
                <FileText className="w-4 h-4"/>{exporting?"Exporting…":"Export PDF"}
              </button>
            </div>
          </div>
        )}
      </>
    );
  };

  const derivedStatus=(r)=>{
    if(r.status==="SUBMITTED"&&r.line_clearance_required)return"Pending Line Clearance";
    if(r.status==="CHECKED"&&r.line_clearance_required===false)return"Completed";
    return r.status;
  };

  const PreviewPanel=()=>(<>
    <div className="mb-4 rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
      Preview is available for review and reopening runs. Delete remains admin-only.
    </div>

    <div className="flex items-center gap-2">
      <Search className="w-4 h-4"/>
      <input className="border rounded px-3 py-2 w-full" placeholder="Search by Serial Code / Type" value={q} onChange={(e)=>setQ(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&reloadTable()}/>
      <button className="border rounded px-3 py-2 text-sm" onClick={reloadTable} disabled={searching}>{searching?"Searching…":"Search"}</button>
    </div>

    <div className="overflow-auto mt-3">
      <table className="min-w-[1000px] w-full border rounded">
        <thead className="bg-gray-50">
          <tr>
            <th className="border p-2">Serial</th>
            <th className="border p-2">Area</th>
            <th className="border p-2">Equipment</th>
            <th className="border p-2">Type</th>
            <th className="border p-2">Status</th>
            <th className="border p-2">Start</th>
            <th className="border p-2">Cleaned</th>
            <th className="border p-2">Checked</th>
            <th className="border p-2 w-44">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tableRows.map((r)=>(
            <tr key={r.id}>
              <td className="border p-2 font-mono">{r.serial_code||r.id}</td>
              <td className="border p-2">{areaName(r.area_uid)}</td>
              <td className="border p-2">{lookupRows.find((x)=>x.equipment_uid===r.equipment_uid)?.equipment_name||r.equipment_uid}</td>
              <td className="border p-2">{r.type_of_cleaning}</td>
              <td className="border p-2">
                <span className={cls("text-xs px-2 py-0.5 rounded",STATUS_COLORS[r.status]||"bg-gray-100")}>{derivedStatus(r)}</span>
                {r.line_clearance_required&&r.status==="SUBMITTED"&&(<span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-purple-100 text-purple-800">Pending LC</span>)}
              </td>
              <td className="border p-2">{fmtDT(r.started_at)}</td>
              <td className="border p-2">{fmtDT(r.stopped_at)}</td>
              <td className="border p-2">{fmtDT(r.checked_at)}</td>
              <td className="border p-2">
                <div className="flex items-center gap-2">
                  <button
                    className="text-blue-600 inline-flex items-center gap-1"
                    onClick={async()=>{
                      const {data,error}=await supabase.from(TBL).select("*").eq("id",r.id).single();
                      if(error){toast.error(error.message); return;}
                      setCurrent(data);
                      setTab("manage");
                      setChecklistRows(Array.isArray(data.checklist)?data.checklist:buildChecklist());
                      await loadSiblingsBySerial(data.serial_code);
                      window.scrollTo({top:0,behavior:"smooth"});
                    }}
                  >
                    <Eye className="w-4 h-4"/>Open
                  </button>
                  {canAdmin&&(
                    <button className="text-red-600 inline-flex items-center gap-1" onClick={()=>deleteRun(r)}>
                      <Trash2 className="w-4 h-4"/>Delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {tableRows.length===0&&(
            <tr><td colSpan={9} className="text-center p-4 text-gray-500">
              {searching?(<span className="inline-flex items-center gap-2"><Loader2 className="animate-spin w-4 h-4"/>Loading…</span>):"No runs found"}
            </td></tr>
          )}
        </tbody>
      </table>
    </div>
  </>);

  const HistoryPanel=()=>(<>
    <div className="flex items-center gap-2">
      <Search className="w-4 h-4"/>
      <input
        className="border rounded px-3 py-2 w-full"
        placeholder="Search by Serial / Event / Module / User"
        value={historyQ}
        onChange={(e)=>setHistoryQ(e.target.value)}
        onKeyDown={(e)=>e.key==="Enter"&&loadHistory()}
      />
      <button className="border rounded px-3 py-2 text-sm" onClick={loadHistory} disabled={loadingHistory}>
        {loadingHistory?"Refreshing…":"Refresh"}
      </button>
    </div>

    <div className="overflow-auto mt-3">
      <table className="min-w-[1150px] w-full border rounded">
        <thead className="bg-gray-50">
          <tr>
            <th className="border p-2 text-xs">Date/Time</th>
            <th className="border p-2 text-xs">Module</th>
            <th className="border p-2 text-xs">Serial</th>
            <th className="border p-2 text-xs">Event</th>
            <th className="border p-2 text-xs">Area</th>
            <th className="border p-2 text-xs">Equipment</th>
            <th className="border p-2 text-xs">Type</th>
            <th className="border p-2 text-xs">Status After</th>
            <th className="border p-2 text-xs">LC Status</th>
            <th className="border p-2 text-xs">Actor / e-sign</th>
            <th className="border p-2 text-xs">Reason</th>
          </tr>
        </thead>
        <tbody>
          {historyRows.map((r)=>(
            <tr key={r.id}>
              <td className="border p-2 text-[11px] font-mono">{fmtDT(r.created_at)}</td>
              <td className="border p-2 text-[11px]">{r.module_scope||"DAEC"}</td>
              <td className="border p-2 font-mono text-[11px]">{r.serial_code||"-"}</td>
              <td className="border p-2 text-[11px]">{r.event_type}</td>
              <td className="border p-2 text-[11px]">{areaName(r.area_uid)}</td>
              <td className="border p-2 text-[11px]">{equipmentName(r.equipment_uid)}</td>
              <td className="border p-2 text-[11px]">{r.type_of_cleaning||"-"}</td>
              <td className="border p-2 text-[11px]">
                <span className={cls("px-2 py-0.5 rounded text-[11px]",STATUS_COLORS[r.status_after]||"bg-gray-100")}>
                  {r.status_after||"-"}
                </span>
              </td>
              <td className="border p-2 text-[11px]">
                {r.lc_status?(
                  <span className={cls("px-2 py-0.5 rounded text-[11px]",LC_STATUS_COLORS[r.lc_status]||"bg-slate-100 text-slate-800")}>
                    {r.lc_status}
                  </span>
                ):"—"}
                {r.lc_verified_by&&(
                  <div className="text-[10px] text-slate-500 mt-1">
                    QA: {r.lc_verified_by}
                  </div>
                )}
              </td>
              <td className="border p-2 text-[11px]">
                <div>{r.actor_email||"—"}</div>
                <div className="text-[10px] text-gray-500">{r.actor_esign||""}</div>
              </td>
              <td className="border p-2 text-[11px]">{r.reason||""}</td>
            </tr>
          ))}
          {historyRows.length===0&&(
            <tr><td colSpan={11} className="text-center p-4 text-gray-500">
              {loadingHistory?(<span className="inline-flex items-center gap-2"><Loader2 className="animate-spin w-4 h-4"/>Loading…</span>):"No history entries yet"}
            </td></tr>
          )}
        </tbody>
      </table>
    </div>
  </>);

  const ReportPanel=()=>{
    const initials=(current?.checked_esign||current?.checked_by||"").split("@")[0]?.slice(0,3)?.toUpperCase()||"";
    const checklistSrc=Array.isArray(current?.checklist)?current.checklist:checklistRows;

    return(
      <div ref={printRef} className="print-root">
        <style>{`
  :root { --page-w: 210mm; --page-h: 297mm; --side: 12mm; --top: 14mm; --bot: 16mm; }
  @page { size: A4 portrait; margin: 0; }
  @media print {
    html, body { margin:0 !important; padding:0 !important; }
    body * { visibility: hidden !important; }
    .print-root, .print-root * { visibility: visible !important; }
    .print-sheet {
      width: calc(var(--page-w) - (2 * var(--side)));
      min-height: calc(var(--page-h) - (var(--top) + var(--bot)));
      margin: var(--top) auto var(--bot) auto !important;
      padding: 8mm 10mm;
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-hide { display: none !important; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr, .section { break-inside: avoid; page-break-inside: avoid; }
    .page-footer { position: fixed; bottom: 6mm; left: 0; right: 0; text-align: center; font-size: 10px; color: #0f172a; }
    .page-number:after { content: counter(page) " of " counter(pages); }
  }
  .print-sheet{
    width: 880px;
    max-width: 100%;
    margin: 0 auto;
    background: #ffffff;
    color: #000000;
    border-radius: 8px;
    border: 1px solid #cbd5e1;
    padding: 18px 20px;
  }
  .meta-block { font-size: 10px; line-height: 1.15; text-align: right; color:#0f172a; }
  .title{ font-weight:700; font-size: 14.5px; text-align:center; color:#0f172a; }
  .brand { font-weight:700; font-size: 16px; color:#0f172a; }
  .kv { border: 0.6pt solid #111; padding: 8px; margin-top: 10px; }
  .kv-row { display: grid; grid-template-columns: 120px 1fr; gap: 6px; margin-bottom: 4px; font-size: 11px; }
  .kv-row b { display:block; color:#0f172a; }
  .table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .table th,.table td { border: 0.6pt solid #111; padding: 6px 6px; font-size: 11px; vertical-align: top; color:#0f172a; }
  .table thead th { background: #f3f4f6; font-weight: 600; }
  .col-no{ width: 42px; text-align: center; }
  .col-ck{ width: 92px; text-align: center; }
  .col-ini{ width: 68px; text-align: center; }
  .sig-grid { display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top:14px; }
  .sig-card { border: 0.6pt solid #111; }
  .sig-head { background:#f3f4f6; padding:6px 8px; font-size:11px; font-weight:600; color:#0f172a; border-bottom:0.6pt solid #111; }
  .sig-body { padding:8px; height:70px; display:flex; flex-direction:column; justify-content:space-between; font-size:11px; }
  .sig-line { border-top:0.6pt solid #111; margin-top:16px; }
  .muted { color:#334155; }
        `}</style>

        <div className="print-hide mb-3 flex items-center justify-end gap-2">
          <button onClick={()=>window.print()} className="inline-flex items-center gap-2 border rounded px-3 py-1.5">
            <Printer className="w-4 h-4"/>Print
          </button>
          <button onClick={exportToPdf} className="inline-flex items-center gap-2 border rounded px-3 py-1.5" disabled={exporting}>
            <FileText className="w-4 h-4"/>{exporting?"Exporting…":"Export PDF"}
          </button>
        </div>

        <div className="print-sheet">
          <div className="grid grid-cols-3 items-start">
            <div className="flex items-center gap-2">
              <img src={logo} alt="logo" className="h-8 w-auto"/>
              <div className="brand">DigitizerX</div>
            </div>
            <div className="title mt-1">
              Area &amp; Equipment Cleaning Log (Dispensing)
            </div>
            <div className="meta-block">
              <div>Document No: DAEC-LOG-001</div>
              <div>Version: 1.0</div>
              <div>Effective Date: {todayYMD()}</div>
            </div>
          </div>

          <div className="kv">
            <div className="kv-row"><b>DAEC Serial:</b><span className="font-mono">{current?.serial_code||current?.id||"-"}</span></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="kv-row"><b>Area:</b><span>{areaName(current?.area_uid)}</span></div>
              <div className="kv-row"><b>Type:</b><span>{current?.type_of_cleaning||"-"}</span></div>
            </div>
            <div className="kv-row"><b>Equipment:</b><span>{siblings?.length>1?siblings.map((s)=>equipmentName(s.equipment_uid)).join(", "):equipmentName(current?.equipment_uid)}</span></div>
            <div className="kv-row"><b>Started:</b><span>{fmtDT(current?.started_at)} ({current?.started_by||"-"})</span></div>
            <div className="kv-row"><b>Cleaned:</b><span>{fmtDT(current?.stopped_at)} ({current?.cleaned_by||"-"})</span></div>
            <div className="kv-row"><b>Checked:</b><span>{fmtDT(current?.checked_at)} ({current?.checked_by||"-"})</span></div>
            <div className="kv-row"><b>Status:</b><span>{current?(current.status==="SUBMITTED"&&current.line_clearance_required?"Pending Line Clearance":(current.status==="CHECKED"&&current.line_clearance_required===false?"Completed":current.status)):"-"}</span></div>
          </div>

          <div className="section mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th className="col-no">Sr. No.</th>
                  <th>Checkpoint</th>
                  <th className="col-ck">OK/Not OK</th>
                  <th>Remarks</th>
                  <th className="col-ini">Initials</th>
                </tr>
              </thead>
              <tbody>
                {(checklistSrc?.length?checklistSrc:[]).map((c,i)=>(
                  <tr key={i}>
                    <td className="col-no">{i+1}</td>
                    <td>{c.item||""}</td>
                    <td className="col-ck">{c.ok?"OK":"Not OK"}</td>
                    <td>{c.remarks||""}</td>
                    <td className="col-ini">{initials}</td>
                  </tr>
                ))}
                {!checklistSrc?.length&&(<tr><td colSpan={5} className="text-center muted py-3">No checklist captured.</td></tr>)}
              </tbody>
            </table>
          </div>

          <div className="sig-grid">
            <div className="sig-card">
              <div className="sig-head">Cleaned By</div>
              <div className="sig-body">
                <div><b>Name:</b> <span className="muted">{current?.cleaned_by||"—"}</span></div>
                <div><b>Date:</b> <span className="muted">{fmtDT(current?.stopped_at)}</span></div>
                <div className="sig-line"></div>
              </div>
            </div>

            <div className="sig-card">
              <div className="sig-head">Checked By</div>
              <div className="sig-body">
                <div><b>Name:</b> <span className="muted">{current?.checked_by||"—"}</span></div>
                <div><b>Date:</b> <span className="muted">{fmtDT(current?.checked_at)}</span></div>
                <div className="sig-line"></div>
              </div>
            </div>

            <div className="sig-card">
              <div className="sig-head">Line Clearance</div>
              <div className="sig-body">
                <div><b>Status:</b> <span className="muted">{current?.line_clearance_required===true?"Required / Pending or Completed":"Not Required"}</span></div>
                <div><b>Serial:</b> <span className="muted">{current?.serial_code||"—"}</span></div>
                <div className="sig-line"></div>
              </div>
            </div>
          </div>

          <div className="page-footer print-only">
            <span className="page-number">Page </span>
          </div>
        </div>
      </div>
    );
  };

  /* GMP e-sign modals */
  const handleCleanEsignCancel=()=>{
    setCleanEsign((prev)=>({...prev,open:false,signedBy:"",remark:""}));
  };
  const handleCleanEsignConfirm=async()=>{
    const signed=cleanEsign.signedBy.trim();
    const remark=cleanEsign.remark.trim();
    if(!signed){
      toast.error("Enter your initials or full name to e-sign cleaning.");
      return;
    }
    if(!current?.id){
      toast.error("No active cleaning run selected.");
      return;
    }
    setCleanSubmitting(true);
    try{
      await saveCleaned({signedBy:signed,remark});
      setCleanEsign((prev)=>({...prev,open:false,signedBy:"",remark:""}));
    }finally{
      setCleanSubmitting(false);
    }
  };

  const handleCheckEsignCancel=()=>{
    setCheckEsign((prev)=>({...prev,open:false,signedBy:"",remark:""}));
  };
  const handleCheckEsignConfirm=async()=>{
    const signed=checkEsign.signedBy.trim();
    const remark=checkEsign.remark.trim();
    if(!signed){
      toast.error("Enter your initials or full name to e-sign verification.");
      return;
    }
    if(!current?.id){
      toast.error("No active cleaning run selected.");
      return;
    }
    setCheckSubmitting(true);
    try{
      await setCheckedBy({signedBy:signed,remark});
      setCheckEsign((prev)=>({...prev,open:false,signedBy:"",remark:""}));
    }finally{
      setCheckSubmitting(false);
    }
  };

  return(
    <div className="p-4" ref={logbookRef}>
      <Header
        onRefresh={async()=>{await loadLookup(); await reloadTable(); if(current){await loadSiblingsBySerial(current.serial_code);}}}
        onOpenInstructions={()=>setHelpOpen(true)}
      />

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)} canAdmin={canAdmin}/>

      <div className="flex items-center gap-2 mb-3 print:hidden flex-wrap">
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="manage"?"bg-black text-white":"bg-white")} onClick={()=>setTab("manage")}>
          <ChevronsRight className="w-4 h-4"/>Manage
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="preview"?"bg-black text-white":"bg-white")} onClick={()=>setTab("preview")}>
          <ListChecks className="w-4 h-4"/>Preview All
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="report"?"bg-black text-white":"bg-white")} onClick={async()=>{if(current){await loadSiblingsBySerial(current.serial_code);} setTab("report");}}>
          <Printer className="w-4 h-4"/>Report / Print
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="history"?"bg-black text-white":"bg-white")} onClick={()=>setTab("history")}>
          <ClipboardList className="w-4 h-4"/>History
        </button>
      </div>

      {loadingLookup?(
        <div className="space-y-3">{[...Array(3)].map((_,i)=>(<div key={i} className="animate-pulse h-24 bg-gray-100 rounded"/>))}</div>
      ):tab==="manage"?(
        <ManagePanel/>
      ):tab==="preview"?(
        <PreviewPanel/>
      ):tab==="report"?(
        <ReportPanel/>
      ):(
        <HistoryPanel/>
      )}

      {cleanEsign.open&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600"/>
                <span>GMP e-sign • Area Equipment Cleaning (Done By)</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Confirm cleaning completion for the selected Area & Equipment with your initials.
              </div>
            </div>

            <div className="space-y-2 text-xs mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Type of Cleaning</span>
                <span className="font-mono text-right">{current?.type_of_cleaning||typeOfCleaning||"—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Area</span>
                <span className="font-mono text-right">{areaName(current?.area_uid||areaUid)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Equipment</span>
                <span className="font-mono text-right">{equipmentName(current?.equipment_uid)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Timestamp</span>
                <span className="font-mono text-right">{cleanEsign.tsText}</span>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Done By – initials / full name <span className="text-red-500">*</span>
                </label>
                <input
                  className="w-full border rounded-md px-2 py-1.5 text-xs"
                  placeholder="Type your initials or full name"
                  value={cleanEsign.signedBy}
                  onChange={(e)=>setCleanEsign((prev)=>({...prev,signedBy:e.target.value}))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Remark (optional)
                </label>
                <textarea
                  className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
                  placeholder="Short remark / observation (optional)"
                  value={cleanEsign.remark}
                  onChange={(e)=>setCleanEsign((prev)=>({...prev,remark:e.target.value}))}
                />
              </div>
              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 border rounded-md px-2 py-1.5">
                <Info className="w-3 h-3 mt-0.5"/>
                <span>
                  By confirming, you attest that cleaning and checklist execution have been completed as per SOP.
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50" onClick={handleCleanEsignCancel} disabled={cleanSubmitting}>
                Cancel
              </button>
              <button type="button" className="px-3 py-1.5 rounded-md text-xs bg-emerald-600 text-white inline-flex items-center gap-1 disabled:opacity-50" onClick={handleCleanEsignConfirm} disabled={cleanSubmitting||!cleanEsign.signedBy.trim()}>
                {cleanSubmitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
                <span>Confirm &amp; e-sign</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {checkEsign.open&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-indigo-600"/>
                <span>GMP e-sign • Area Equipment Cleaning (Verified By)</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Confirm verification of cleaning status and checklist with your initials.
              </div>
            </div>

            <div className="space-y-2 text-xs mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Type of Cleaning</span>
                <span className="font-mono text-right">{current?.type_of_cleaning||"—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Area / Equipment</span>
                <span className="font-mono text-right">
                  {areaName(current?.area_uid)} • {equipmentName(current?.equipment_uid)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Timestamp</span>
                <span className="font-mono text-right">{checkEsign.tsText}</span>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Verified By – initials / full name <span className="text-red-500">*</span>
                </label>
                <input
                  className="w-full border rounded-md px-2 py-1.5 text-xs"
                  placeholder="Type your initials or full name"
                  value={checkEsign.signedBy}
                  onChange={(e)=>setCheckEsign((prev)=>({...prev,signedBy:e.target.value}))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Verification remark (optional)
                </label>
                <textarea
                  className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
                  placeholder="Any verification notes / comments (optional)"
                  value={checkEsign.remark}
                  onChange={(e)=>setCheckEsign((prev)=>({...prev,remark:e.target.value}))}
                />
              </div>
              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 border rounded-md px-2 py-1.5">
                <Info className="w-3 h-3 mt-0.5"/>
                <span>
                  By confirming, you attest that the area & equipment are verified clean and fit for use as per SOP.
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50" onClick={handleCheckEsignCancel} disabled={checkSubmitting}>
                Cancel
              </button>
              <button type="button" className="px-3 py-1.5 rounded-md text-xs bg-indigo-600 text-white inline-flex items-center gap-1 disabled:opacity-50" onClick={handleCheckEsignConfirm} disabled={checkSubmitting||!checkEsign.signedBy.trim()}>
                {checkSubmitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
                <span>Confirm &amp; e-sign</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AreaEquipmentCleaning;
