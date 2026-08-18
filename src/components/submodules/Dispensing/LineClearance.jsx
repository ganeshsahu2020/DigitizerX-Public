import React,{useEffect,useMemo,useRef,useState,useCallback}from "react";
import toast from "react-hot-toast";
import {
  RefreshCw,Search,ChevronsRight,Printer,FileText,
  BadgeCheck,ShieldCheck,Lock,Unlock,ClipboardList,
  CheckCheck,Eye,Trash2,Send,RotateCw,Info,X
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {useAuth}from "../../../contexts/AuthContext";
import logo from "../../../assets/logo.png";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ---------- helpers ---------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const todayYMD=()=>{const d=new Date(); const p=(n)=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
const fmtDT=(v)=>{if(!v) return "-"; try{const d=new Date(v); const p=(n)=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;}catch{return String(v);}};
const uniq=(arr)=>[...new Set(arr.filter(Boolean))];
const qty3=(v)=>Number.isFinite(Number(v))?Number(v).toFixed(3):"-";
const isAdminLike=(role)=>
  Array.isArray(role)
    ?role.some((r)=>["Super Admin","Admin"].includes(String(r||"").trim()))
    :["Super Admin","Admin"].includes(String(role||"").trim());

/* ---------- UOM helpers ---------- */
const FALLBACK_UOM={UOM001:"EA",UOM002:"L",UOM003:"KG",UOM004:"G",UOM005:"MG",UOM006:"ML",UOM007:"PC"};
const normalizeUom=(raw,uomMap)=>{
  const s=String(raw||"").trim(); if(!s) return "";
  const upper=s.toUpperCase();
  if(uomMap?.has(upper)) return uomMap.get(upper);
  if(/^[a-z]{1,4}$/i.test(s)) return upper;
  if(FALLBACK_UOM[upper]) return FALLBACK_UOM[upper];
  return upper;
};
async function loadUomMapFromCandidates(){
  const candidates=["vw_uom_master","uom_master","vw_uom","uom","uoms"];
  for(const table of candidates){
    try{
      const {data,error}=await supabase.from(table).select("*").limit(1000);
      if(error||!Array.isArray(data)||!data.length) continue;
      const sample=data[0]||{};
      const codeKey=["uom_code","code"].find((k)=>k in sample);
      const idKey=["uom_id","id"].find((k)=>k in sample);
      const dispKey=["uom_symbol","symbol","abbr","uom_name","name","description","uom_desc","base_uom","base_unit","unit","unit_symbol"].find((k)=>k in sample);
      const statusKey=["uom_status","status","state","is_active"].find((k)=>k in sample);
      const rows=statusKey?data.filter((r)=>{
        const v=String(r[statusKey]??"").toLowerCase();
        return v===""||v==="active"||v==="1"||v==="true";
      }):data;
      const map=new Map(Object.entries(FALLBACK_UOM));
      for(const r of rows){
        const disp=String(r[dispKey]??"").trim().toUpperCase();
        const code=(codeKey&&r[codeKey])?String(r[codeKey]).toUpperCase():"";
        const id=(idKey&&r[idKey]!=null)?String(r[idKey]).padStart(3,"0"):"";
        if(code) map.set(code,disp||code);
        if(id) map.set(`UOM${id}`,disp||`UOM${id}`);
      }
      if(map.size) return map;
    }catch(_){}
  }
  return new Map(Object.entries(FALLBACK_UOM));
}

/* ---------- LC checklist ---------- */
const LC_POINTS=[
  {title:"Display & Status Boards",crit:`Area status board shows "CLEANED"; DAEC log posted and valid.`},
  {title:"Previous Materials & Docs Removed",crit:"No remnants of previous products, labels, printouts, or documents."},
  {title:"RLAF/Dispensing Booth",crit:"Filters intact; grill & visor cleaned; work surface dry; no residue/powder."},
  {title:"Weighing Station",crit:"Balance leveled/verified; clean pan & draft shield; papers/boats ready."},
  {title:"Transfer/Pass-Box",crit:"Inner/outer chambers clean; no cross-IDs; windows clean."},
  {title:"Utensils & Sieve Sets",crit:"Scoops/spatulas/sieves cleaned, dry, intact; labeled 'CLEAN'."},
  {title:"SS Containers & Liners",crit:"Containers/bins/liners clean, dry, correctly labeled; no damage."},
  {title:"Sanitizer/Disinfectant",crit:"Correct agent prepared; container labeled with name/%/prep/expiry."},
  {title:"Floor & Waste",crit:"Floor clean/dry; no powder spills; waste bin emptied with fresh liner."},
  {title:"Documents Ready",crit:"APOA/PO/EBR packets and labels ready for the coming operation."},
  {title:"No Cross-Contam Risk",crit:"Nothing from previous product; benches decluttered and staged for new job."}
];
const buildLCChecklist=()=>LC_POINTS.map((p)=>({checkpoint:p.title,acceptance:p.crit,ok:true,remarks:""}));

/* ---------- instructions modal ---------- */
const InstructionsModal=({open,onClose,canAdmin})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Dispensing Line Clearance</div>
            <div className="text-sm text-white/90">Create-focused line clearance verification aligned to DAEC workflow</div>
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
              This screen verifies readiness of the dispensing area after Area & Equipment Cleaning. It links APOA, PO, EBR,
              and material references to the DAEC, records verification, supports Line Clearance approval with e-sign, and keeps
              a GMP audit trail.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Operational flow</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select the pending DAEC serial.</li>
                <li>Review DAEC details, cleaned status, and checked status.</li>
                <li>Record verification.</li>
                <li>Review and complete the line clearance checklist.</li>
                <li>Assign required APOA, PO, EBR, and material links.</li>
                <li>Submit Line Clearance with e-sign.</li>
                <li>Generate printable report if required.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Create-focused behavior</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Standard and Pro users focus on verification, linking, and submission.</li>
                <li>Preview, report, and history remain available for review.</li>
                <li>Cancel process is restricted to Admin or Super Admin only.</li>
                <li>History is read-only for audit readiness.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected outcome</div>
              <ul className="list-disc pl-5 space-y-1">
                <li><b>VERIFICATION_STARTED</b> when verification begins.</li>
                <li><b>COMPLETED</b> once line clearance is approved and e-signed.</li>
                <li><b>RE_CLEANING</b> if the area is sent back for recleaning.</li>
                <li><b>CANCELLED</b> only by admin when the process must be voided.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Access note</div>
              <div>
                {canAdmin
                  ?"Your role includes admin privileges, so cancel process remains available."
                  :"Your role is running in create-focused mode. Cancel process is intentionally hidden."}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------- Header ---------- */
const Header=({onRefresh,onOpenInstructions})=>(
  <div className="rounded-2xl overflow-hidden mb-4 print:hidden">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
          Dispensing • Line Clearance (DAEC)
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenInstructions}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
          >
            <FileText className="w-4 h-4 mr-1"/>Instructions
          </button>

          <button onClick={onRefresh} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <RefreshCw className="w-4 h-4 mr-1"/> Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="dispensing"
            stepId="line-clearance"
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
          />
        </div>
      </div>
    </div>
  </div>
);

const LineClearance=()=>{
  const auth=useAuth()||{};
  const {session,role}=auth;
  const email=session?.user?.email||"-";
  const canAdmin=isAdminLike(role);

  /* ---------- UI helpers ---------- */
  const [helpOpen,setHelpOpen]=useState(false);

  /* ---------- UOM map ---------- */
  const [uomMap,setUomMap]=useState(new Map());
  useEffect(()=>{(async()=>setUomMap(await loadUomMapFromCandidates()))();},[]);

  /* ---------- lookups ---------- */
  const [lookupRows,setLookupRows]=useState([]);
  const [loadingLookup,setLoadingLookup]=useState(false);

  const loadLookup=async()=>{
    setLoadingLookup(true);
    const {data,error}=await supabase
      .from("vw_equipment_lookup")
      .select("equipment_uid,equipment_name,area_uid,area_name,department_uid,department_name,subplant_uid,subplant_name,plant_uid,plant_name");
    setLoadingLookup(false);
    if(error){toast.error(error.message); return;}
    setLookupRows(data||[]);
  };
  useEffect(()=>{loadLookup();},[]);

  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||"-";
  const equipName=(uid)=>lookupRows.find((r)=>r.equipment_uid===uid)?.equipment_name||uid||"-";

  /* ---------- choose DAEC (serial) ---------- */
  const [aecOptions,setAecOptions]=useState([]);
  const [selectedSerial,setSelectedSerial]=useState("");
  const [baseRun,setBaseRun]=useState(null);
  const [siblings,setSiblings]=useState([]);

  const loadAecOptions=async()=>{
    try{
      const {data:aecRaw,error:aErr}=await supabase
        .from("disp_area_equipment_cleaning")
        .select("id,run_uid,run_code,serial_code,area_uid,type_of_cleaning,created_at,status,line_clearance_required,cleaned_by,checked_by,started_by,stopped_at,checked_at")
        .not("serial_code","is",null)
        .order("created_at",{ascending:false})
        .limit(800);
      if(aErr) throw aErr;

      const seen=new Set();
      const distinct=(aecRaw||[]).filter((x)=>{
        if(!x.serial_code?.startsWith("DAEC-")) return false;
        if(seen.has(x.serial_code)) return false;
        seen.add(x.serial_code);
        return true;
      });

      const {data:lcRows,error:lErr}=await supabase
        .from("disp_line_clearance")
        .select("serial_code,status");
      if(lErr) throw lErr;

      const hideSerials=new Set(
        (lcRows||[])
          .filter((r)=>["COMPLETED","CANCELLED"].includes(r.status))
          .map((r)=>r.serial_code)
      );

      const filtered=distinct.filter((o)=>{
        if(hideSerials.has(o.serial_code)) return false;
        if(o.status==="CHECKED"&&o.line_clearance_required===false) return false;
        return true;
      });

      setAecOptions(filtered);
    }catch(e){
      toast.error(e.message||"Failed to load DAEC options");
      setAecOptions([]);
    }
  };
  useEffect(()=>{loadAecOptions();},[]);

  const loadAecDetails=async(serial)=>{
    if(!serial){setBaseRun(null); setSiblings([]); return;}
    const {data,error}=await supabase
      .from("disp_area_equipment_cleaning")
      .select("*")
      .eq("serial_code",serial)
      .order("created_at",{ascending:true});
    if(error){toast.error(error.message); return;}
    const rows=data||[];
    setSiblings(rows);
    setBaseRun(rows[rows.length-1]||null);
  };
  useEffect(()=>{loadAecDetails(selectedSerial);},[selectedSerial]);

  /* ---------- persisted LC ---------- */
  const [lcPersist,setLcPersist]=useState(null);
  const loadLC=async(serial)=>{
    if(!serial){setLcPersist(null); return;}
    const {data,error}=await supabase
      .from("disp_line_clearance")
      .select("*")
      .eq("serial_code",serial)
      .maybeSingle();
    if(!error) setLcPersist(data||null);
  };
  useEffect(()=>{if(selectedSerial) loadLC(selectedSerial);},[selectedSerial]);

  /* ---------- verification + LC checklist ---------- */
  const [verifiedBy,setVerifiedBy]=useState("");
  const [verifiedAt,setVerifiedAt]=useState(null);
  const [lcRows,setLcRows]=useState(buildLCChecklist());

  useEffect(()=>{
    if(!baseRun?.serial_code) return;
    (async()=>{
      const {data}=await supabase
        .from("disp_line_clearance")
        .select("*")
        .eq("serial_code",baseRun.serial_code)
        .maybeSingle();
      if(data){
        setVerifiedBy(data.verified_by||email);
        setVerifiedAt(data.verified_at||null);
        setLcRows(Array.isArray(data.checklist)&&data.checklist.length?data.checklist:buildLCChecklist());
      }else{
        setVerifiedBy("");
        setVerifiedAt(null);
        setLcRows(buildLCChecklist());
      }
    })();
  },[baseRun?.serial_code]); // eslint-disable-line

  /* ---------- APOA / PO / EBR / Materials selection ---------- */
  const [groups,setGroups]=useState([]);
  const [expanded,setExpanded]=useState({});
  const [picked,setPicked]=useState({});
  const [linkedSet,setLinkedSet]=useState(new Set());
  const [linkedRows,setLinkedRows]=useState([]);

  const togglePick=(key)=>setPicked((p)=>({...p,[key]:!p[key]}));
  const toggleExpand=(gKey)=>setExpanded((e)=>({...e,[gKey]:!e[gKey]}));

  const loadLinkedDocs=async(serial)=>{
    if(!serial){setLinkedSet(new Set()); setLinkedRows([]); return;}
    const {data,error}=await supabase
      .from("disp_lc_doc_link")
      .select("ref_type,ref_no,material_code")
      .eq("serial_code",serial);
    if(error){toast.error(error.message); setLinkedSet(new Set()); setLinkedRows([]); return;}
    const s=new Set((data||[]).map((x)=>`${x.ref_type}|${x.ref_no}|${x.material_code||""}`));
    setLinkedSet(s);
    setLinkedRows(data||[]);
  };

  const getApoaFromHeader=(row)=>{
    if(!row||typeof row!=="object") return "";
    const candidates=["apoa_no","apoa_code","apoa_ref","apoa","apoa_number","apoa_id","apoa_uid","apoa_name"];
    for(const k of candidates){
      const v=row[k];
      if(v!=null&&String(v).trim()!=="") return String(v).trim();
    }
    return "";
  };

  const loadAssignedDocs=async()=>{
    try{
      const {data:items,error}=await supabase
        .from("disp_area_po_assignment_items")
        .select("assignment_uid,po_code,ebr_no,product_sku,product_name,material_code,material_name,qty,uom,status")
        .eq("status","ASSIGNED");
      if(error) throw error;

      const map=new Map();
      const allUids=new Set();
      for(const r of (items||[])){
        const key=`${r.po_code}|${r.ebr_no||""}|${r.product_sku||""}`;
        const g=map.get(key)||{
          key,
          po_code:r.po_code,
          ebr_no:r.ebr_no||"",
          product_sku:r.product_sku||"",
          product_name:r.product_name||"",
          assignment_uids:new Set(),
          items:[]
        };
        g.items.push({
          material_code:r.material_code,
          material_name:r.material_name,
          qty:r.qty,
          uom:r.uom
        });
        if(r.assignment_uid){
          g.assignment_uids.add(r.assignment_uid);
          allUids.add(r.assignment_uid);
        }
        map.set(key,g);
      }

      let apoaByUid=new Map();
      if(allUids.size){
        const uids=Array.from(allUids);
        const {data:hdrs}=await supabase
          .from("disp_area_po_assignment")
          .select("*")
          .in("assignment_uid",uids);
        (hdrs||[]).forEach((h)=>{
          const apoa=getApoaFromHeader(h);
          if(h.assignment_uid&&apoa) apoaByUid.set(h.assignment_uid,apoa);
        });
      }

      const groupsArr=Array.from(map.values()).map((g)=>{
        const apoaList=uniq(Array.from(g.assignment_uids).map((uid)=>apoaByUid.get(uid))).join(", ");
        return {
          ...g,
          apoa_no:apoaList||""
        };
      }).sort((a,b)=>
        a.po_code.localeCompare(b.po_code)||
        a.ebr_no.localeCompare(b.ebr_no)||
        a.product_sku.localeCompare(b.product_sku)
      );

      setGroups(groupsArr);
    }catch(e){
      toast.error(e.message||"Failed to load assigned docs");
      setGroups([]);
    }
  };

  const assignPickedDocs=async()=>{
    if(!baseRun) return;
    const keys=Object.keys(picked).filter((k)=>picked[k]);
    if(!keys.length){toast.error("Pick at least one row."); return;}
    try{
      if(!baseRun.run_uid||!baseRun.equipment_uid){
        toast.error("AEC row is missing run metadata. Start AEC using latest AreaEquipmentCleaning.");
        return;
      }

      const rows=[];
      for(const key of keys){
        const [type,ref,mat]=key.split("|");
        if(["APOA","PO","EBR"].includes(type)){
          rows.push({
            run_uid:baseRun.run_uid,
            run_code:baseRun.run_code||null,
            serial_code:baseRun.serial_code,
            equipment_uid:baseRun.equipment_uid,
            area_uid:baseRun.area_uid,
            ref_type:type,
            ref_no:ref,
            material_code:null,
            qty:null,
            uom:null,
            created_by:email,
            assigned_at:new Date().toISOString()
          });
        }else if(type==="MATERIAL"){
          let line=null;
          for(const g of groups){
            if(g.po_code!==ref) continue;
            line=(g.items||[]).find((it)=>it.material_code===mat);
            if(line) break;
          }
          rows.push({
            run_uid:baseRun.run_uid,
            run_code:baseRun.run_code||null,
            serial_code:baseRun.serial_code,
            equipment_uid:baseRun.equipment_uid,
            area_uid:baseRun.area_uid,
            ref_type:"MATERIAL",
            ref_no:ref,
            material_code:mat,
            qty:line?.qty??null,
            uom:line?.uom?normalizeUom(line.uom,uomMap):null,
            created_by:email,
            assigned_at:new Date().toISOString()
          });
        }
      }

      const {error}=await supabase.from("disp_lc_doc_link").insert(rows,{returning:"minimal"});
      if(error) throw error;

      toast.success(`Assigned ${rows.length} selection(s) to DAEC.`);
      setPicked({});
      await loadLinkedDocs(baseRun.serial_code);
      await loadAssignedDocs();
    }catch(e){
      toast.error(e.message||"Assign failed");
    }
  };

  useEffect(()=>{
    if(baseRun?.serial_code){
      loadLinkedDocs(baseRun.serial_code);
    }else{
      setLinkedSet(new Set());
      setLinkedRows([]);
    }
    loadAssignedDocs();
  },[baseRun?.id]); // eslint-disable-line

  /* ---------- LC records preview ---------- */
  const [records,setRecords]=useState([]);
  const [loadingRec,setLoadingRec]=useState(false);
  const loadLCRecords=async()=>{
    setLoadingRec(true);
    const {data,error}=await supabase
      .from("disp_line_clearance")
      .select("*")
      .order("verified_at",{ascending:false})
      .limit(200);
    setLoadingRec(false);
    if(error){toast.error(error.message); return;}
    setRecords(data||[]);
  };
  useEffect(()=>{loadLCRecords();},[]);

  /* ---------- LC history ---------- */
  const [historyRows,setHistoryRows]=useState([]);
  const [loadingHistory,setLoadingHistory]=useState(false);

  const loadHistory=async()=>{
    setLoadingHistory(true);
    try{
      const {data,error}=await supabase
        .from("disp_line_clearance_history")
        .select("*")
        .order("signed_at",{ascending:false})
        .limit(500);
      if(error) throw error;
      setHistoryRows(data||[]);
    }catch(e){
      console.warn("LC history load failed",e);
      toast.error(e.message||"Failed to load Line Clearance history");
      setHistoryRows([]);
    }finally{
      setLoadingHistory(false);
    }
  };
  useEffect(()=>{loadHistory();},[]);

  const recordHistoryEvent=async(eventType,extra)=>{
    if(!baseRun?.serial_code) return;
    try{
      const now=new Date().toISOString();
      const primaryEquipUid=baseRun.equipment_uid||(siblings?.[0]?.equipment_uid??null);

      const payload={
        serial_code:baseRun.serial_code,
        area_uid:baseRun.area_uid,
        equipment_uid:primaryEquipUid,
        event_type:eventType,
        status:extra?.status||null,
        apoa_list:extra?.apoa_list||null,
        po_list:extra?.po_list||null,
        ebr_list:extra?.ebr_list||null,
        remark:extra?.remark||null,
        signed_by:extra?.signed_by||null,
        signed_initials:extra?.signed_initials||null,
        signed_email:email||null,
        signed_at:now,
        payload:extra?.payload||null
      };

      await supabase.from("disp_line_clearance_history").insert([payload],{returning:"minimal"});
    }catch(e){
      console.warn("LC history insert failed",e);
    }
  };

  /* ---------- verification & LC actions ---------- */
  const recordVerification=async()=>{
    if(!baseRun) return;
    const now=new Date().toISOString();
    setVerifiedBy(email);
    setVerifiedAt(now);
    try{
      const payload={
        serial_code:baseRun.serial_code,
        cleaning_id:baseRun.id,
        area_uid:baseRun.area_uid,
        verified_by:email,
        verified_at:now,
        checklist:lcRows,
        status:"VERIFICATION_STARTED"
      };
      const {error}=await supabase
        .from("disp_line_clearance")
        .upsert(payload,{onConflict:"serial_code"});
      if(error) throw error;
      await loadLC(baseRun.serial_code);
      toast.success("Verification recorded.");

      await recordHistoryEvent("Status",{
        status:"VERIFICATION_STARTED",
        remark:"Verification recorded via Line Clearance",
        payload:{
          daec_serial:baseRun.serial_code,
          area_uid:baseRun.area_uid,
          cleaned_by:baseRun.cleaned_by,
          checked_by:baseRun.checked_by
        }
      });
      await loadHistory();
    }catch(e){
      toast.error(e.message||"Failed to record verification");
    }
  };

  const submitLC=async()=>{
    if(!baseRun) return;
    try{
      const {error:insErr}=await supabase
        .from("disp_line_clearance")
        .upsert({
          serial_code:baseRun.serial_code,
          cleaning_id:baseRun.id,
          area_uid:baseRun.area_uid,
          verified_by:verifiedBy||email,
          verified_at:verifiedAt||new Date().toISOString(),
          checklist:lcRows,
          status:"COMPLETED"
        },{onConflict:"serial_code"});
      if(insErr) throw insErr;

      const {error:updErr}=await supabase
        .from("disp_area_equipment_cleaning")
        .update({line_clearance_required:false,status:"CHECKED"})
        .eq("serial_code",baseRun.serial_code);
      if(updErr) throw updErr;

      await loadAecDetails(baseRun.serial_code);
      await loadLC(baseRun.serial_code);
      await loadLCRecords();
      await loadAecOptions();
      toast.success("Line Clearance submitted and AEC marked CHECKED.");
      setTab("report");
    }catch(e){
      toast.error(e.message||"Submit failed");
      throw e;
    }
  };

  const startRecleaning=async()=>{
    if(!baseRun) return;
    try{
      const {error:updErr}=await supabase
        .from("disp_area_equipment_cleaning")
        .update({status:"RE_CLEANING",remarks:"Marked for Re-Cleaning via Line Clearance"})
        .eq("serial_code",baseRun.serial_code);
      if(updErr) throw updErr;

      const newRows=(siblings||[]).map((s)=>({
        type_of_cleaning:s.type_of_cleaning,
        plant_uid:s.plant_uid,
        subplant_uid:s.subplant_uid,
        department_uid:s.department_uid,
        area_uid:s.area_uid,
        equipment_uid:s.equipment_uid,
        status:"UNDER_PROCESS",
        started_at:new Date().toISOString(),
        started_by:email,
        remarks:"Re-Cleaning",
        checklist:[],
        serial_code:baseRun.serial_code,
        run_uid:s.run_uid,
        run_code:s.run_code
      }));
      if(newRows.length){
        const {error:insErr}=await supabase.from("disp_area_equipment_cleaning").insert(newRows,{returning:"minimal"});
        if(insErr) throw insErr;
      }
      toast.success("Re-Cleaning started for the AEC.");
      await loadAecDetails(baseRun.serial_code);
      await loadAecOptions();

      await recordHistoryEvent("Start Cleaning",{
        status:"RE_CLEANING",
        remark:"Re-Cleaning started via Line Clearance",
        payload:{daec_serial:baseRun.serial_code}
      });
      await loadHistory();
    }catch(e){
      toast.error(e.message||"Failed to start re-cleaning");
    }
  };

  const cancelProcess=async()=>{
    if(!baseRun) return;
    if(!canAdmin){
      toast.error("Only Admin can cancel the process.");
      return;
    }
    if(!window.confirm("Cancel the process for this AEC? This will mark all related records as CANCELLED and release linked docs.")) return;
    try{
      const {error}=await supabase
        .from("disp_area_equipment_cleaning")
        .update({status:"CANCELLED",remarks:"Cancelled via Line Clearance"})
        .eq("serial_code",baseRun.serial_code);
      if(error) throw error;

      await supabase.from("disp_line_clearance").upsert({
        serial_code:baseRun.serial_code,
        cleaning_id:baseRun.id,
        area_uid:baseRun.area_uid,
        verified_by:email,
        verified_at:new Date().toISOString(),
        checklist:lcRows,
        status:"CANCELLED"
      },{onConflict:"serial_code"});

      await supabase.from("disp_lc_doc_link").delete().eq("serial_code",baseRun.serial_code);

      toast.success("Process cancelled and linked docs released.");
      await loadAecDetails(baseRun.serial_code);
      await loadAecOptions();
      await loadLC(baseRun.serial_code);
      await loadLinkedDocs(baseRun.serial_code);
      await loadAssignedDocs();

      await recordHistoryEvent("Cancel Process",{
        status:"CANCELLED",
        remark:"Process cancelled via Line Clearance",
        payload:{daec_serial:baseRun.serial_code}
      });
      await loadHistory();
    }catch(e){
      toast.error(e.message||"Cancel failed");
    }
  };

  /* ---------- tabs & print/export ---------- */
  const [tab,setTab]=useState("manage");
  const printRef=useRef(null);
  const exportingRef=useRef(false);

  /* ---------- inline GMP e-sign modal state ---------- */
  const [esignOpen,setEsignOpen]=useState(false);
  const [esignName,setEsignName]=useState("");
  const [esignInitials,setEsignInitials]=useState("");
  const [esignRemark,setEsignRemark]=useState("");
  const [esignBusy,setEsignBusy]=useState(false);

  useEffect(()=>{
    if(!email) return;
    const beforeAt=email.split("@")[0]||"";
    const guess=beforeAt.split(/[.\s_-]+/).map((p)=>p[0]?.toUpperCase()||"").join("");
    setEsignInitials(guess||"");
  },[email]);

  const apoaList=useMemo(
    ()=>uniq((linkedRows||[]).filter((r)=>r.ref_type==="APOA").map((r)=>r.ref_no)),
    [linkedRows]
  );
  const poList=useMemo(
    ()=>uniq((linkedRows||[]).filter((r)=>r.ref_type==="PO").map((r)=>r.ref_no)),
    [linkedRows]
  );
  const ebrList=useMemo(
    ()=>uniq((linkedRows||[]).filter((r)=>r.ref_type==="EBR").map((r)=>r.ref_no)),
    [linkedRows]
  );

  const handleEsignConfirm=async()=>{
    if(!baseRun){setEsignOpen(false); return;}
    if(!esignName.trim()||!esignInitials.trim()){
      toast.error("Enter full name and initials for e-sign.");
      return;
    }
    setEsignBusy(true);
    try{
      await submitLC();

      await recordHistoryEvent("Line Clearance",{
        status:"COMPLETED",
        remark:esignRemark||"Line Clearance approved",
        signed_by:esignName.trim(),
        signed_initials:esignInitials.trim().toUpperCase(),
        apoa_list:apoaList,
        po_list:poList,
        ebr_list:ebrList,
        payload:{
          daec_serial:baseRun.serial_code,
          area_uid:baseRun.area_uid,
          cleaned_by:baseRun.cleaned_by,
          checked_by:baseRun.checked_by
        }
      });
      await loadHistory();

      setEsignOpen(false);
      setEsignRemark("");
    }catch(e){
      console.warn("Esign confirm failed",e);
    }finally{
      setEsignBusy(false);
    }
  };

  /* ---------- jsPDF Export ---------- */
  const exportToPdf=async()=>{
    if(exportingRef.current) return;
    exportingRef.current=true;
    try{
      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);

      const toDataURL=(src)=>new Promise((resolve,reject)=>{
        const img=new Image(); img.crossOrigin="anonymous";
        img.onload=()=>{try{const c=document.createElement("canvas"); c.width=img.naturalWidth||img.width; c.height=img.naturalHeight||img.height; c.getContext("2d").drawImage(img,0,0); resolve(c.toDataURL("image/png"));}catch{resolve(null);}};
        img.onerror=reject; img.src=src;
      });

      const logoData=await toDataURL(logo).catch(()=>null);
      const doc=new jsPDF("p","mm","a4");
      const pageW=doc.internal.pageSize.getWidth();
      const margin=10;

      if(logoData) doc.addImage(logoData,"PNG",margin,10,10,10);
      doc.setFont("helvetica","bold");
      doc.setFontSize(16);
      doc.text("DigitizerX",margin+(logoData?14:0)+6,18);
      doc.setFontSize(13);
      doc.text("Dispensing Line Clearance Report",pageW/2,22,{align:"center"});

      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      const metaX=pageW-margin;
      doc.text("Document No: DAEC-LC-001",metaX,12,{align:"right"});
      doc.text("Version: 1.0",metaX,17,{align:"right"});
      doc.text(`Effective Date: ${todayYMD()}`,metaX,22,{align:"right"});

      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      let y=30;
      const line=(label,val,x)=>{doc.setFont("helvetica","bold"); doc.text(`${label}`,x,y); doc.setFont("helvetica","normal"); doc.text(` ${val??"-"}`,x+doc.getTextWidth(label),y);};

      const eqList=(siblings||[]).map((s)=>equipName(s.equipment_uid)).join(", ");

      line("DAEC Serial:",baseRun?.serial_code||"-",10);
      line("Type:",baseRun?.type_of_cleaning||"-",pageW/2); y+=6;
      line("Area:",areaName(baseRun?.area_uid),10);
      line("Equipment:",eqList||"-",pageW/2); y+=6;
      line("Verified:",`${fmtDT(lcPersist?.verified_at||verifiedAt)} (${lcPersist?.verified_by||verifiedBy||"-"})`,10); y+=4;

      const lcSrc=Array.isArray(lcPersist?.checklist)?lcPersist.checklist:lcRows;
      autoTable(doc,{
        startY:y,
        head:[["Checkpoint","Acceptance Criteria","OK","Remarks"]],
        body:(lcSrc||[]).map((r)=>[r.checkpoint||"",r.acceptance||"",r.ok?"OK":"Not OK",r.remarks||""]),
        styles:{font:"helvetica",fontSize:9,cellPadding:2,valign:"top"},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:"center"},
        columnStyles:{0:{cellWidth:60},1:{cellWidth:80},2:{cellWidth:18,halign:"center"},3:{cellWidth:"auto"}},
        theme:"grid",
        margin:{left:10,right:10}
      });

      let after=doc.lastAutoTable?doc.lastAutoTable.finalY+4:y+20;
      if(after>(doc.internal.pageSize.getHeight()-50)){doc.addPage(); after=20;}

      doc.setFont("helvetica","bold"); doc.setFontSize(11);
      doc.text("Signatures",10,after); after+=2;

      const boxY=after+2;
      const h=24,w=(pageW-20-10)/3;
      const xs=[10,10+w+5,10+(w+5)*2];

      const drawSig=(x,label,name,dt)=>{
        doc.setDrawColor(17,17,17); doc.setLineWidth(0.25);
        doc.setFillColor(243,244,246); doc.rect(x,boxY,w,h,"FD");
        doc.line(x,boxY+7,x+w,boxY+7);
        doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text(label,x+2,boxY+5);
        doc.setFont("helvetica","normal"); doc.setFontSize(9);
        doc.text(`Name: ${name||"-"}`,x+2,boxY+12);
        doc.text(`Date: ${fmtDT(dt)}`,x+2,boxY+18);
      };
      drawSig(xs[0],"Cleaned By",siblings?.[0]?.cleaned_by||baseRun?.cleaned_by,baseRun?.stopped_at);
      drawSig(xs[1],"Checked By",baseRun?.checked_by,baseRun?.checked_at);
      drawSig(xs[2],"Line Clearance",lcPersist?.verified_by||verifiedBy,lcPersist?.verified_at||verifiedAt);

      const pageCount=doc.getNumberOfPages();
      for(let i=1;i<=pageCount;i++){
        doc.setPage(i);
        doc.setFontSize(9);
        doc.text(`Page ${i} of ${pageCount}`,pageW/2,doc.internal.pageSize.getHeight()-8,{align:"center"});
      }

      doc.save(`${baseRun?.serial_code||"DAEC-LC"}.pdf`);
    }catch(e){
      toast.error(e?.message||"Export failed");
    }finally{
      exportingRef.current=false;
    }
  };

  /* ---------- UI: Manage ---------- */
  const ManagePanel=()=>(
    <div className="space-y-4">
      <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
        This screen is create-focused for standard and Pro dispensing users. You can verify the selected DAEC, complete the line clearance checklist, assign APOA/PO/EBR/material references, and submit approval with e-sign. Admin users additionally retain cancel-process control.
      </div>

      <div className="border rounded-lg p-3">
        <div className="flex items-center gap-2 mb-2">
          <ClipboardList className="w-4 h-4"/>
          <div className="font-semibold">Select DAEC (Area ↔ Equipment Cleaning)</div>
          <button
            className="ml-2 border rounded px-2 py-1 text-xs inline-flex items-center gap-1"
            onClick={async()=>{await loadAecOptions(); if(baseRun) await loadAecDetails(baseRun.serial_code); toast.success("Refreshed");}}>
            <RefreshCw className="w-3 h-3"/> Refresh
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">
            <div className="text-xs font-semibold mb-1">DAEC Serial</div>
            <select className="border rounded px-3 py-2 w-full"
              value={selectedSerial}
              onChange={(e)=>setSelectedSerial(e.target.value)}>
              <option value="">— Pick DAEC —</option>
              {aecOptions.map((o)=>(
                <option key={o.serial_code} value={o.serial_code}>
                  {o.serial_code} — {areaName(o.area_uid)} — {o.type_of_cleaning}
                </option>
              ))}
            </select>
          </label>
        </div>

        {!!baseRun&&(
          <div className="mt-3 border rounded p-3">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <BadgeCheck className="w-4 h-4"/>
              <div className="font-semibold">DAEC Details</div>
              <span className="text-xs px-2 py-0.5 rounded bg-gray-100 ml-2">{baseRun.status}</span>
              {baseRun.line_clearance_required&&baseRun.status==="SUBMITTED"&&(
                <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-purple-100 text-purple-800">Pending LC</span>
              )}
            </div>
            <div className="text-sm">
              <div><b>Area:</b> {areaName(baseRun.area_uid)}</div>
              <div className="mt-1"><b>Equipment (in this DAEC):</b> {(siblings||[]).map((s)=>equipName(s.equipment_uid)).join(", ")}</div>
              <div className="mt-1"><b>Type:</b> {baseRun.type_of_cleaning}</div>
              <div className="mt-1"><b>Start:</b> {fmtDT(baseRun.started_at)} ({baseRun.started_by||"-"})</div>
              <div className="mt-1"><b>Cleaned:</b> {fmtDT(baseRun.stopped_at)} ({baseRun.cleaned_by||"-"})</div>
              <div className="mt-1"><b>Checked:</b> {fmtDT(baseRun.checked_at)} ({baseRun.checked_by||"-"})</div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-emerald-600 text-white"
                onClick={recordVerification}>
                <ShieldCheck className="w-4 h-4"/> Verify (record)
              </button>
              <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded border"
                onClick={startRecleaning}>
                <RotateCw className="w-4 h-4"/> Start Re-Cleaning (same DAEC)
              </button>
              {canAdmin&&(
                <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded border"
                  onClick={cancelProcess}>
                  <Trash2 className="w-4 h-4"/> Cancel Process
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!!baseRun&&(
        <div className="space-y-4">
          <div className="border rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <Lock className="w-4 h-4"/>
              <div className="font-semibold">Line Clearance Checklist</div>
            </div>
            <div className="overflow-auto">
              <table className="min-w-[780px] w-full border rounded">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border p-2 text-left w-[35%]">Checkpoint</th>
                    <th className="border p-2 text-left w-[45%]">Acceptance Criteria</th>
                    <th className="border p-2 text-center w-[8%]">OK</th>
                    <th className="border p-2 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {lcRows.map((r,i)=>(
                    <tr key={i}>
                      <td className="border p-2">{r.checkpoint}</td>
                      <td className="border p-2">{r.acceptance}</td>
                      <td className="border p-2 text-center">
                        <input type="checkbox" checked={!!r.ok} onChange={()=>{
                          const next=[...lcRows]; next[i]={...next[i],ok:!r.ok}; setLcRows(next);
                        }}/>
                      </td>
                      <td className="border p-2">
                        <input className="border rounded px-2 py-1 w-full"
                          value={r.remarks||""}
                          onChange={(e)=>{const next=[...lcRows]; next[i]={...next[i],remarks:e.target.value}; setLcRows(next);}}
                          placeholder="Optional notes"/>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3">
              <button
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700"
                onClick={()=>{
                  if(!baseRun){toast.error("Select DAEC first"); return;}
                  setEsignOpen(true);
                }}
              >
                <Send className="w-4 h-4"/> Submit Line Clearance
              </button>
            </div>
          </div>

          <div className="border rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <Unlock className="w-4 h-4"/>
              <div className="font-semibold">Select APOA / PO / EBR / Materials (Assigned)</div>
              <button
                className="ml-2 border rounded px-2 py-1 text-xs inline-flex items-center gap-1"
                onClick={async()=>{await loadAssignedDocs(); await loadLinkedDocs(baseRun.serial_code); toast.success("List refreshed");}}>
                <RefreshCw className="w-3 h-3"/> Refresh
              </button>
            </div>
            <div className="text-xs text-gray-600 mb-2">
              Already-linked headers and materials are hidden. Expand a row to review available material lines.
            </div>

            <div className="overflow-auto">
              <table className="min-w-[1180px] w-full border rounded">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border p-2 w-16">APOA ✓</th>
                    <th className="border p-2 w-16">PO ✓</th>
                    <th className="border p-2 w-16">EBR ✓</th>
                    <th className="border p-2 w-[18%]">APOA</th>
                    <th className="border p-2 w-[18%]">PO</th>
                    <th className="border p-2 w-[22%]">EBR</th>
                    <th className="border p-2">Product</th>
                    <th className="border p-2 w-20">Materials</th>
                    <th className="border p-2 w-28">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g)=>{
                    const gKey=g.key;
                    const apoaKey=g.apoa_no?`APOA|${g.apoa_no}|`:null;
                    const poKey=`PO|${g.po_code}|`;
                    const ebrKey=g.ebr_no?`EBR|${g.ebr_no}|`:null;

                    const apoaHidden=apoaKey?linkedSet.has(apoaKey):true;
                    const poHidden=linkedSet.has(poKey);
                    const ebrHidden=ebrKey?linkedSet.has(ebrKey):true;

                    return (
                      <React.Fragment key={gKey}>
                        <tr>
                          <td className="border p-2 text-center">
                            {apoaKey&&!apoaHidden?(
                              <input type="checkbox" checked={!!picked[apoaKey]} onChange={()=>togglePick(apoaKey)}/>
                            ):<span className="text-gray-400">—</span>}
                          </td>
                          <td className="border p-2 text-center">
                            {!poHidden?(
                              <input type="checkbox" checked={!!picked[poKey]} onChange={()=>togglePick(poKey)}/>
                            ):<span className="text-gray-400">—</span>}
                          </td>
                          <td className="border p-2 text-center">
                            {ebrKey&&!ebrHidden?(
                              <input type="checkbox" checked={!!picked[ebrKey]} onChange={()=>togglePick(ebrKey)}/>
                            ):<span className="text-gray-400">—</span>}
                          </td>

                          <td className="border p-2 font-mono">{g.apoa_no||"—"}</td>
                          <td className="border p-2 font-mono">{g.po_code}</td>
                          <td className="border p-2 font-mono">{g.ebr_no||"—"}</td>

                          <td className="border p-2">
                            <div className="font-medium">{g.product_name||"-"}</div>
                            <div className="text-xs text-gray-600">{g.product_sku}</div>
                          </td>

                          <td className="border p-2 text-center">{g.items?.length||0}</td>

                          <td className="border p-2">
                            <button className="text-blue-600 underline text-sm" onClick={()=>toggleExpand(gKey)}>
                              {expanded[gKey]?"Hide materials":"Show materials"}
                            </button>
                          </td>
                        </tr>

                        {expanded[gKey]&&(
                          <tr>
                            <td colSpan={9} className="border p-0">
                              <div className="p-0">
                                <table className="w-full table-fixed">
                                  <thead className="bg-gray-50">
                                    <tr>
                                      <th className="border p-2 w-16">Pick</th>
                                      <th className="border p-2 w-[26%]">Material Code</th>
                                      <th className="border p-2">Material Name</th>
                                      <th className="border p-2 w-28">Qty</th>
                                      <th className="border p-2 w-20">UOM</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(g.items||[])
                                      .filter((it)=>!linkedSet.has(`MATERIAL|${g.po_code}|${it.material_code||""}`))
                                      .map((it,i)=>{
                                        const mKey=`MATERIAL|${g.po_code}|${it.material_code||""}`;
                                        return (
                                          <tr key={i}>
                                            <td className="border p-2 text-center">
                                              <input type="checkbox" checked={!!picked[mKey]} onChange={()=>togglePick(mKey)}/>
                                            </td>
                                            <td className="border p-2 font-mono">{it.material_code}</td>
                                            <td className="border p-2">{it.material_name}</td>
                                            <td className="border p-2">{qty3(it.qty)}</td>
                                            <td className="border p-2">{normalizeUom(it.uom,uomMap)}</td>
                                          </tr>
                                        );
                                      })}
                                    {(g.items||[]).filter((it)=>!linkedSet.has(`MATERIAL|${g.po_code}|${it.material_code||""}`)).length===0&&(
                                      <tr><td colSpan={5} className="text-center text-gray-500 p-2">All materials already linked.</td></tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {groups.length===0&&(
                    <tr><td colSpan={9} className="text-center p-3 text-gray-500">No assigned APOA/PO/EBR found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3">
              <button className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={assignPickedDocs}>
                <Send className="w-4 h-4"/> Assign Picked Docs to DAEC
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const PreviewPanel=()=>(
    <div className="space-y-3">
      <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
        Preview is read-only and intended for review and reopening completed line clearance records.
      </div>

      <div className="flex items-center gap-2">
        <Search className="w-4 h-4"/>
        <div className="text-sm text-gray-600">Completed Line Clearance records</div>
        <button className="border rounded px-3 py-2 text-sm" onClick={loadLCRecords} disabled={loadingRec}>
          {loadingRec?"Loading…":"Refresh"}
        </button>
      </div>

      <div className="overflow-auto">
        <table className="min-w-[1000px] w-full border rounded">
          <thead className="bg-gray-50">
            <tr>
              <th className="border p-2">DAEC Serial</th>
              <th className="border p-2">Area</th>
              <th className="border p-2">Verified By</th>
              <th className="border p-2">Verified At</th>
              <th className="border p-2">Status</th>
              <th className="border p-2 w-40">Actions</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r)=>(
              <tr key={r.id||r.serial_code}>
                <td className="border p-2 font-mono">{r.serial_code}</td>
                <td className="border p-2">{areaName(r.area_uid)}</td>
                <td className="border p-2">{r.verified_by||"-"}</td>
                <td className="border p-2">{fmtDT(r.verified_at)}</td>
                <td className="border p-2"><span className="text-xs px-2 py-0.5 rounded bg-gray-100">{r.status}</span></td>
                <td className="border p-2">
                  <button
                    className="text-blue-600 inline-flex items-center gap-1"
                    onClick={async()=>{
                      setSelectedSerial(r.serial_code);
                      await loadAecDetails(r.serial_code);
                      await loadLC(r.serial_code);
                      setTab("report");
                      window.scrollTo({top:0,behavior:"smooth"});
                    }}>
                    <Eye className="w-4 h-4"/> Open
                  </button>
                </td>
              </tr>
            ))}
            {records.length===0&&(
              <tr><td colSpan={6} className="text-center p-4 text-gray-500">No records yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const HistoryPanel=()=>(
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Search className="w-4 h-4"/>
        <div className="text-sm text-gray-600">Line Clearance e-sign and action history</div>
        <button className="border rounded px-3 py-2 text-sm" onClick={loadHistory} disabled={loadingHistory}>
          {loadingHistory?"Loading…":"Refresh"}
        </button>
      </div>

      <div className="overflow-auto">
        <table className="min-w-[1100px] w-full border rounded">
          <thead className="bg-gray-50">
            <tr>
              <th className="border p-2">Signed At</th>
              <th className="border p-2">Event Type</th>
              <th className="border p-2">DAEC Serial</th>
              <th className="border p-2">Area</th>
              <th className="border p-2">APOA</th>
              <th className="border p-2">PO</th>
              <th className="border p-2">EBR</th>
              <th className="border p-2">Signed By</th>
              <th className="border p-2">Initials</th>
              <th className="border p-2">Remark</th>
              <th className="border p-2 w-32">Actions</th>
            </tr>
          </thead>
          <tbody>
            {historyRows.map((r)=>(
              <tr key={r.id||`${r.serial_code}-${r.signed_at}`}>
                <td className="border p-2">{fmtDT(r.signed_at)}</td>
                <td className="border p-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.event_type}</span>
                </td>
                <td className="border p-2 font-mono">{r.serial_code}</td>
                <td className="border p-2">{areaName(r.area_uid)}</td>
                <td className="border p-2 text-xs">{Array.isArray(r.apoa_list)?r.apoa_list.join(", "):(r.apoa_list||"")}</td>
                <td className="border p-2 text-xs">{Array.isArray(r.po_list)?r.po_list.join(", "):(r.po_list||"")}</td>
                <td className="border p-2 text-xs">{Array.isArray(r.ebr_list)?r.ebr_list.join(", "):(r.ebr_list||"")}</td>
                <td className="border p-2 text-sm">{r.signed_by||"-"}</td>
                <td className="border p-2 text-sm font-mono">{r.signed_initials||"-"}</td>
                <td className="border p-2 text-xs">{r.remark||""}</td>
                <td className="border p-2">
                  <button
                    className="text-blue-600 inline-flex items-center gap-1 text-sm"
                    onClick={async()=>{
                      if(!r.serial_code) return;
                      setSelectedSerial(r.serial_code);
                      await loadAecDetails(r.serial_code);
                      await loadLC(r.serial_code);
                      await loadLinkedDocs(r.serial_code);
                      setTab("report");
                      window.scrollTo({top:0,behavior:"smooth"});
                    }}>
                    <Eye className="w-4 h-4"/> Open
                  </button>
                </td>
              </tr>
            ))}
            {historyRows.length===0&&(
              <tr><td colSpan={11} className="text-center p-4 text-gray-500">No history yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const ReportPanel=()=>{
    const onPrint=()=>window.print();
    const lc=useMemo(()=>
      lcPersist&&Array.isArray(lcPersist.checklist)?lcPersist.checklist:lcRows
    ,[lcPersist,lcRows]);

    return (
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
    width: 880px; max-width:100%; margin:0 auto;
    background:#fff; color:#000; border-radius:8px; border:1px solid #d1d5db; padding:18px 20px;
  }
  .meta-block { font-size:10px; line-height:1.15; text-align:right; color:#0f172a; }
  .title{ font-weight:700; font-size:14.5px; text-align:center; color:#0f172a; }
  .brand{ font-weight:700; font-size:16px; color:#0f172a; }

  .kv { border:0.6pt solid #111; padding:8px; margin-top:10px; }
  .kv-row { display:grid; grid-template-columns:120px 1fr; gap:6px; margin-bottom:4px; font-size:11px; }
  .kv-row b{ display:block; color:#0f172a; }

  .table{ width:100%; border-collapse:collapse; table-layout:fixed; }
  .table th,.table td{ border:0.6pt solid #111; padding:6px 6px; font-size:11px; vertical-align:top; color:#0f172a; }
  .table thead th{ background:#f3f4f6; font-weight:600; }
  .col-ck{ width:92px; text-align:center; }
        `}</style>

        <div className="print-hide mb-3 flex items-center justify-end gap-2">
          <button onClick={onPrint} className="inline-flex items-center gap-2 border rounded px-3 py-1.5">
            <Printer className="w-4 h-4"/> Print
          </button>
          <button onClick={exportToPdf} className="inline-flex items-center gap-2 border rounded px-3 py-1.5">
            <FileText className="w-4 h-4"/> Export PDF
          </button>
        </div>

        <div className="print-sheet">
          <div className="grid grid-cols-3 items-start">
            <div className="flex items-center gap-2">
              <img src={logo} alt="logo" className="h-8 w-auto"/>
              <div className="brand">DigitizerX</div>
            </div>
            <div className="title mt-1">Dispensing Line Clearance Report</div>
            <div className="meta-block">
              <div>Document No: DAEC-LC-001</div>
              <div>Version: 1.0</div>
              <div>Effective Date: {todayYMD()}</div>
            </div>
          </div>

          <div className="kv">
            <div className="kv-row"><b>DAEC Serial:</b><span className="font-mono">{baseRun?.serial_code||"-"}</span></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="kv-row"><b>Area:</b><span>{areaName(baseRun?.area_uid)}</span></div>
              <div className="kv-row"><b>Type:</b><span>{baseRun?.type_of_cleaning||"-"}</span></div>
            </div>
            <div className="kv-row"><b>Equipment:</b><span>{(siblings||[]).map((s)=>equipName(s.equipment_uid)).join(", ")}</span></div>
            <div className="kv-row"><b>Verified:</b><span>{fmtDT(lcPersist?.verified_at||verifiedAt)} ({lcPersist?.verified_by||verifiedBy||"-"})</span></div>
          </div>

          <div className="section mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th>Checkpoint</th>
                  <th>Acceptance Criteria</th>
                  <th className="col-ck">OK</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {(lc?.length?lc:[]).map((r,i)=>(
                  <tr key={i}>
                    <td>{r.checkpoint||""}</td>
                    <td>{r.acceptance||""}</td>
                    <td className="col-ck">{r.ok?"OK":"Not OK"}</td>
                    <td>{r.remarks||""}</td>
                  </tr>
                ))}
                {!lc?.length&&(<tr><td colSpan={4} className="text-center text-gray-600 py-3">No checklist captured.</td></tr>)}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3">
            {[
              {label:"Cleaned By",name:(siblings?.[0]?.cleaned_by||baseRun?.cleaned_by),dt:baseRun?.stopped_at},
              {label:"Checked By",name:baseRun?.checked_by,dt:baseRun?.checked_at},
              {label:"Line Clearance",name:(lcPersist?.verified_by||verifiedBy),dt:(lcPersist?.verified_at||verifiedAt)}
            ].map((s,idx)=>(
              <div key={idx} className="border" style={{border:"0.6pt solid #111"}}>
                <div style={{background:"#f3f4f6",borderBottom:"0.6pt solid #111"}} className="px-2 py-1 text-[11px] font-semibold">{s.label}</div>
                <div className="p-2 text-[11px] min-h-[70px] flex flex-col justify-between">
                  <div><b>Name:</b> <span className="text-slate-700">{s.name||"—"}</span></div>
                  <div><b>Date:</b> <span className="text-slate-700">{fmtDT(s.dt)}</span></div>
                  <div style={{borderTop:"0.6pt solid #111"}} className="mt-3"></div>
                </div>
              </div>
            ))}
          </div>

          <div className="page-footer print-only">
            <span className="page-number">Page </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4">
      <Header onRefresh={async()=>{
        await loadLookup();
        await loadAecOptions();
        await loadLCRecords();
        await loadHistory();
        if(baseRun?.serial_code){
          await loadAecDetails(baseRun.serial_code);
          await loadLC(baseRun.serial_code);
          await loadLinkedDocs(baseRun.serial_code);
        }
        await loadAssignedDocs();
      }} onOpenInstructions={()=>setHelpOpen(true)}/>

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)} canAdmin={canAdmin}/>

      <div className="flex items-center gap-2 mb-3 print:hidden flex-wrap">
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="manage"?"bg-black text-white":"bg-white")} onClick={()=>setTab("manage")}>
          <ChevronsRight className="w-4 h-4"/> Manage
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="preview"?"bg-black text-white":"bg-white")} onClick={()=>setTab("preview")}>
          <CheckCheck className="w-4 h-4"/> Preview All
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="history"?"bg-black text-white":"bg-white")} onClick={()=>setTab("history")}>
          <ClipboardList className="w-4 h-4"/> History
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="report"?"bg-black text-white":"bg-white")} onClick={()=>setTab("report")}>
          <Printer className="w-4 h-4"/> Report / Print
        </button>
      </div>

      {loadingLookup?(
        <div className="space-y-3">{[...Array(3)].map((_,i)=>(<div key={i} className="animate-pulse h-24 bg-gray-100 rounded"/>))}</div>
      ):tab==="manage"?(
        <ManagePanel/>
      ):tab==="preview"?(
        <PreviewPanel/>
      ):tab==="history"?(
        <HistoryPanel/>
      ):(
        <ReportPanel/>
      )}

      {esignOpen&&(
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-xl p-4 w-full max-w-md">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600"/>
                <span className="font-semibold text-sm">GMP E-Sign — Line Clearance Approval</span>
              </div>
              <button
                className="text-xs text-gray-500 hover:text-gray-700"
                onClick={()=>!esignBusy&&setEsignOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-gray-600 mb-2">
              Please confirm Line Clearance for the selected DAEC. These details will be stored as part of the audit trail.
            </div>

            <div className="bg-gray-50 rounded-md p-2 mb-3 text-[11px] space-y-1">
              <div><b>DAEC:</b> <span className="font-mono">{baseRun?.serial_code||"-"}</span></div>
              <div><b>Area:</b> {areaName(baseRun?.area_uid)}</div>
              <div><b>Cleaned By:</b> {baseRun?.cleaned_by||"-"} &nbsp;|&nbsp; <b>Checked By:</b> {baseRun?.checked_by||"-"}</div>
              <div><b>APOA:</b> {apoaList.length?apoaList.join(", "):"—"}</div>
              <div><b>PO:</b> {poList.length?poList.join(", "):"—"}</div>
              <div><b>EBR:</b> {ebrList.length?ebrList.join(", "):"—"}</div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs">
                Full name (Line Clearance Approver)
                <input
                  className="mt-1 w-full border rounded px-2 py-1 text-sm"
                  value={esignName}
                  onChange={(e)=>setEsignName(e.target.value)}
                  placeholder="e.g. Ganesh Chandra Sahu"
                />
              </label>
              <label className="block text-xs">
                Initials
                <input
                  className="mt-1 w-24 border rounded px-2 py-1 text-sm"
                  value={esignInitials}
                  onChange={(e)=>setEsignInitials(e.target.value.toUpperCase())}
                  placeholder="GCS"
                />
              </label>
              <label className="block text-xs">
                Remark / Purpose
                <textarea
                  className="mt-1 w-full border rounded px-2 py-1 text-sm min-h-[48px]"
                  value={esignRemark}
                  onChange={(e)=>setEsignRemark(e.target.value)}
                  placeholder="e.g. Line Clearance approved for APOA/PO/EBR packet"
                />
              </label>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                className="px-3 py-1.5 text-xs border rounded"
                disabled={esignBusy}
                onClick={()=>setEsignOpen(false)}
              >
                Cancel
              </button>
              <button
                className="px-3 py-1.5 text-xs rounded bg-emerald-600 text-white inline-flex items-center gap-1 disabled:opacity-60"
                onClick={handleEsignConfirm}
                disabled={esignBusy}
              >
                {esignBusy?<span>Signing…</span>:(<>
                  <CheckCheck className="w-3 h-3"/> Confirm E-Sign
                </>)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LineClearance;