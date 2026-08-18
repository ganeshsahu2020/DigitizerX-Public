// src/components/submodules/qc/SamplingLineClearance.jsx
import React,{useEffect,useRef,useState,useMemo,useCallback}from"react";
import toast from"react-hot-toast";
import{
  RefreshCw,Search,ChevronsRight,Printer,
  BadgeCheck,ShieldCheck,Lock,Unlock,ClipboardList,
  CheckCheck,Eye,Trash2,Send,RotateCw,Info,X
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{useAuth}from"../../../contexts/AuthContext";
import logo from"../../../assets/logo.png";

import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* ---------- helpers ---------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const fmtDT=(v)=>{
  if(!v)return"-";
  try{
    const d=new Date(v);
    const pad=(n)=>String(n).padStart(2,"0");
    return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }catch{return String(v);}
};
const uniqBy=(arr,key)=>{
  const m=new Map();
  for(const it of arr) if(!m.has(it[key])) m.set(it[key],it);
  return[...m.values()];
};
const uniqByKeyFn=(arr,keyFn)=>{
  const m=new Map();
  for(const it of arr){
    const k=keyFn(it);
    if(!m.has(k)) m.set(k,it);
  }
  return[...m.values()];
};
const qty3=(v)=>Number.isFinite(Number(v))?Number(v).toFixed(3):"-";
const STATUS_COLORS={
  UNDER_PROCESS:"bg-blue-100 text-blue-800",
  CLEANED:"bg-amber-100 text-amber-800",
  CHECKED:"bg-indigo-100 text-indigo-800",
  SUBMITTED:"bg-purple-100 text-purple-800",
  RE_CLEANING:"bg-orange-100 text-orange-800",
  CANCELLED:"bg-red-100 text-red-700",
};

/* ---------- UOM helpers ---------- */
const FALLBACK_UOM={UOM001:"EA",UOM002:"L",UOM003:"KG",UOM004:"G",UOM005:"MG",UOM006:"ML",UOM007:"PC"};

const normalizeUom=(raw,uomMap)=>{
  const s=String(raw||"").trim();
  if(!s)return"";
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
      const{data,error}=await supabase.from(table).select("*").limit(1000);
      if(error||!Array.isArray(data)||data.length===0) continue;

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
};

/* ---------- UOM resolution for AMA (UI + report parity) ---------- */
const resolveUomForAma=async({hdrRows,itRows,uomMap})=>{
  const labelUids=[...new Set((itRows||[]).map((r)=>r.label_uid).filter(Boolean))];

  const uomByLabel=new Map();
  if(labelUids.length){
    const{data:vByLabel}=await supabase
      .from("vw_qc_assignment_materials")
      .select("label_uid,uom")
      .in("label_uid",labelUids);

    (vByLabel||[]).forEach((v)=>{
      if(v.label_uid&&v.uom) uomByLabel.set(v.label_uid,v.uom);
    });

    const missingLbl=labelUids.filter((uid)=>!uomByLabel.has(uid));
    if(missingLbl.length){
      const{data:lpUom}=await supabase
        .from("label_prints")
        .select("uid,uom")
        .in("uid",missingLbl);

      (lpUom||[]).forEach((r)=>{
        if(r.uid&&r.uom) uomByLabel.set(r.uid,r.uom);
      });
    }
  }

  const uniquePairs=uniqByKeyFn((hdrRows||[]),(h)=>`${h.ref_type}|${h.ref_no}`);
  const refNos=[...new Set(uniquePairs.map((p)=>p.ref_no).filter(Boolean))];

  const uomByMat=new Map();
  const uomByRef=new Map();

  if(refNos.length){
    const{data:vrows}=await supabase
      .from("vw_qc_assignment_materials")
      .select("ref_type,ref_no,material_code,uom")
      .in("ref_no",refNos);

    (vrows||[]).forEach((r)=>{
      const rk=`${r.ref_type}|${r.ref_no}`;
      const mk=`${rk}|${r.material_code}`;
      if(r.uom){
        if(!uomByRef.has(rk)) uomByRef.set(rk,r.uom);
        uomByMat.set(mk,r.uom);
      }
    });

    const needGrn=uniqByKeyFn(
      (itRows||[])
        .map((r)=>{
          const h=(hdrRows||[]).find((x)=>x.assignment_uid===r.assignment_uid);
          return{ref_no:h?.ref_no,material_code:r.material_code};
        })
        .filter((x)=>x.ref_no&&x.material_code),
      (x)=>`${x.ref_no}|${x.material_code}`
    );

    if(needGrn.length){
      const refSet=[...new Set(needGrn.map((x)=>x.ref_no))];
      const{data:gp}=await supabase
        .from("grn_postings")
        .select("grn_no,material_code,uom,created_at")
        .in("grn_no",refSet);

      (gp||[]).forEach((g)=>{
        const rk=`GRN|${g.grn_no}`;
        const mk=`${rk}|${g.material_code}`;
        if(g.uom){
          if(!uomByRef.has(rk)) uomByRef.set(rk,g.uom);
          if(!uomByMat.has(mk)) uomByMat.set(mk,g.uom);
        }
      });
    }

    const matsNeedingAny=[...new Set((itRows||[]).map((r)=>r.material_code).filter(Boolean))];
    if(matsNeedingAny.length){
      const{data:gpAny}=await supabase
        .from("grn_postings")
        .select("material_code,uom,created_at")
        .in("material_code",matsNeedingAny)
        .order("created_at",{ascending:false});

      const seen=new Set();
      (gpAny||[]).forEach((g)=>{
        if(!g.uom||seen.has(g.material_code)) return;
        seen.add(g.material_code);
        uomByMat.set(`ANY|*|${g.material_code}`,g.uom);
      });
    }
  }

  return{uomByLabel,uomByMat,uomByRef};
};

/* ---------- LC Checklist template ---------- */
const LC_POINTS=[
  {title:"Area Access & Status",crit:"Area is secure, \"Cleaned\" status log is posted and valid, and environmental monitoring (if required) is within limits."},
  {title:"Previous Materials Removed",crit:"All containers, samples, and materials from the previous product are removed from all surfaces and stored appropriately."},
  {title:"Equipment & Tools",crit:"All sampling tools (thieves, scoops) and portable equipment (scales) are clean, stored correctly, and are not tagged for quarantine or calibration."},
  {title:"LAF/ISO Hood Work Surface",crit:"Surface is visibly clean, dry, and free of powder residues, stains, and fibres."},
  {title:"Furniture & Surfaces",crit:"Stools, chairs, and transfer hatches are clean, dry, and free of dust, dirt, or stains."},
  {title:"Floor & Waste",crit:"Floor is clean and dry. Waste receptacles are empty, clean, and have fresh liners."},
  {title:"Sampling Tools Ready",crit:"Correct, clean, and released sampling tools are laid out for use."},
  {title:"Sample Containers Ready",crit:"Correct, clean, and labeled sample containers are ready for use."},
  {title:"Documentation Ready",crit:"Correct, blank sampling forms, labels, and logbooks are present and accessible."},
  {title:"Weighing Station Setup",crit:"Balance is calibrated, leveled, tared, and has clean weighing paper or boats."},
  {title:"No Cross-Contamination Risk",crit:"No materials from previous products are present. The area is and organized for the new operation."},
];
const buildLCChecklist=()=>LC_POINTS.map((p)=>({checkpoint:p.title,acceptance:p.crit,ok:true,remarks:""}));

/* ---------- tiny inline modals ---------- */
const ModalShell=({open,title,icon:Icon,onClose,children,footer})=>{
  if(!open) return null;
  return(
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}/>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-[720px] rounded-2xl bg-white shadow-xl border overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <div className="flex items-center gap-2">
              {Icon?<Icon className="w-4 h-4"/>:null}
              <div className="font-semibold">{title}</div>
            </div>
            <button className="p-1 rounded hover:bg-gray-100" onClick={onClose} aria-label="Close">
              <X className="w-4 h-4"/>
            </button>
          </div>
          <div className="px-4 py-3">{children}</div>
          {footer?(
            <div className="px-4 py-3 border-t bg-gray-50">{footer}</div>
          ):null}
        </div>
      </div>
    </div>
  );
};

const InstructionsModal=({open,onClose})=>{
  return(
    <ModalShell
      open={open}
      title="Sampling Line Clearance — Instructions"
      icon={Info}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button className="border rounded px-3 py-1.5" onClick={onClose}>Close</button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="rounded-lg border bg-slate-50 p-3">
          <div className="font-semibold mb-1">Purpose</div>
          <div>
            Confirm the sampling area is clean, ready, and free from cross-contamination risk before sampling begins.
            Record objective checks, remarks, and maintain traceability for GMP evidence.
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div className="rounded-lg border p-3">
            <div className="font-semibold mb-1">Recommended Flow</div>
            <ol className="list-decimal ml-5 space-y-1">
              <li>Select the correct AEC serial.</li>
              <li>Review AEC details and equipment list.</li>
              <li>Record “Verify” (timestamped).</li>
              <li>Complete checklist (OK / remarks).</li>
              <li>Assign AMA (if applicable).</li>
              <li>Submit Line Clearance with e-sign confirmation.</li>
            </ol>
          </div>
          <div className="rounded-lg border p-3">
            <div className="font-semibold mb-1">Good Documentation Practices</div>
            <ul className="list-disc ml-5 space-y-1">
              <li>Enter remarks in real-time (no backfilling).</li>
              <li>Use clear, factual language (what/where/when).</li>
              <li>If something is not OK, note actions taken.</li>
              <li>Your e-sign represents accountability and review.</li>
            </ul>
          </div>
        </div>

        <div className="rounded-lg border p-3">
          <div className="font-semibold mb-1">E-sign Confirmation</div>
          <div>
            On submit, you’ll be asked for <b>initials</b> and <b>full name</b>. This is a GMP-style acknowledgement that:
            you have reviewed the checklist and the area is suitable to proceed.
          </div>
        </div>
      </div>
    </ModalShell>
  );
};

const ESignModal=({open,onClose,onConfirm,actionLabel,contextLines=[]})=>{
  const[initials,setInitials]=useState("");
  const[fullName,setFullName]=useState("");
  const[confirm,setConfirm]=useState(false);

  useEffect(()=>{
    if(!open) return;
    setInitials("");
    setFullName("");
    setConfirm(false);
  },[open]);

  const validInitials=String(initials||"").trim().length>=2;
  const validName=String(fullName||"").trim().length>=3;
  const canGo=validInitials&&validName&&confirm;

  return(
    <ModalShell
      open={open}
      title="GMP e-sign confirmation"
      icon={ShieldCheck}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-gray-600">
            This confirmation will also appear on the Preview/Report.
          </div>
          <div className="flex items-center gap-2">
            <button className="border rounded px-3 py-1.5" onClick={onClose}>Cancel</button>
            <button
              className={cls("rounded px-3 py-1.5 text-white",canGo?"bg-indigo-600 hover:bg-indigo-700":"bg-indigo-300 cursor-not-allowed")}
              onClick={()=>{
                if(!canGo) return;
                onConfirm({
                  initials:String(initials||"").trim(),
                  full_name:String(fullName||"").trim(),
                  confirmed_at:new Date().toISOString(),
                  action:actionLabel||"Confirm"
                });
              }}
              disabled={!canGo}
            >
              Confirm & Continue
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        {!!contextLines?.length&&(
          <div className="rounded-lg border bg-slate-50 p-3">
            <div className="font-semibold mb-1">You are confirming</div>
            <ul className="list-disc ml-5 space-y-1">
              {contextLines.map((t,i)=>(<li key={i}>{t}</li>))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold">Initials</span>
            <input
              className="border rounded px-3 py-2"
              value={initials}
              onChange={(e)=>setInitials(e.target.value)}
              placeholder="e.g., GS"
            />
            <span className="text-[11px] text-gray-600">At least 2 characters.</span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold">Full name</span>
            <input
              className="border rounded px-3 py-2"
              value={fullName}
              onChange={(e)=>setFullName(e.target.value)}
              placeholder="Your name"
            />
            <span className="text-[11px] text-gray-600">Enter your full name for traceability.</span>
          </label>
        </div>

        <label className="inline-flex items-start gap-2 select-none">
          <input type="checkbox" className="mt-1" checked={confirm} onChange={(e)=>setConfirm(e.target.checked)}/>
          <span>
            I confirm the area is suitable to proceed, and I have reviewed the checklist entries and remarks.
          </span>
        </label>
      </div>
    </ModalShell>
  );
};

/* ---------- Header ---------- */
const Header=({onRefresh,onHelp})=>(
  <div className="rounded-2xl overflow-hidden mb-4 print:hidden">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
          Quality Control • Sampling Line Clearance
        </h1>

        <div className="flex items-center gap-2">
          <button onClick={onHelp} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <Info className="w-4 h-4 mr-1"/> Instructions
          </button>

          <button onClick={onRefresh} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <RefreshCw className="w-4 h-4 mr-1" /> Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="quality-control"
            stepId="sampling-line-clearance"
            className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
          />
        </div>
      </div>
    </div>
  </div>
);

const SamplingLineClearance=()=>{
  const {session}=useAuth()||{};
  const email=session?.user?.email||"-";

  /* ---------- instruction modal (once per browser) ---------- */
  const[showHelp,setShowHelp]=useState(false);
  useEffect(()=>{
    try{
      const k="dx_slc_help_seen";
      const seen=localStorage.getItem(k)==="1";
      if(!seen){
        setShowHelp(true);
        localStorage.setItem(k,"1");
      }
    }catch(_){}
  },[]);

  /* ---------- e-sign state (for submit) ---------- */
  const[showEsign,setShowEsign]=useState(false);
  const[lcEsign,setLcEsign]=useState(null);

  /* ---------- UOM map ---------- */
  const[uomMap,setUomMap]=useState(new Map());
  useEffect(()=>{(async()=>setUomMap(await loadUomMapFromCandidates()))();},[]);

  /* ---------- lookups ---------- */
  const[lookupRows,setLookupRows]=useState([]);
  const[loadingLookup,setLoadingLookup]=useState(false);

  const loadLookup=async()=>{
    setLoadingLookup(true);
    const{data,error}=await supabase
      .from("vw_equipment_lookup")
      .select("equipment_uid,equipment_name,area_uid,area_name,department_uid,department_name,subplant_uid,subplant_name,plant_uid,plant_name");
    setLoadingLookup(false);
    if(error){toast.error(error.message);return;}
    setLookupRows(data||[]);
  };
  useEffect(()=>{loadLookup();},[]);

  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||"-";
  const equipName=(uid)=>lookupRows.find((r)=>r.equipment_uid===uid)?.equipment_name||uid||"-";

  /* ---------- choose AEC (serial) ---------- */
  const[aecOptions,setAecOptions]=useState([]);
  const[selectedSerial,setSelectedSerial]=useState("");
  const[baseRun,setBaseRun]=useState(null);
  const[siblings,setSiblings]=useState([]);

  const loadAecOptions=async()=>{
    try{
      const{data:aecRaw,error:aErr}=await supabase
        .from("qc_area_equipment_cleaning")
        .select("id,run_uid,run_code,serial_code,area_uid,type_of_cleaning,created_at,status,line_clearance_required")
        .not("serial_code","is",null)
        .order("created_at",{ascending:false})
        .limit(800);
      if(aErr) throw aErr;

      const distinct=uniqBy((aecRaw||[]).filter((x)=>x.serial_code),"serial_code");

      const{data:slcRows,error:sErr}=await supabase
        .from("qc_sampling_line_clearance")
        .select("serial_code,status");
      if(sErr) throw sErr;

      const hideSerials=new Set(
        (slcRows||[])
          .filter((r)=>["COMPLETED","CANCELLED"].includes(r.status))
          .map((r)=>r.serial_code)
      );

      const filtered=distinct.filter((o)=>{
        if(!o.serial_code) return false;
        if(hideSerials.has(o.serial_code)) return false;
        if(o.status==="CHECKED"&&o.line_clearance_required===false) return false;
        return true;
      });

      setAecOptions(filtered);
    }catch(e){
      toast.error(e.message||"Failed to load AEC options");
      setAecOptions([]);
    }
  };
  useEffect(()=>{loadAecOptions();},[]);

  const loadAecDetails=async(serial)=>{
    if(!serial){setBaseRun(null);setSiblings([]);return;}
    const{data,error}=await supabase
      .from("qc_area_equipment_cleaning")
      .select("*")
      .eq("serial_code",serial)
      .order("created_at",{ascending:true});
    if(error){toast.error(error.message);return;}
    const rows=data||[];
    setSiblings(rows);
    setBaseRun(rows[rows.length-1]||null);
  };
  useEffect(()=>{loadAecDetails(selectedSerial);},[selectedSerial]);

  /* ---------- SLC persisted record ---------- */
  const[slcPersist,setSlcPersist]=useState(null);
  const loadSLC=async(serial)=>{
    if(!serial){setSlcPersist(null);return;}
    const{data,error}=await supabase
      .from("qc_sampling_line_clearance")
      .select("*")
      .eq("serial_code",serial)
      .maybeSingle();
    if(!error) setSlcPersist(data||null);
  };
  useEffect(()=>{if(selectedSerial) loadSLC(selectedSerial);},[selectedSerial]);

  /* ---------- verification + LC checklist ---------- */
  const[verifiedBy,setVerifiedBy]=useState("");
  const[verifiedAt,setVerifiedAt]=useState(null);
  const[lcRows,setLcRows]=useState(buildLCChecklist());

  useEffect(()=>{
    if(!baseRun?.serial_code) return;
    (async()=>{
      const{data}=await supabase
        .from("qc_sampling_line_clearance")
        .select("*")
        .eq("serial_code",baseRun.serial_code)
        .maybeSingle();
      if(data){
        setVerifiedBy(data.verified_by||email);
        setVerifiedAt(data.verified_at||null);
        setLcRows(Array.isArray(data.checklist)&&data.checklist.length?data.checklist:buildLCChecklist());

        // pull persisted e-sign if it exists (safe)
        const persistedEsign=data?.esign||data?.lc_esign||null;
        if(persistedEsign&&typeof persistedEsign==="object"){
          setLcEsign({
            initials:persistedEsign.initials||persistedEsign.lc_initials||"",
            full_name:persistedEsign.full_name||persistedEsign.lc_full_name||"",
            confirmed_at:persistedEsign.confirmed_at||persistedEsign.lc_confirmed_at||null,
            action:persistedEsign.action||"Submit Line Clearance",
          });
        }else{
          setLcEsign(null);
        }
      }else{
        setVerifiedBy("");
        setVerifiedAt(null);
        setLcRows(buildLCChecklist());
        setLcEsign(null);
      }
    })();
  },[baseRun?.serial_code]); // eslint-disable-line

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
        status:"VERIFICATION_STARTED",
      };
      const{error}=await supabase
        .from("qc_sampling_line_clearance")
        .upsert(payload,{onConflict:"serial_code"});
      if(error) throw error;
      await loadSLC(baseRun.serial_code);
      toast.success("Verification recorded.");
    }catch(e){toast.error(e.message||"Failed to record verification");}
  };

  const buildSubmitContext=useMemo(()=>{
    if(!baseRun) return[];
    const notOk=lcRows.filter((r)=>r&&r.ok===false);
    return[
      `AEC: ${baseRun.serial_code}`,
      `Area: ${areaName(baseRun.area_uid)}`,
      `Equipment: ${siblings.map((s)=>equipName(s.equipment_uid)).join(", ")||"-"}`,
      notOk.length?`Checklist: ${notOk.length} item(s) marked NOT OK (please review remarks)`:"Checklist: all items marked OK"
    ];
  },[baseRun,lcRows,siblings,lookupRows]); // eslint-disable-line

  const submitLCInternal=async(esign)=>{
    if(!baseRun) return;

    try{
      // basic guard (soft) – allow submit but nudge if any NOT OK
      const notOk=lcRows.filter((r)=>r&&r.ok===false);
      if(notOk.length){
        toast("Note: Some checklist items are NOT OK. Ensure remarks/actions are recorded.",{icon:"⚠️"});
      }

      const basePayload={
        serial_code:baseRun.serial_code,
        cleaning_id:baseRun.id,
        area_uid:baseRun.area_uid,
        verified_by:verifiedBy||email,
        verified_at:verifiedAt||new Date().toISOString(),
        checklist:lcRows,
        status:"COMPLETED",
      };

      // attempt to persist e-sign (safe fallback if columns don't exist)
      const payloadWithEsign={
        ...basePayload,
        esign:{
          initials:esign?.initials||"",
          full_name:esign?.full_name||"",
          confirmed_at:esign?.confirmed_at||new Date().toISOString(),
          action:esign?.action||"Submit Line Clearance"
        }
      };

      let insErr=null;

      // 1) try with esign
      {
        const{error}=await supabase
          .from("qc_sampling_line_clearance")
          .upsert(payloadWithEsign,{onConflict:"serial_code"});
        insErr=error||null;
      }

      // 2) fallback without esign if schema rejects it
      if(insErr){
        const msg=String(insErr.message||"").toLowerCase();
        const likelySchema=msg.includes("column")||msg.includes("schema")||msg.includes("does not exist")||msg.includes("json");
        if(likelySchema){
          const{error}=await supabase
            .from("qc_sampling_line_clearance")
            .upsert(basePayload,{onConflict:"serial_code"});
          if(error) throw error;
        }else{
          throw insErr;
        }
      }

      const{error:updErr}=await supabase
        .from("qc_area_equipment_cleaning")
        .update({line_clearance_required:false,status:"CHECKED"})
        .eq("serial_code",baseRun.serial_code);
      if(updErr) throw updErr;

      await loadAecDetails(baseRun.serial_code);
      await loadSLC(baseRun.serial_code);
      await loadLCRecords();
      await loadAecOptions();
      toast.success("Line Clearance submitted and AEC marked CHECKED.");
      setTab("report");
    }catch(e){
      toast.error(e.message||"Submit failed");
    }
  };

  const submitLC=async()=>{
    if(!baseRun) return;
    setShowEsign(true);
  };

  const startRecleaning=async()=>{
    if(!baseRun) return;
    try{
      const{error:updErr}=await supabase
        .from("qc_area_equipment_cleaning")
        .update({status:"RE_CLEANING",remarks:"Marked for Re-Cleaning via Line Clearance"})
        .eq("serial_code",baseRun.serial_code);
      if(updErr) throw updErr;

      const newRows=siblings.map((s)=>({
        type_of_cleaning:s.type_of_cleaning,
        plant_uid:s.plant_uid,subplant_uid:s.subplant_uid,
        department_uid:s.department_uid,area_uid:s.area_uid,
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
        const{error:insErr}=await supabase.from("qc_area_equipment_cleaning").insert(newRows,{returning:"minimal"});
        if(insErr) throw insErr;
      }
      toast.success("Re-Cleaning started for the AEC.");
      await loadAecDetails(baseRun.serial_code);
      await loadAecOptions();
    }catch(e){toast.error(e.message||"Failed to start re-cleaning");}
  };

  const cancelProcess=async()=>{
    if(!baseRun) return;
    if(!window.confirm("Cancel the process for this AEC? This will mark all related records as CANCELLED and release AMA links.")) return;
    try{
      const{error}=await supabase
        .from("qc_area_equipment_cleaning")
        .update({status:"CANCELLED",remarks:"Cancelled via Line Clearance"})
        .eq("serial_code",baseRun.serial_code);
      if(error) throw error;

      await supabase.from("qc_sampling_line_clearance").upsert({
        serial_code:baseRun.serial_code,
        cleaning_id:baseRun.id,
        area_uid:baseRun.area_uid,
        verified_by:email,
        verified_at:new Date().toISOString(),
        checklist:lcRows,
        status:"CANCELLED"
      },{onConflict:"serial_code"});

      await supabase.from("qc_cleaning_ama_link").delete().eq("serial_code",baseRun.serial_code);

      toast.success("Process cancelled and AMA released.");
      await loadAecDetails(baseRun.serial_code);
      await loadAecOptions();
      await loadSLC(baseRun.serial_code);
      await loadAMAForArea(baseRun.area_uid);
      await loadLinkedAma(baseRun.serial_code);
    }catch(e){toast.error(e.message||"Cancel failed");}
  };

  /* ---------- AMA selection logic ---------- */
  const[amaRows,setAmaRows]=useState([]);
  const[picked,setPicked]=useState({});
  const[linkedAma,setLinkedAma]=useState([]);
  const[showAmaDebug,setShowAmaDebug]=useState(false);

  const togglePick=(ama_no)=>setPicked((p)=>({...p,[ama_no]:!p[ama_no]}));

  const loadLinkedAma=async(serial)=>{
    setLinkedAma([]);
    if(!serial) return;
    const{data,error}=await supabase.from("qc_cleaning_ama_link").select("ama_no").eq("serial_code",serial);
    if(!error) setLinkedAma((data||[]).map((x)=>x.ama_no));
  };

  const loadAMAForArea=async(area_uid)=>{
    setAmaRows([]);
    if(!area_uid) return;

    try{
      // ASSIGNED AMA headers (only those available for selection in this area)
      const{data:hdr,error:hdrErr}=await supabase
        .from("qc_area_assignment")
        .select("assignment_uid,ama_no,ref_type,ref_no,area_uid,status")
        .eq("area_uid",area_uid)
        .eq("status","ASSIGNED");
      if(hdrErr) throw hdrErr;
      if(!hdr?.length){setAmaRows([]);return;}

      // Items (include label_uid for exact UOM mapping)
      const uids=hdr.map((h)=>h.assignment_uid);
      const{data:it,error:itErr}=await supabase
        .from("qc_area_assignment_items")
        .select("assignment_uid,material_code,qty_to_sample,label_uid")
        .in("assignment_uid",uids);
      if(itErr) throw itErr;

      // ===== UOM fallbacks start =====
      const labelUids=[...new Set((it||[]).map((r)=>r.label_uid).filter(Boolean))];
      const uomByLabel=new Map();
      if(labelUids.length){
        const{data:vByLabel}=await supabase
          .from("vw_qc_assignment_materials")
          .select("label_uid,uom")
          .in("label_uid",labelUids);
        (vByLabel||[]).forEach((v)=>{
          if(v.label_uid&&v.uom) uomByLabel.set(v.label_uid,v.uom);
        });

        const missingLbl=labelUids.filter((uid)=>!uomByLabel.has(uid));
        if(missingLbl.length){
          const{data:lpUom}=await supabase
            .from("label_prints")
            .select("uid,uom")
            .in("uid",missingLbl);
          (lpUom||[]).forEach((r)=>{
            if(r.uid&&r.uom) uomByLabel.set(r.uid,r.uom);
          });
        }
      }

      const uniquePairs=uniqByKeyFn(hdr,(h)=>`${h.ref_type}|${h.ref_no}`);
      const refNos=[...new Set(uniquePairs.map((p)=>p.ref_no))];

      const uomByMat=new Map();
      const uomByRef=new Map();
      if(refNos.length){
        const{data:vrows}=await supabase
          .from("vw_qc_assignment_materials")
          .select("ref_type,ref_no,material_code,uom")
          .in("ref_no",refNos);

        (vrows||[]).forEach((r)=>{
          const rk=`${r.ref_type}|${r.ref_no}`;
          const mk=`${rk}|${r.material_code}`;
          if(r.uom){
            if(!uomByRef.has(rk)) uomByRef.set(rk,r.uom);
            uomByMat.set(mk,r.uom);
          }
        });

        const needGrn=(it||[])
          .map((r)=>({ref_no:(hdr.find((h)=>h.assignment_uid===r.assignment_uid)||{})?.ref_no,material_code:r.material_code}))
          .filter((x)=>x.ref_no&&x.material_code)
          .filter((x)=>!uomByMat.has(`GRN|${x.ref_no}|${x.material_code}`));

        const uniqNeedGrn=uniqByKeyFn(needGrn,(x)=>`${x.ref_no}|${x.material_code}`);
        if(uniqNeedGrn.length){
          const refSet=[...new Set(uniqNeedGrn.map((x)=>x.ref_no))];
          const{data:gp}=await supabase
            .from("grn_postings")
            .select("grn_no,material_code,uom,created_at")
            .in("grn_no",refSet);
          (gp||[]).forEach((g)=>{
            const rk=`GRN|${g.grn_no}`;
            const mk=`${rk}|${g.material_code}`;
            if(g.uom){
              if(!uomByRef.has(rk)) uomByRef.set(rk,g.uom);
              if(!uomByMat.has(mk)) uomByMat.set(mk,g.uom);
            }
          });
        }

        const matsNeedingAny=[...new Set(
          (it||[])
            .map((r)=>r.material_code)
            .filter((mc)=>![...uomByMat.keys()].some((k)=>k.endsWith(`|${mc}`)))
        )];
        if(matsNeedingAny.length){
          const{data:gpAny}=await supabase
            .from("grn_postings")
            .select("material_code,uom,created_at")
            .in("material_code",matsNeedingAny)
            .order("created_at",{ascending:false});
          const seen=new Set();
          (gpAny||[]).forEach((g)=>{
            if(!g.uom||seen.has(g.material_code)) return;
            seen.add(g.material_code);
            uomByMat.set(`ANY|*|${g.material_code}`,g.uom);
          });
        }
      }
      // ===== UOM fallbacks end =====

      // ✅ USED AMA logic (ONLY block if still ASSIGNED in qc_area_assignment)
      const{data:used,error:usedErr}=await supabase
        .from("qc_cleaning_ama_link")
        .select("ama_no,serial_code");
      if(usedErr) throw usedErr;

      const usedAmaNos=(used||[]).map((x)=>x.ama_no).filter(Boolean);

      let usedMap=new Map();
      if(usedAmaNos.length){
        const{data:usedHdr,error:usedHdrErr}=await supabase
          .from("qc_area_assignment")
          .select("ama_no,status")
          .in("ama_no",usedAmaNos);
        if(usedHdrErr) throw usedHdrErr;

        const activeUsed=new Set(
          (usedHdr||[])
            .filter((x)=>String(x.status||"").toUpperCase()==="ASSIGNED")
            .map((x)=>x.ama_no)
        );

        usedMap=new Map(
          (used||[])
            .filter((x)=>activeUsed.has(x.ama_no))
            .map((x)=>[x.ama_no,x.serial_code])
        );
      }

      const itByUid=(it||[]).reduce((m,r)=>{
        const prev=m.get(r.assignment_uid)||{qty:0,mat:r.material_code||"-",firstLabelUid:r.label_uid||null};
        m.set(r.assignment_uid,{
          qty:prev.qty+Number(r.qty_to_sample||0),
          mat:prev.mat||r.material_code||"-",
          firstLabelUid:prev.firstLabelUid||r.label_uid||null
        });
        return m;
      },new Map());

      const rows=hdr.map((h)=>{
        const agg=itByUid.get(h.assignment_uid)||{qty:0,mat:"-",firstLabelUid:null};
        const keyRef=`${h.ref_type}|${h.ref_no}`;
        const keyMat=`${keyRef}|${agg.mat}`;
        const u=
          (agg.firstLabelUid?uomByLabel.get(agg.firstLabelUid):null)||
          uomByMat.get(keyMat)||
          uomByRef.get(keyRef)||
          uomByMat.get(`ANY|*|${agg.mat}`)||
          "-";

        const linkedTo=usedMap.get(h.ama_no)||"";
        const disabled=!!linkedTo&&linkedTo!==baseRun?.serial_code;

        return{
          ama_no:h.ama_no,
          ref_type:h.ref_type,
          ref_no:h.ref_no,
          area_uid:h.area_uid,
          material_name:agg.mat,
          qty:agg.qty,
          uom:normalizeUom(u,uomMap),
          disabled,
          disabled_reason:disabled?`Already linked to ${linkedTo}`:""
        };
      }).sort((a,b)=>a.ama_no.localeCompare(b.ama_no));

      setAmaRows(rows);
    }catch(e){
      toast.error(e.message||"Failed to load AMA list");
      setAmaRows([]);
    }
  };

  const assignPickedAMA=async()=>{
    if(!baseRun) return;
    const chosen=Object.keys(picked).filter((k)=>picked[k]);
    if(!chosen.length){toast.error("Pick at least one AMA.");return;}

    try{
      if(!baseRun.run_uid||!baseRun.equipment_uid){
        toast.error("AEC row is missing run metadata. Start AEC using latest AreaEquipmentCleaning (with run_uid/run_code).");
        return;
      }

      const rows=chosen.map((ama_no)=>({
        run_uid:baseRun.run_uid,
        run_code:baseRun.run_code||null,
        serial_code:baseRun.serial_code,
        equipment_uid:baseRun.equipment_uid,
        ama_no,
        area_uid:baseRun.area_uid,
        created_by:email,
        assigned_at:new Date().toISOString()
      }));

      const{error}=await supabase.from("qc_cleaning_ama_link").insert(rows,{returning:"minimal"});
      if(error) throw error;

      toast.success(`Assigned ${chosen.length} AMA to AEC.`);
      setPicked({});
      await loadLinkedAma(baseRun.serial_code);
      await loadAMAForArea(baseRun.area_uid);
    }catch(e){toast.error(e.message||"AMA assign failed");}
  };

  useEffect(()=>{
    setPicked({});
    if(baseRun){
      loadAMAForArea(baseRun.area_uid);
      loadLinkedAma(baseRun.serial_code);
    }
  },[baseRun?.id]); // eslint-disable-line

  useEffect(()=>{
    if(baseRun?.area_uid) loadAMAForArea(baseRun.area_uid);
  },[uomMap]); // eslint-disable-line

  /* ---------- LC records preview ---------- */
  const[records,setRecords]=useState([]);
  const[loadingRec,setLoadingRec]=useState(false);

  const loadLCRecords=async()=>{
    setLoadingRec(true);
    const{data,error}=await supabase
      .from("qc_sampling_line_clearance")
      .select("*")
      .order("verified_at",{ascending:false})
      .limit(200);
    setLoadingRec(false);
    if(error){toast.error(error.message);return;}
    setRecords(data||[]);
  };
  useEffect(()=>{loadLCRecords();},[]);

  /* ---------- tabs ---------- */
  const[tab,setTab]=useState("manage");
  const printRef=useRef(null);

  /* ---------- components ---------- */
  const ManagePanel=()=>(
    <div className="space-y-4">
      {/* AEC chooser */}
      <div className="border rounded-lg p-3">
        <div className="flex items-center gap-2 mb-2">
          <ClipboardList className="w-4 h-4" />
          <div className="font-semibold">Select AEC (Area ↔ Equipment Cleaning)</div>
          <button
            className="ml-2 border rounded px-2 py-1 text-xs inline-flex items-center gap-1"
            onClick={async()=>{
              await loadAecOptions();
              if(baseRun) await loadAecDetails(baseRun.serial_code);
              toast.success("Refreshed");
            }}
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">
            <div className="text-xs font-semibold mb-1">AEC Serial</div>
            <select className="border rounded px-3 py-2 w-full" value={selectedSerial} onChange={(e)=>setSelectedSerial(e.target.value)}>
              <option value="">— Pick AEC —</option>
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
            <div className="flex items-center gap-2 mb-1">
              <BadgeCheck className="w-4 h-4" />
              <div className="font-semibold">AEC Details</div>
              <span className={cls("text-xs px-2 py-0.5 rounded ml-2",STATUS_COLORS[baseRun.status]||"bg-gray-100")}>{baseRun.status}</span>
              {baseRun.line_clearance_required&&baseRun.status==="SUBMITTED"&&(
                <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-purple-100 text-purple-800">Pending LC</span>
              )}
            </div>

            <div className="text-sm">
              <div><b>Area:</b> {areaName(baseRun.area_uid)}</div>
              <div className="mt-1"><b>Equipment (in this AEC):</b> {siblings.map((s)=>equipName(s.equipment_uid)).join(", ")}</div>
              <div className="mt-1"><b>Type:</b> {baseRun.type_of_cleaning}</div>
              <div className="mt-1"><b>Start:</b> {fmtDT(baseRun.started_at)} ({baseRun.started_by||"-"})</div>
              <div className="mt-1"><b>Cleaned:</b> {fmtDT(baseRun.stopped_at)} ({baseRun.cleaned_by||"-"})</div>
              <div className="mt-1"><b>Checked:</b> {fmtDT(baseRun.checked_at)} ({baseRun.checked_by||"-"})</div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-emerald-600 text-white" onClick={recordVerification}>
                <ShieldCheck className="w-4 h-4" /> Verify (record)
              </button>
              <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded border" onClick={startRecleaning}>
                <RotateCw className="w-4 h-4" /> Start Re-Cleaning (same AEC)
              </button>
              <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded border" onClick={cancelProcess}>
                <Trash2 className="w-4 h-4" /> Cancel Process
              </button>
            </div>
          </div>
        )}
      </div>

      {!!baseRun&&(
        <div className="space-y-4">
          {/* LC checklist */}
          <div className="border rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <Lock className="w-4 h-4" />
              <div className="font-semibold">Line Clearance Checklist</div>
              {!!lcEsign?.initials&&(
                <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                  e-signed: {lcEsign.initials} • {lcEsign.full_name||"-"} • {fmtDT(lcEsign.confirmed_at)}
                </span>
              )}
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
                        <input
                          type="checkbox"
                          checked={!!r.ok}
                          onChange={()=>{
                            const next=[...lcRows];
                            next[i]={...next[i],ok:!r.ok};
                            setLcRows(next);
                          }}
                        />
                      </td>
                      <td className="border p-2">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          value={r.remarks||""}
                          onChange={(e)=>{
                            const next=[...lcRows];
                            next[i]={...next[i],remarks:e.target.value};
                            setLcRows(next);
                          }}
                          placeholder="Optional notes"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="text-xs text-gray-600">
                Submit requires a GMP-style e-sign (initials + full name).
              </div>
              <button className="inline-flex items-center gap-2 px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700" onClick={submitLC}>
                <Send className="w-4 h-4" /> Submit Line Clearance
              </button>
            </div>
          </div>

          {/* AMA selection */}
          <div className="border rounded-lg p-3">
            <div className="flex items-center gap-2 mb-2">
              <Unlock className="w-4 h-4" />
              <div className="font-semibold">Select AMA No. (Inspection Lot / A.R. No.)</div>

              <button
                className="ml-2 border rounded px-2 py-1 text-xs inline-flex items-center gap-1"
                onClick={async()=>{
                  await loadAMAForArea(baseRun.area_uid);
                  await loadLinkedAma(baseRun.serial_code);
                  toast.success("AMA list refreshed");
                }}
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            {(()=>{
              const availableRows=amaRows.filter((r)=>{
                const already=linkedAma.includes(r.ama_no);
                const disabled=!!r.disabled||already;
                return !disabled;
              });

              const linkedOrUnavailable=amaRows.filter((r)=>{
                const already=linkedAma.includes(r.ama_no);
                const disabled=!!r.disabled||already;
                return disabled;
              });

              return(
                <>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="text-xs text-gray-600">
                      Showing <b>{availableRows.length}</b> available AMA for this Area.
                      {linkedOrUnavailable.length>0&&(
                        <span className="ml-2 text-gray-500">({linkedOrUnavailable.length} linked/unavailable hidden)</span>
                      )}
                    </div>

                    <label className="text-xs inline-flex items-center gap-2 select-none">
                      <input type="checkbox" checked={!!showAmaDebug} onChange={(e)=>setShowAmaDebug(e.target.checked)} />
                      Show linked/unavailable
                    </label>
                  </div>

                  <div className="overflow-auto">
                    <table className="min-w-[880px] w-full border rounded">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="border p-2">Pick</th>
                          <th className="border p-2">AMA No.</th>
                          <th className="border p-2">Ref Type</th>
                          <th className="border p-2">Ref No.</th>
                          <th className="border p-2">Material</th>
                          <th className="border p-2">Qty</th>
                          <th className="border p-2">UOM</th>
                        </tr>
                      </thead>

                      <tbody>
                        {availableRows.map((r,idx)=>(
                          <tr key={`ok-${idx}`}>
                            <td className="border p-2 text-center">
                              <input type="checkbox" checked={!!picked[r.ama_no]} onChange={()=>togglePick(r.ama_no)} />
                            </td>
                            <td className="border p-2 font-mono">{r.ama_no}</td>
                            <td className="border p-2">{r.ref_type}</td>
                            <td className="border p-2">{r.ref_no}</td>
                            <td className="border p-2">{r.material_name}</td>
                            <td className="border p-2">{qty3(r.qty)}</td>
                            <td className="border p-2">{r.uom||"-"}</td>
                          </tr>
                        ))}

                        {availableRows.length===0&&(
                          <tr>
                            <td colSpan={7} className="text-center p-3 text-gray-500">
                              No AMA available for this Area (all assigned AMAs are already linked/used, or none are ASSIGNED).
                            </td>
                          </tr>
                        )}

                        {!!showAmaDebug&&linkedOrUnavailable.map((r,idx)=>{
                          const already=linkedAma.includes(r.ama_no);
                          const disabled=!!r.disabled||already;
                          const reason=already
                            ?"Already linked to this AEC"
                            :(r.disabled_reason||"Already linked to another AEC / used");

                          return(
                            <tr key={`dbg-${idx}`} className={disabled?"opacity-60":""}>
                              <td className="border p-2 text-center">
                                <input type="checkbox" disabled checked={false} readOnly />
                              </td>
                              <td className="border p-2 font-mono">
                                {r.ama_no}
                                <div className="text-[10px] text-gray-600 mt-1">{reason}</div>
                              </td>
                              <td className="border p-2">{r.ref_type}</td>
                              <td className="border p-2">{r.ref_no}</td>
                              <td className="border p-2">{r.material_name}</td>
                              <td className="border p-2">{qty3(r.qty)}</td>
                              <td className="border p-2">{r.uom||"-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-3">
                    <button
                      className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                      onClick={assignPickedAMA}
                      disabled={availableRows.length===0}
                    >
                      <Send className="w-4 h-4" /> Assign Picked AMA to AEC
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );

  const PreviewPanel=()=>(
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Search className="w-4 h-4" />
        <div className="text-sm text-gray-600">Completed Line Clearance records</div>
        <button className="border rounded px-3 py-2 text-sm" onClick={loadLCRecords} disabled={loadingRec}>
          {loadingRec?"Loading…":"Refresh"}
        </button>
      </div>

      <div className="overflow-auto">
        <table className="min-w-[1000px] w-full border rounded">
          <thead className="bg-gray-50">
            <tr>
              <th className="border p-2">AEC Serial</th>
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
                <td className="border p-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-gray-100">{r.status}</span>
                </td>
                <td className="border p-2">
                  <button
                    className="text-blue-600 inline-flex items-center gap-1"
                    onClick={async()=>{
                      setSelectedSerial(r.serial_code);
                      await loadAecDetails(r.serial_code);
                      await loadSLC(r.serial_code);
                      setTab("report");
                      window.scrollTo({top:0,behavior:"smooth"});
                    }}
                  >
                    <Eye className="w-4 h-4" /> Open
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

  const ReportPanel=()=>{
    const onPrint=()=>window.print();
    const lc=(slcPersist&&Array.isArray(slcPersist.checklist))?slcPersist.checklist:lcRows;

    // best-effort: read persisted e-sign if present; otherwise show current state
    const persistedEsign=slcPersist?.esign||slcPersist?.lc_esign||null;
    const es=(()=>{
      if(persistedEsign&&typeof persistedEsign==="object"){
        return{
          initials:persistedEsign.initials||persistedEsign.lc_initials||"",
          full_name:persistedEsign.full_name||persistedEsign.lc_full_name||"",
          confirmed_at:persistedEsign.confirmed_at||persistedEsign.lc_confirmed_at||null,
          action:persistedEsign.action||"Submit Line Clearance"
        };
      }
      return lcEsign;
    })();

    return(
      <div ref={printRef} className="print-sheet hf-on bg-white text-black">
        <style>{`
  :root{--pad:6mm;}
  :root{--hf-top:12mm;--hf-side:10mm;--hf-bot:12mm;}
  @page{size:210mm 297mm;margin:0;}
  @media print{
    html,body{margin:0!important;padding:0!important;}
    body *{visibility:hidden!important;}
    .print-sheet,.print-sheet *{visibility:visible!important;}
    .print-sheet{
      position:static!important;
      box-sizing:border-box;
      width:210mm;
      min-height:297mm;
      padding:var(--pad);
      margin:0 auto!important;
      -webkit-print-color-adjust:exact;
      print-color-adjust:exact;
    }
    .print-sheet.hf-on{
      width:calc(210mm - (2 * var(--hf-side)));
      min-height:calc(297mm - (var(--hf-top) + var(--hf-bot)));
      padding:4mm;
      margin:var(--hf-top) auto var(--hf-bot) auto!important;
    }
    thead{display:table-header-group;}
    tfoot{display:table-footer-group;}
    .report-section,tr{break-inside:avoid;page-break-inside:avoid;}
    .print-hide{display:none!important;}
  }
  .print-sheet{box-sizing:border-box;width:210mm;min-height:297mm;padding:var(--pad);margin:0 auto;background:#fff;color:#000;}
  .report-table{width:100%;table-layout:fixed;border-collapse:collapse;}
  .report-table th,.report-table td{border:0.25mm solid #111;padding:2.2mm 2mm;font-size:10.5pt;word-break:break-word;vertical-align:top;}
  .report-section{border:0.25mm solid #111;border-radius:2mm;margin-bottom:4mm;overflow:hidden;}
  .report-section-header{background:#f7f7f7;font-weight:600;padding:2.4mm 3mm;border-bottom:0.25mm solid #111;}
  .report-row{padding:3mm;}
`}</style>

        <div className="flex items-center justify-between mb-4 print-hide">
          <div className="flex items-center gap-3">
            <img src={logo} alt="logo" className="h-10 w-auto" />
            <div className="text-lg font-semibold">DigitizerX Pharmaceuticals</div>
          </div>
          <button onClick={onPrint} className="inline-flex items-center gap-2 border rounded px-3 py-1.5">
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>

        <h2 className="text-base font-semibold mb-2">Sampling Line Clearance Report</h2>

        <div className="report-section">
          <div className="report-row border-b border-black/90">
            <span className="font-medium">AEC:</span>&nbsp;
            <span className="font-mono">{baseRun?.serial_code||"-"}</span>
          </div>
          <div className="report-row text-sm space-y-1">
            <div><b>Area:</b> {areaName(baseRun?.area_uid)}</div>
            <div><b>Equipment (all in AEC):</b> {siblings.map((s)=>equipName(s.equipment_uid)).join(", ")}</div>
            <div><b>Type:</b> {baseRun?.type_of_cleaning||"-"}</div>
            <div><b>Verified By:</b> {(slcPersist?.verified_by||verifiedBy||email)} &nbsp; <b>At:</b> {fmtDT(slcPersist?.verified_at||verifiedAt)}</div>

            <div className="mt-1">
              <b>Line Clearance e-sign:</b>{" "}
              {es?.initials?(
                <>
                  {es.initials} • {es.full_name||"-"} • {fmtDT(es.confirmed_at)}{" "}
                  {es.action?`(${es.action})`:null}
                </>
              ):(
                <span>-</span>
              )}
            </div>
          </div>
        </div>

        <div className="report-section">
          <div className="report-section-header">Line Clearance Checklist</div>
          <table className="report-table">
            <thead>
              <tr>
                <th className="text-left w-[32%]">Checkpoint</th>
                <th className="text-left">Acceptance Criteria</th>
                <th className="text-center w-[10%]">OK</th>
                <th className="text-left w-[26%]">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {lc.map((r,i)=>(
                <tr key={i}>
                  <td>{r.checkpoint}</td>
                  <td>{r.acceptance}</td>
                  <td className="text-center">{r.ok?"✓":"✖"}</td>
                  <td>{r.remarks||""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="report-section">
          <div className="report-section-header">Assigned AMA (if any)</div>
          <AssignedAMA serial={baseRun?.serial_code} uomMap={uomMap} />
        </div>

        <div className="text-xs text-gray-600">
          Flow: Verify → Line Clearance checklist → Assign AMA → Submit (AEC set to CHECKED).
        </div>
      </div>
    );
  };

  /* ---------- small AMA list used in report ---------- */
  const AssignedAMA=({serial,uomMap})=>{
    const[rows,setRows]=useState([]);

    useEffect(()=>{
      (async()=>{
        try{
          if(!serial){setRows([]);return;}

          const{data:links,error:linkErr}=await supabase
            .from("qc_cleaning_ama_link")
            .select("ama_no")
            .eq("serial_code",serial);

          if(linkErr) throw linkErr;

          const amaNos=(links||[]).map((x)=>x.ama_no).filter(Boolean);
          if(!amaNos.length){setRows([]);return;}

          const{data:hdr,error:hdrErr}=await supabase
            .from("qc_area_assignment")
            .select("assignment_uid,ama_no,ref_type,ref_no,area_uid")
            .in("ama_no",amaNos);

          if(hdrErr) throw hdrErr;

          const assignmentUids=(hdr||[]).map((h)=>h.assignment_uid).filter(Boolean);
          const{data:it,error:itErr}=await supabase
            .from("qc_area_assignment_items")
            .select("assignment_uid,material_code,qty_to_sample,label_uid")
            .in("assignment_uid",assignmentUids);

          if(itErr) throw itErr;

          const agg=new Map();
          (it||[]).forEach((r)=>{
            const prev=agg.get(r.assignment_uid)||{qty:0,mat:r.material_code||"-",firstLabelUid:r.label_uid||null};
            agg.set(r.assignment_uid,{
              qty:prev.qty+Number(r.qty_to_sample||0),
              mat:prev.mat||r.material_code||"-",
              firstLabelUid:prev.firstLabelUid||r.label_uid||null
            });
          });

          const {uomByLabel,uomByMat,uomByRef}=await resolveUomForAma({hdrRows:hdr||[],itRows:it||[],uomMap});

          const out=amaNos.map((ama)=>{
            const h=(hdr||[]).find((x)=>x.ama_no===ama);
            const a=agg.get(h?.assignment_uid)||{qty:0,mat:"-",firstLabelUid:null};

            const keyRef=`${h?.ref_type}|${h?.ref_no}`;
            const keyMat=`${keyRef}|${a.mat}`;

            const rawUom=
              (a.firstLabelUid?uomByLabel.get(a.firstLabelUid):null)||
              uomByMat.get(keyMat)||
              uomByRef.get(keyRef)||
              uomByMat.get(`ANY|*|${a.mat}`)||
              "";

            return{
              ama_no:ama,
              ref_type:h?.ref_type||"-",
              ref_no:h?.ref_no||"-",
              material_name:a.mat,
              qty:a.qty,
              uom:normalizeUom(rawUom,uomMap)||"-"
            };
          });

          setRows(out);
        }catch(e){
          console.error("[AssignedAMA] load failed",e);
          setRows([]);
        }
      })();
    },[serial,uomMap]);

    return(
      <table className="report-table">
        <thead>
          <tr>
            <th>AMA No.</th>
            <th>Ref Type</th>
            <th>Ref No.</th>
            <th>Material</th>
            <th>Qty</th>
            <th>UOM</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r,i)=>(
            <tr key={i}>
              <td className="font-mono">{r.ama_no}</td>
              <td>{r.ref_type}</td>
              <td>{r.ref_no}</td>
              <td>{r.material_name}</td>
              <td>{qty3(r.qty)}</td>
              <td>{r.uom||"-"}</td>
            </tr>
          ))}
          {rows.length===0&&(
            <tr><td colSpan={6} className="text-center p-2 text-gray-500">No AMA assigned.</td></tr>
          )}
        </tbody>
      </table>
    );
  };

  return(
    <div className="p-4">
      <InstructionsModal open={showHelp} onClose={()=>setShowHelp(false)}/>
      <ESignModal
        open={showEsign}
        onClose={()=>setShowEsign(false)}
        actionLabel="Submit Line Clearance"
        contextLines={buildSubmitContext}
        onConfirm={async(es)=>{
          setLcEsign(es);
          setShowEsign(false);
          await submitLCInternal(es);
        }}
      />

      <Header onHelp={()=>setShowHelp(true)} onRefresh={async()=>{
        await loadLookup();
        await loadAecOptions();
        await loadLCRecords();
        if(baseRun?.serial_code){
          await loadAecDetails(baseRun.serial_code);
          await loadSLC(baseRun.serial_code);
          await loadLinkedAma(baseRun.serial_code);
          await loadAMAForArea(baseRun.area_uid);
        }
      }} />

      <div className="flex items-center gap-2 mb-3 print:hidden">
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="manage"?"bg-black text-white":"bg-white")} onClick={()=>setTab("manage")}>
          <ChevronsRight className="w-4 h-4" /> Manage
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="preview"?"bg-black text-white":"bg-white")} onClick={()=>setTab("preview")}>
          <CheckCheck className="w-4 h-4" /> Preview All
        </button>
        <button className={cls("px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1",tab==="report"?"bg-black text-white":"bg-white")} onClick={()=>setTab("report")}>
          <Printer className="w-4 h-4" /> Report / Print
        </button>
      </div>

      {loadingLookup?(
        <div className="space-y-3">{[...Array(3)].map((_,i)=>(<div key={i} className="animate-pulse h-24 bg-gray-100 rounded" />))}</div>
      ):tab==="manage"?(
        <ManagePanel />
      ):tab==="preview"?(
        <PreviewPanel />
      ):(
        <ReportPanel />
      )}
    </div>
  );
};

export default SamplingLineClearance;