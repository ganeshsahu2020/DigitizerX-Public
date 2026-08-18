// src/components/submodules/Dispensing/MaterialStaging.jsx
import React,{useEffect,useMemo,useRef,useState}from "react";
import toast from "react-hot-toast";
import {
  RefreshCw,
  ClipboardList,
  Boxes,
  QrCode,
  Save,
  Search,
  FileText,
  Printer,
  CheckCircle2,
  Info,
  BadgeCheck,
  ChevronsRight,
  Loader2,
  UserCheck,
  Undo2,
  X
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {useAuth}from "../../../contexts/AuthContext";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ---------------- small helpers ---------------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const fmtDT=(v)=>{
  if(!v)return "—";
  try{
    const d=new Date(v);
    const p=(n)=>String(n).padStart(2,"0");
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }catch{
    return String(v);
  }
};
const qty3=(v)=>(Number.isFinite(Number(v))?Number(v).toFixed(3):"—");
const todayYMD=()=>{
  const d=new Date();
  const p=(n)=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
};
const num=(v)=>Number(v||0);

/* --------------- balances by area helper --------------- */
const BALANCE_BY_AREA_VIEW=
  import.meta.env.VITE_BALANCE_BY_AREA_VIEW||"vw_balance_by_area";

const getBalancesByArea=(areaUid)=>{
  if(!areaUid){
    return Promise.resolve({data:[],error:null});
  }

  return supabase
    .from(BALANCE_BY_AREA_VIEW)
    .select("*")
    .eq("area_uid",areaUid);
};

/* --------------- constants --------------- */
const PICK_HDR="disp_picking";
const PICK_LINES="disp_picking_labels";
const APOA_ITEMS="disp_area_po_assignment_items";
const STAGING_TABLE="disp_staging";
const STAGING_EVENTS_TABLE="disp_staging_events";
const DEFAULT_STAGING_LOCATION="STAGING-DISP";

const STAGING_LABELS_VIEW="vw_disp_staged_labels_v1";
const STAGING_RVP_VIEW="vw_disp_staging_required_vs_picked_v1";
const STAGING_HISTORY_VIEW="vw_dispensing_material_staged_history_flat";

/* APOA field fallbacks */
const APOA_COLS=["apoa_no","apoa_code","apoa_ref","apoa","apoa_number","apoa_id","apoa_uid","apoa_name"];
const getApoaFromRow=(row)=>{
  if(!row)return "";
  for(const k of APOA_COLS){
    const v=row[k];
    if(v!=null&&String(v).trim()!=="")return String(v).trim();
  }
  return "";
};

/* === Name resolution: minimal, quiet === */
const ENABLE_DIRECTORY_LOOKUPS=false;

function prettyFromEmail(email=""){
  const local=String(email).split("@")[0]||"";
  return local
    .replace(/[._-]+/g," ")
    .trim()
    .replace(/\b\w/g,(c)=>c.toUpperCase());
}

async function resolveFullNameByEmail(email){
  if(!email)return "";
  try{
    const {data:{user}={}}=await supabase.auth.getUser();
    if(user?.email?.toLowerCase()===String(email).toLowerCase()){
      const m=user?.user_metadata||{};
      const n=
        m.full_name||
        m.name||
        [m.first_name||m.given_name,m.last_name||m.family_name].filter(Boolean).join(" ").trim();
      if(n)return n;
    }
  }catch{
    /* ignore */
  }

  if(!ENABLE_DIRECTORY_LOOKUPS)return prettyFromEmail(email);

  try{
    const {data}=await supabase
      .from("vw_user_directory")
      .select("full_name,display_name,first_name,last_name")
      .eq("email",email)
      .limit(1)
      .maybeSingle();
    if(data){
      const combined=`${data.first_name||""} ${data.last_name||""}`.trim();
      return data.full_name||data.display_name||combined||prettyFromEmail(email);
    }
  }catch{
    /* ignore */
  }
  return prettyFromEmail(email);
}

/* ---------------- instructions modal ---------------- */
const InstructionsModal=({open,onClose})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-600 via-indigo-600 to-sky-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Dispensing Material Staging</div>
            <div className="text-sm text-white/90">
              Stage already-picked labels into the defined staging location with GMP e-sign traceability.
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded bg-white/10 px-3 py-1.5 hover:bg-white/20"
          >
            <X className="w-4 h-4"/>Close
          </button>
        </div>

        <div className="max-h-[75vh] overflow-auto p-5 space-y-4 text-sm text-slate-700">
          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="font-semibold text-slate-900 mb-1">Purpose</div>
            <div>
              This screen moves previously picked dispensing labels into the staging state for the selected
              DAEC, APOA, PO, material, and batch. It records staged labels, location, staged quantity,
              signatory details, and a flat audit history for QA and BI.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected sequence</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select DAEC, APOA, and PO.</li>
                <li>Select the correct material and item batch.</li>
                <li>Review only the remaining picked labels available for staging.</li>
                <li>Enter the target staging location.</li>
                <li>Select the labels to move into staging.</li>
                <li>Optionally capture verifier identity.</li>
                <li>Complete GMP e-sign and confirm staging.</li>
                <li>Finish the PO only after all picked labels are staged.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Create-focused behavior</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>This page is primarily for creating valid staging transactions.</li>
                <li>Already staged labels for the same DAEC/APOA/PO are hidden from selection.</li>
                <li>The session stays locked to the current DAEC/APOA/PO until completion.</li>
                <li>Preview and History are read-only review surfaces.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Data handling note</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Recorded and physical quantities are preserved for traceability.</li>
                <li>History is written into dedicated staging event structures.</li>
                <li>Preview reflects actual staged labels and material-level required-vs-staged logic.</li>
                <li>PDF output remains available from both Manage and Preview paths.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">GMP expectation</div>
              <div>
                The person confirming staging is attesting that the selected labels were moved to the stated
                staging location and are ready for the next dispensing step under the current DAEC/APOA/PO context.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------- component -------------------------------- */
export default function MaterialStaging(){
  const auth=useAuth()||{};
  const {session}=auth;
  const myEmail=session?.user?.email||"";
  const nameCacheRef=useRef(new Map());
  const [myName,setMyName]=useState("");
  const [helpOpen,setHelpOpen]=useState(false);

  const getNameCached=async(em)=>{
    if(!em)return "";
    const k=em.toLowerCase();
    if(nameCacheRef.current.has(k))return nameCacheRef.current.get(k);
    const n=await resolveFullNameByEmail(em);
    nameCacheRef.current.set(k,n);
    return n;
  };
  useEffect(()=>{
    (async()=>setMyName(await getNameCached(myEmail)))();
  },[myEmail]);

  /* tabs */
  const [tab,setTab]=useState("manage");

  /* e-sign modal */
  const [esignOpen,setEsignOpen]=useState(false);
  const [esignInitials,setEsignInitials]=useState("");
  const [esignRemark,setEsignRemark]=useState("");
  const [esignBusy,setEsignBusy]=useState(false);
  const [esignError,setEsignError]=useState("");
  const [esignSnapshot,setEsignSnapshot]=useState(null);

  /* DAEC → APOA → PO */
  const [serials,setSerials]=useState([]);
  const [selectedSerial,setSelectedSerial]=useState("");
  const [apoaList,setApoaList]=useState([]);
  const [selectedApoa,setSelectedApoa]=useState("");
  const [poOptions,setPoOptions]=useState([]);
  const [selectedPo,setSelectedPo]=useState("");
  const [areaUid,setAreaUid]=useState(null);
  const [ebrNo,setEbrNo]=useState("");

  /* session lock */
  const [lockedKey,setLockedKey]=useState("");
  const currentKey=`${selectedSerial}|${selectedApoa}|${selectedPo}`;

  async function loadSerials(){
    try{
      const {data:pickRows,error}=await supabase
        .from(PICK_HDR)
        .select("serial_code,area_uid,pick_uid")
        .order("serial_code",{ascending:false});
      if(error)throw error;

      const serialMap=new Map();
      const pickUidToSerial=new Map();

      for(const r of pickRows||[]){
        if(!r.serial_code)continue;
        if(!serialMap.has(r.serial_code)){
          serialMap.set(r.serial_code,{serial_code:r.serial_code,area_uid:r.area_uid,pick_uids:new Set()});
        }
        const rec=serialMap.get(r.serial_code);
        if(r.pick_uid){
          rec.pick_uids.add(r.pick_uid);
          pickUidToSerial.set(r.pick_uid,r.serial_code);
        }
      }

      const serialArr=Array.from(serialMap.values()).map((r)=>({
        serial_code:r.serial_code,
        area_uid:r.area_uid,
        pick_uids:Array.from(r.pick_uids)
      }));

      const allPickUids=serialArr.flatMap((s)=>s.pick_uids).filter(Boolean);
      const serialCodes=serialArr.map((s)=>s.serial_code);

      const pickSumBySerial=new Map();
      if(allPickUids.length){
        const {data:lines,error:linesErr}=await supabase
          .from(PICK_LINES)
          .select("pick_uid,qty")
          .in("pick_uid",allPickUids);
        if(linesErr)throw linesErr;

        for(const ln of lines||[]){
          const serial=pickUidToSerial.get(ln.pick_uid);
          if(!serial)continue;
          pickSumBySerial.set(serial,(pickSumBySerial.get(serial)||0)+num(ln.qty));
        }
      }

      const stagedSumBySerial=new Map();
      if(serialCodes.length){
        const {data:staged,error:stgErr}=await supabase
          .from(STAGING_TABLE)
          .select("serial_code,recorded_qty")
          .in("serial_code",serialCodes);
        if(stgErr)throw stgErr;

        for(const s of staged||[]){
          if(!s.serial_code)continue;
          stagedSumBySerial.set(
            s.serial_code,
            (stagedSumBySerial.get(s.serial_code)||0)+num(s.recorded_qty)
          );
        }
      }

      const filtered=serialArr
        .filter((s)=>{
          const pickSum=pickSumBySerial.get(s.serial_code)||0;
          const stagedSum=stagedSumBySerial.get(s.serial_code)||0;
          if(pickSum<=0)return true;
          return stagedSum<pickSum;
        })
        .map(({serial_code,area_uid})=>({serial_code,area_uid}));

      setSerials(filtered);
    }catch(e){
      toast.error(e.message||"Failed to load DAEC list");
      setSerials([]);
    }
  }

  useEffect(()=>{
    loadSerials();
  },[]);

  useEffect(()=>{
    setApoaList([]);
    setSelectedApoa("");
    setPoOptions([]);
    setSelectedPo("");
    setAreaUid(null);
    setEbrNo("");
    if(!selectedSerial)return;
    const row=serials.find((r)=>r.serial_code===selectedSerial);
    setAreaUid(row?.area_uid||null);
    (async()=>{
      try{
        const {data,error}=await supabase.from(PICK_HDR).select("apoa_no").eq("serial_code",selectedSerial);
        if(error)throw error;
        const set=new Set((data||[]).map((r)=>getApoaFromRow(r)));
        setApoaList(Array.from(set).filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b))));
      }catch(e){
        toast.error(e.message||"Failed to load APOA");
      }
    })();
  },[selectedSerial,serials]);

  useEffect(()=>{
    setPoOptions([]);
    setSelectedPo("");
    setEbrNo("");
    if(!selectedApoa||!selectedSerial)return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(PICK_HDR)
          .select("po_code")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa);
        if(error)throw error;
        const pos=Array.from(new Set((data||[]).map((r)=>r.po_code).filter(Boolean))).sort((a,b)=>
          String(a).localeCompare(String(b))
        );
        setPoOptions(pos);
        if(pos.length===1)setSelectedPo(pos[0]);
      }catch(e){
        toast.error(e.message||"Failed to load PO list");
      }
    })();
  },[selectedApoa,selectedSerial]);

  useEffect(()=>{
    setEbrNo("");
    if(!selectedSerial||!selectedApoa||!selectedPo)return;
    (async()=>{
      try{
        const {data}=await supabase
          .from(APOA_ITEMS)
          .select("ebr_no")
          .eq("po_code",selectedPo)
          .not("ebr_no","is",null)
          .limit(1);
        setEbrNo((data&&data[0]?.ebr_no)||"");
      }catch{
        setEbrNo("");
      }
    })();
  },[selectedSerial,selectedApoa,selectedPo]);

  /* Materials & batches */
  const [materials,setMaterials]=useState([]);
  const [selectedMaterial,setSelectedMaterial]=useState("");
  const [batches,setBatches]=useState([]);
  const [selectedBatch,setSelectedBatch]=useState("");
  const [uom,setUom]=useState("");
  const [requiredQty,setRequiredQty]=useState(0);

  const loadMaterials=async()=>{
    setMaterials([]);
    setSelectedMaterial("");
    setBatches([]);
    setSelectedBatch("");
    setUom("");
    setRequiredQty(0);
    if(!selectedSerial||!selectedApoa||!selectedPo)return;
    try{
      const {data:hdrs,error}=await supabase
        .from(PICK_HDR)
        .select("material_code,uom,required_qty")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo);
      if(error)throw error;
      const distinct=new Map();
      for(const h of hdrs||[]){
        const mc=h.material_code;
        const prev=distinct.get(mc)||{material_code:mc,uom:h.uom||"",req_qty:0};
        prev.req_qty=Math.max(prev.req_qty,Number(h.required_qty||0));
        prev.uom=prev.uom||h.uom||"";
        distinct.set(mc,prev);
      }

      const matCodes=Array.from(distinct.keys());
      if(matCodes.length){
        const {data:items}=await supabase
          .from(APOA_ITEMS)
          .select("material_code,material_name,uom,po_code")
          .eq("po_code",selectedPo)
          .in("material_code",matCodes);
        for(const it of items||[]){
          const t=distinct.get(it.material_code);
          if(!t)continue;
          if(it.material_name)t.material_name=it.material_name;
          if(!t.uom&&it.uom)t.uom=it.uom;
        }
      }
      const list=Array.from(distinct.values()).sort((a,b)=>a.material_code.localeCompare(b.material_code));
      setMaterials(list);
    }catch(e){
      toast.error(e.message||"Failed to load materials");
    }
  };
  useEffect(()=>{
    loadMaterials();
  },[selectedSerial,selectedApoa,selectedPo]);

  const loadBatches=async(materialCode)=>{
    setBatches([]);
    setSelectedBatch("");
    setUom("");
    setRequiredQty(0);
    if(!materialCode)return;
    try{
      const {data,error}=await supabase
        .from(PICK_HDR)
        .select("item_batch_no,uom,required_qty")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo)
        .eq("material_code",materialCode);
      if(error)throw error;
      const uniq=Array.from(new Set((data||[]).map((r)=>r.item_batch_no).filter(Boolean)));
      setBatches(uniq);
      const firstUom=
        (data&&data.find((x)=>x.uom)?.uom)||materials.find((m)=>m.material_code===materialCode)?.uom||"";
      setUom(firstUom);
      const reqMax=Math.max(...(data||[]).map((r)=>Number(r.required_qty||0)),0);
      setRequiredQty(reqMax);
    }catch(e){
      toast.error(e.message||"Failed to load batches");
    }
  };
  useEffect(()=>{
    if(selectedMaterial){
      loadBatches(selectedMaterial);
    }
  },[selectedMaterial]);

  /* Label list to stage */
  const [labels,setLabels]=useState([]);
  const [selectedLabelIds,setSelectedLabelIds]=useState(new Set());
  const [stagingLocation,setStagingLocation]=useState(DEFAULT_STAGING_LOCATION);

  const loadLabels=async()=>{
    setLabels([]);
    setSelectedLabelIds(new Set());
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedMaterial||!selectedBatch)return;
    try{
      const {data:hdrs,error:hErr}=await supabase
        .from(PICK_HDR)
        .select("pick_uid")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo)
        .eq("material_code",selectedMaterial)
        .eq("item_batch_no",selectedBatch);
      if(hErr)throw hErr;
      const pickUids=(hdrs||[]).map((h)=>h.pick_uid).filter(Boolean);
      if(!pickUids.length){
        setLabels([]);
        return;
      }

      const {data:lns,error:lErr}=await supabase
        .from(PICK_LINES)
        .select("id,pick_uid,label_uid,location_code,qty,physical_qty,containers,exp_date,next_inspection_date")
        .in("pick_uid",pickUids)
        .order("id",{ascending:true});
      if(lErr)throw lErr;

      const {data:staged}=await supabase
        .from(STAGING_TABLE)
        .select("label_uid")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo);
      const stagedSet=new Set((staged||[]).map((r)=>r.label_uid));

      const rows=(lns||[])
        .filter((r)=>!stagedSet.has(r.label_uid))
        .map((r)=>({
          ...r,
          _qty:num(r.qty),
          _physical_qty:r.physical_qty!=null?num(r.physical_qty):num(r.qty)
        }));

      setLabels(rows);
    }catch(e){
      toast.error(e.message||"Failed to load picked labels");
    }
  };
  useEffect(()=>{
    loadLabels();
  },[selectedSerial,selectedApoa,selectedPo,selectedMaterial,selectedBatch]);

  const allSelected=labels.length>0&&labels.every((r)=>selectedLabelIds.has(r.id));
  const toggleAll=()=>{
    if(allSelected){
      setSelectedLabelIds(new Set());
    }else{
      setSelectedLabelIds(new Set(labels.map((r)=>r.id)));
    }
  };
  const toggleOne=(id)=>{
    setSelectedLabelIds((prev)=>{
      const n=new Set(prev);
      if(n.has(id))n.delete(id);
      else n.add(id);
      return n;
    });
  };

  /* Verify identity */
  const [verifiedByEmail,setVerifiedByEmail]=useState("");
  const [verifiedByName,setVerifiedByName]=useState("");

  const pickedRecordedSum=useMemo(
    ()=>labels.reduce((s,r)=>s+num(r._qty),0),
    [labels]
  );
  const pickedHandledSum=useMemo(
    ()=>labels.reduce((s,r)=>s+num(r._physical_qty),0),
    [labels]
  );

  const [canFinish,setCanFinish]=useState(false);
  const [matProgress,setMatProgress]=useState({staged:0,total:0});

  const recomputeCanFinish=async()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo){
      setCanFinish(false);
      setMatProgress({staged:0,total:0});
      return;
    }
    try{
      const {data:hdrs}=await supabase
        .from(PICK_HDR)
        .select("pick_uid,material_code,item_batch_no")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo);

      const pickUids=(hdrs||[]).map((h)=>h.pick_uid).filter(Boolean);

      const matKeys=new Set();
      for(const h of hdrs||[]){
        if(h.material_code&&h.item_batch_no){
          matKeys.add(`${h.material_code}||${h.item_batch_no}`);
        }
      }
      const totalMatCount=matKeys.size;

      if(!pickUids.length){
        setCanFinish(false);
        setMatProgress({staged:0,total:totalMatCount});
        return;
      }

      const {data:lines}=await supabase
        .from(PICK_LINES)
        .select("qty")
        .in("pick_uid",pickUids);
      const pickSum=(lines||[]).reduce((s,r)=>s+num(r.qty),0);

      const {data:staged}=await supabase
        .from(STAGING_TABLE)
        .select("material_code,item_batch_no,recorded_qty")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo);

      const stagedSum=(staged||[]).reduce((s,r)=>s+num(r.recorded_qty),0);

      const stagedMatKeys=new Set();
      for(const s of staged||[]){
        if(num(s.recorded_qty)>0&&s.material_code&&s.item_batch_no){
          stagedMatKeys.add(`${s.material_code}||${s.item_batch_no}`);
        }
      }
      const stagedMatCount=stagedMatKeys.size;

      setMatProgress({staged:stagedMatCount,total:totalMatCount});
      setCanFinish(pickSum>0&&stagedSum>=pickSum);
    }catch(e){
      console.warn("recomputeCanFinish failed",e);
      setCanFinish(false);
      setMatProgress({staged:0,total:0});
    }
  };
  useEffect(()=>{
    recomputeCanFinish();
  },[labels,selectedSerial,selectedApoa,selectedPo]);

  /* Preview */
  const [q,setQ]=useState("");
  const [loadingPrev,setLoadingPrev]=useState(false);
  const [previewRows,setPreviewRows]=useState([]);
  const [expanded,setExpanded]=useState(new Set());
  const [linesByGroup,setLinesByGroup]=useState(new Map());
  const [loadingLinesKey,setLoadingLinesKey]=useState("");

  const keyOf=(r)=>`${r.serial_code}|${r.apoa_no}|${r.po_code||""}`;

  const loadPreview=async()=>{
    setLoadingPrev(true);
    try{
      let base=supabase
        .from(STAGING_LABELS_VIEW)
        .select("serial_code,apoa_no,po_code,ebr_no,staging_location,picked_for_ui,containers,uom,staged_by,staged_at")
        .order("staged_at",{ascending:false})
        .limit(2000);
      if(q&&q.trim().length>1){
        base=base.or(`serial_code.ilike.%${q}%,apoa_no.ilike.%${q}%,po_code.ilike.%${q}%`);
      }
      const {data,error}=await base;
      if(error)throw error;

      const groups=new Map();
      for(const r of data||[]){
        const k=keyOf(r);
        if(!groups.has(k)){
          groups.set(k,{
            key:k,
            serial_code:r.serial_code,
            apoa_no:r.apoa_no,
            po_code:r.po_code,
            ebr_no:r.ebr_no,
            uom:r.uom||"KG",
            staged_by:r.staged_by,
            staged_at:r.staged_at,
            locations:new Set(),
            sum_picked:0,
            sum_ctn:0
          });
        }
        const g=groups.get(k);
        g.locations.add(r.staging_location||"—");
        g.sum_picked+=num(r.picked_for_ui);
        g.sum_ctn+=num(r.containers);
      }
      const arr=Array.from(groups.values()).map((g)=>({
        ...g,
        location_text:g.locations.size>1?"Multiple":Array.from(g.locations)[0]||"—"
      }));
      setPreviewRows(arr);
    }catch(e){
      toast.error(e.message||"Failed to load staging preview");
    }finally{
      setLoadingPrev(false);
    }
  };
  useEffect(()=>{
    loadPreview();
  },[]);

  const loadGroupLines=async(group)=>{
    setLoadingLinesKey(group.key);
    try{
      const {data,error}=await supabase
        .from(STAGING_LABELS_VIEW)
        .select("id,label_uid,staging_location,picked_for_ui,containers,exp_date,next_inspection_date,staged_at")
        .eq("serial_code",group.serial_code)
        .eq("apoa_no",group.apoa_no)
        .eq("po_code",group.po_code)
        .order("id",{ascending:true});
      if(error)throw error;
      setLinesByGroup((prev)=>{
        const n=new Map(prev);
        n.set(group.key,data||[]);
        return n;
      });
    }catch(e){
      toast.error(e.message||"Failed to load details");
    }finally{
      setLoadingLinesKey("");
    }
  };

  const toggleExpand=async(group)=>{
    const next=new Set(expanded);
    const willOpen=!next.has(group.key);
    if(willOpen&&!linesByGroup.has(group.key))await loadGroupLines(group);
    if(willOpen)next.add(group.key);
    else next.delete(group.key);
    setExpanded(next);
  };

  /* History */
  const [historyQ,setHistoryQ]=useState("");
  const [historyLoading,setHistoryLoading]=useState(false);
  const [historyRows,setHistoryRows]=useState([]);
  const [historyExpandedIds,setHistoryExpandedIds]=useState(new Set());

  async function loadHistory(){
    setHistoryLoading(true);
    try{
      let base=supabase
        .from(STAGING_HISTORY_VIEW)
        .select("*")
        .order("event_ts",{ascending:false})
        .limit(500);
      if(historyQ&&historyQ.trim().length>1){
        const qv=historyQ.trim();
        base=base.or(
          [
            `serial_code.ilike.%${qv}%`,
            `apoa_no.ilike.%${qv}%`,
            `po_code.ilike.%${qv}%`,
            `ebr_no.ilike.%${qv}%`,
            `material_code.ilike.%${qv}%`,
            `item_batch_no.ilike.%${qv}%`,
            `label_uids_text.ilike.%${qv}%`,
            `signed_by_name.ilike.%${qv}%`,
            `initials.ilike.%${qv}%`
          ].join(",")
        );
      }
      const {data,error}=await base;
      if(error)throw error;
      setHistoryRows(data||[]);
    }catch(e){
      toast.error(e.message||"Failed to load staging history");
      setHistoryRows([]);
    }finally{
      setHistoryLoading(false);
    }
  }

  useEffect(()=>{
    if(tab==="history"){
      loadHistory();
    }
  },[tab]);

  const toggleHistoryExpand=(rowId)=>{
    setHistoryExpandedIds((prev)=>{
      const n=new Set(prev);
      if(n.has(rowId))n.delete(rowId);
      else n.add(rowId);
      return n;
    });
  };

  /* PDF export */
  const exportingRef=useRef(false);
  const exportToPdf=async(payload,lines)=>{
    if(exportingRef.current)return;
    exportingRef.current=true;
    try{
      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);
      const doc=new jsPDF("p","mm","a4");
      const pageW=doc.internal.pageSize.getWidth();

      doc.setFont("helvetica","bold");
      doc.setFontSize(12.5);
      doc.text("DigitizerX",10,12);
      doc.setFont("helvetica","bold");
      doc.setFontSize(13.5);
      doc.text("Dispensing – Staging Sheet",pageW/2,13,{align:"center"});
      doc.setFont("helvetica","normal");
      doc.setFontSize(10);
      doc.text(`Effective: ${todayYMD()}`,pageW-10,8,{align:"right"});

      let y=20;
      const L=(k,v)=>{
        doc.setFont("helvetica","bold");
        doc.text(k,10,y);
        doc.setFont("helvetica","normal");
        doc.text(` ${v??"—"}`,10+doc.getTextWidth(k),y);
        y+=6;
      };
      L("DAEC Serial:",payload.serial_code);
      L("APOA No.:",payload.apoa_no);
      L("PO:",payload.po_code||"—");
      L("EBR No.:",payload.ebr_no||"—");
      L("UOM:",payload.uom||"—");
      L("Staging Location:",payload.staging_location||"—");

      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      doc.text("Material Details",10,y+2);
      y+=8;

      autoTable(doc,{
        startY:y,
        head:[["Material","Batch","Required Qty","Staged Qty","Expiry","Retest"]],
        body:payload.materialRows.map((m)=>[
          m.material_code,
          m.item_batch_no,
          `${qty3(m.required_qty)} ${payload.uom||""}`,
          qty3(m.staged_qty_sum),
          m.min_exp||"—",
          m.min_retest||"—"
        ]),
        styles:{font:"helvetica",fontSize:9,cellPadding:2,valign:"top",lineColor:[17,17,17],lineWidth:0.25},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:"center"},
        theme:"grid",
        margin:{left:10,right:10}
      });

      let after=doc.lastAutoTable?doc.lastAutoTable.finalY+6:y+40;

      autoTable(doc,{
        startY:after,
        head:[["Label UID","Staged Location","Staged Qty","Ctn","Expiry","Retest"]],
        body:(lines||[]).map((ln)=>[
          ln.label_uid,
          ln.staging_location||payload.staging_location||"—",
          qty3(ln.picked_for_ui),
          ln.containers||0,
          ln.exp_date?String(ln.exp_date).substring(0,10):"—",
          ln.next_inspection_date?String(ln.next_inspection_date).substring(0,10):"—"
        ]),
        styles:{font:"helvetica",fontSize:9,cellPadding:2,valign:"top",lineColor:[17,17,17],lineWidth:0.25},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:"center"},
        theme:"grid",
        margin:{left:10,right:10}
      });

      after=doc.lastAutoTable?doc.lastAutoTable.finalY+10:after+60;
      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      doc.text("Signature",10,after);
      const boxY=after+2;
      const h=28;
      const w=pageW-20;
      const x=10;
      doc.setDrawColor(17,17,17);
      doc.setLineWidth(0.25);
      doc.setFillColor(243,244,246);
      doc.rect(x,boxY,w,h,"FD");
      doc.line(x,boxY+7,x+w,boxY+7);
      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      doc.text("Staging Done By",x+2,boxY+5);
      doc.setFont("helvetica","normal");
      doc.setFontSize(9);
      doc.text(`Name: ${payload.staged_by_name||payload.staged_by||"__________"}`,x+2,boxY+13);
      doc.text(`Date: ${payload.staged_at?fmtDT(payload.staged_at):"__________"}`,x+2,boxY+19);

      const pages=doc.getNumberOfPages();
      for(let i=1;i<=pages;i++){
        doc.setPage(i);
        doc.setFontSize(9);
        doc.text(`Page ${i} of ${pages}`,pageW/2,doc.internal.pageSize.getHeight()-8,{align:"center"});
      }
      doc.save(`${payload.serial_code||"DAEC"}-STAGING-${payload.apoa_no||"APOA"}.pdf`);
    }catch(e){
      toast.error(e?.message||"Export failed");
    }finally{
      exportingRef.current=false;
    }
  };

  const getMaterialSummary=async(group)=>{
    if(!group?.serial_code||!group?.apoa_no||group.po_code===undefined)return [];
    try{
      const {data:rvp}=await supabase
        .from(STAGING_RVP_VIEW)
        .select("material_code,item_batch_no,required_qty,picked_qty")
        .eq("serial_code",group.serial_code)
        .eq("apoa_no",group.apoa_no)
        .eq("po_code",group.po_code);

      const {data:lines}=await supabase
        .from(STAGING_TABLE)
        .select("material_code,item_batch_no,exp_date,next_inspection_date")
        .eq("serial_code",group.serial_code)
        .eq("apoa_no",group.apoa_no)
        .eq("po_code",group.po_code);

      const minExp=new Map();
      const minRet=new Map();
      for(const ln of lines||[]){
        const key=`${ln.material_code}|${ln.item_batch_no}`;
        const exp=ln.exp_date?String(ln.exp_date).substring(0,10):null;
        const ret=ln.next_inspection_date?String(ln.next_inspection_date).substring(0,10):null;
        if(exp&&(!minExp.get(key)||exp<minExp.get(key)))minExp.set(key,exp);
        if(ret&&(!minRet.get(key)||ret<minRet.get(key)))minRet.set(key,ret);
      }

      const out=(rvp||[])
        .map((r)=>{
          const key=`${r.material_code}|${r.item_batch_no}`;
          return {
            material_code:r.material_code,
            item_batch_no:r.item_batch_no,
            required_qty:num(r.required_qty),
            staged_qty_sum:num(r.picked_qty),
            min_exp:minExp.get(key)||"—",
            min_retest:minRet.get(key)||"—"
          };
        })
        .sort((a,b)=>a.material_code.localeCompare(b.material_code));

      return out;
    }catch{
      return [];
    }
  };

  /* Staging action */
  const [saving,setSaving]=useState(false);
  const doStage=async(opts={})=>{
    const {initials,remark}=opts||{};
    if(saving)return;
    if(!selectedSerial||!selectedApoa||!selectedPo)return toast.error("Pick DAEC, APOA and PO first.");
    if(!selectedMaterial||!selectedBatch)return toast.error("Pick Material and Batch.");
    if(!stagingLocation||!stagingLocation.trim())return toast.error("Enter staging location.");
    const ids=Array.from(selectedLabelIds);
    if(!ids.length)return toast.error("Select at least one picked label to stage.");

    try{
      setSaving(true);

      const chosen=labels.filter((r)=>ids.includes(r.id));
      if(!chosen.length)throw new Error("No valid labels selected.");

      const matName=materials.find((m)=>m.material_code===selectedMaterial)?.material_name||"";
      const nameSig=verifiedByName||myName||(await getNameCached(myEmail))||prettyFromEmail(myEmail)||"—";

      const {data:hdr}=await supabase
        .from(PICK_HDR)
        .select("pick_uid")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo)
        .eq("material_code",selectedMaterial)
        .eq("item_batch_no",selectedBatch)
        .limit(1)
        .maybeSingle();

      const pickUid=hdr?.pick_uid||null;

      const rows=chosen.map((r)=>({
        serial_code:selectedSerial,
        apoa_no:selectedApoa,
        po_code:selectedPo,
        ebr_no:ebrNo||null,
        area_uid:areaUid||null,
        material_code:selectedMaterial,
        material_name:matName||null,
        item_batch_no:selectedBatch,
        uom:uom||null,
        pick_uid:pickUid,
        label_uid:r.label_uid,
        recorded_qty:num(r._qty),
        physical_qty:r._physical_qty!=null?num(r._physical_qty):num(r._qty),
        containers:num(r.containers||0),
        exp_date:r.exp_date?String(r.exp_date).substring(0,10):null,
        next_inspection_date:r.next_inspection_date?String(r.next_inspection_date).substring(0,10):null,
        staging_location:String(stagingLocation).trim(),
        staged_by:myEmail||null,
        staged_by_name:nameSig
      }));

      const totalPhysical=rows.reduce((s,r)=>s+num(r.physical_qty),0);
      const labelUids=rows.map((r)=>r.label_uid).filter(Boolean);

      const {error}=await supabase.from(STAGING_TABLE).insert(rows);
      if(error){
        if(/duplicate key|unique/i.test(String(error.message||"")))
          throw new Error("One or more labels are already staged for this DAEC/APOA/PO.");
        throw error;
      }

      try{
        await supabase.from(STAGING_EVENTS_TABLE).insert({
          serial_code:selectedSerial,
          apoa_no:selectedApoa,
          po_code:selectedPo,
          ebr_no:ebrNo||null,
          area_uid:areaUid||null,
          material_code:selectedMaterial,
          item_batch_no:selectedBatch,
          staged_qty:totalPhysical,
          staging_location:String(stagingLocation).trim(),
          label_uids:labelUids,
          signed_by_email:myEmail||null,
          signed_by_name:nameSig,
          verifier_email:verifiedByEmail||null,
          verifier_name:verifiedByName||null,
          initials:initials||null,
          remark:remark||null,
          event_type:"STAGING_E_SIGN",
          event_payload:{
            type:"STAGING_E_SIGN",
            serial_code:selectedSerial,
            apoa_no:selectedApoa,
            po_code:selectedPo,
            ebr_no:ebrNo||null,
            staging_location:String(stagingLocation).trim(),
            staged_qty:totalPhysical,
            uom,
            label_uids:labelUids,
            staged_by:nameSig
          }
        });
      }catch(e){
        console.warn("Staging e-sign log failed",e);
      }

      toast.success(`Staged ${rows.length} label(s).`);
      if(!lockedKey)setLockedKey(currentKey);

      await Promise.all([loadLabels(),loadPreview(),recomputeCanFinish(),loadSerials()]);
      if(tab==="history"){
        await loadHistory();
      }
      setSelectedLabelIds(new Set());
    }catch(e){
      toast.error(e.message||"Staging failed");
    }finally{
      setSaving(false);
    }
  };

  return (
    <div className="p-4">
      <div className="rounded-2xl overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-emerald-600 via-indigo-600 to-sky-600 px-5 py-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">Dispensing • Material Staging</h1>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={()=>setHelpOpen(true)}
                className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
              >
                <FileText className="w-4 h-4 mr-1"/> Instructions
              </button>
              <CompleteLearningStepButton
                flowKey="dispensing"
                stepId="material-staging"
                className="bg-white/10 hover:bg-white/20 text-white border-white/20"
              />
              <button
                onClick={()=>{
                  loadPreview();
                  toast.success("Refreshed");
                }}
                className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
              >
                <RefreshCw className="w-4 h-4 mr-1"/> Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>

      <div className="mb-4 flex gap-2">
        <button
          className={cls("px-4 py-2 rounded border text-sm",tab==="manage"?"bg-indigo-600 text-white border-indigo-600":"bg-white")}
          onClick={()=>setTab("manage")}
        >
          Manage
        </button>
        <button
          className={cls("px-4 py-2 rounded border text-sm",tab==="preview"?"bg-indigo-600 text-white border-indigo-600":"bg-white")}
          onClick={()=>setTab("preview")}
        >
          Preview All
        </button>
        <button
          className={cls("px-4 py-2 rounded border text-sm",tab==="history"?"bg-indigo-600 text-white border-indigo-600":"bg-white")}
          onClick={()=>setTab("history")}
        >
          History
        </button>
      </div>

      {tab==="manage"&&(
        <>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700 mb-4">
            This page is operating in create-focused staging mode. Select the valid DAEC/APOA/PO context,
            choose the remaining picked labels for the material and batch, confirm the staging location,
            and complete GMP e-sign to record the staging transaction.
          </div>

          <div className="border rounded-lg p-3 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <ClipboardList className="w-4 h-4"/>
              <div className="font-semibold">Select DAEC Serial, APOA & PO</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">DAEC Serial</div>
                <select
                  className="border rounded px-3 py-2 w-full"
                  value={selectedSerial}
                  onChange={(e)=>setSelectedSerial(e.target.value)}
                  disabled={!!lockedKey}
                >
                  <option value="">— Pick DAEC —</option>
                  {serials.map((o)=>(
                    <option key={o.serial_code} value={o.serial_code}>
                      {o.serial_code}
                    </option>
                  ))}
                </select>
                {serials.length===0&&(
                  <div className="mt-1 text-[11px] text-emerald-700">
                    All DAECs are fully staged.
                  </div>
                )}
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">APOA No.</div>
                <select
                  className="border rounded px-3 py-2 w-full"
                  value={selectedApoa}
                  onChange={(e)=>setSelectedApoa(e.target.value)}
                  disabled={!selectedSerial||!!lockedKey}
                >
                  <option value="">— Pick APOA —</option>
                  {apoaList.map((a)=>(
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">PO Code</div>
                <select
                  className="border rounded px-3 py-2 w-full"
                  value={selectedPo}
                  onChange={(e)=>setSelectedPo(e.target.value)}
                  disabled={!selectedApoa||!!lockedKey}
                >
                  <option value="">— Pick PO —</option>
                  {poOptions.map((p)=>(
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>

              <div className="text-xs text-gray-600 flex items-end">
                <div className="bg-gray-50 border rounded p-2 w-full">
                  EBR: <b>{ebrNo||"—"}</b> • Area: <b>{areaUid||"—"}</b>
                </div>
              </div>
            </div>

            {!!(selectedSerial&&selectedApoa)&&(
              <div className="mt-3 p-2 border rounded bg-gray-50 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <BadgeCheck className="w-4 h-4"/> Keys:
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border">
                    DAEC|<b>{selectedSerial}</b>|
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border">
                    APOA|<b>{selectedApoa}</b>|
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border">
                    PO|<b>{selectedPo||"—"}</b>|
                  </span>
                  {!!lockedKey&&<span className="text-emerald-700">Session locked to <b>{lockedKey}</b></span>}
                </div>
              </div>
            )}

            {!!lockedKey&&(
              <div className="mt-2 p-2 rounded border bg-emerald-50 text-emerald-800 text-xs flex flex-col md:flex-row md:items-center md:justify-between gap-1">
                <div>
                  <div>Session locked. Finish when all picked labels are staged.</div>
                  <div className="mt-0.5 text-[11px]">
                    Staged <b>{matProgress.staged}</b> / <b>{matProgress.total}</b> materials for this DAEC.
                  </div>
                </div>
                <button
                  className={cls("text-xs px-2 py-1 rounded border",canFinish?"border-emerald-600":"border-gray-300 text-gray-400")}
                  disabled={!canFinish}
                  onClick={async()=>{
                    if(!canFinish)return toast.error("Some picked labels are not staged yet.");
                    toast.success("Staging complete for this PO.");
                    setLockedKey("");
                    setSelectedSerial("");
                    setSelectedApoa("");
                    setSelectedPo("");
                    setSelectedMaterial("");
                    setSelectedBatch("");
                    setLabels([]);
                    setSelectedLabelIds(new Set());
                    await loadPreview();
                    await loadSerials();
                    if(tab==="history")await loadHistory();
                  }}
                >
                  Finish PO
                </button>
              </div>
            )}
          </div>

          {!!selectedPo&&(
            <div className="border rounded-lg p-3 mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Boxes className="w-4 h-4"/>
                <div className="font-semibold">Material & Batch (aligned to PO {selectedPo})</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Material</div>
                  <select
                    className="border rounded px-3 py-2 w-full"
                    value={selectedMaterial}
                    onChange={(e)=>setSelectedMaterial(e.target.value)}
                  >
                    <option value="">— Select Material —</option>
                    {materials.map((m)=>(
                      <option key={m.material_code} value={m.material_code}>
                        {m.material_code}
                        {m.material_name?` — ${m.material_name}`:""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Item Batch No.</div>
                  <select
                    className="border rounded px-3 py-2 w-full"
                    value={selectedBatch}
                    onChange={(e)=>setSelectedBatch(e.target.value)}
                    disabled={!selectedMaterial}
                  >
                    <option value="">— Select Batch —</option>
                    {batches.map((b)=>(
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="text-xs text-gray-700 flex items-end">
                  <div className="bg-gray-50 border rounded p-2 w-full">
                    UOM: <b>{uom||"—"}</b> • Required (ref):{" "}
                    <b>
                      {qty3(requiredQty)} {uom||""}
                    </b>
                  </div>
                </div>
              </div>

              {!!selectedBatch&&(
                <div className="mt-3 -mb-1 px-1 text-sm flex items-center gap-3 flex-wrap">
                  <span className="text-gray-700">Staging By:</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                    {myName||prettyFromEmail(myEmail)||"—"}
                  </span>
                  <span className="ml-2 text-gray-700">Verified By:</span>
                  {verifiedByEmail?(
                    <>
                      <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 inline-flex items-center gap-1">
                        <UserCheck className="w-4 h-4"/> {verifiedByName||verifiedByEmail}
                      </span>
                      <button
                        className="text-xs inline-flex items-center gap-1 px-2 py-1 border rounded"
                        onClick={()=>{
                          setVerifiedByEmail("");
                          setVerifiedByName("");
                        }}
                      >
                        <Undo2 className="w-3.5 h-3.5"/> Clear
                      </button>
                    </>
                  ):(
                    <button
                      className="text-xs inline-flex items-center gap-1 px-2 py-1 border rounded"
                      onClick={async()=>{
                        setVerifiedByEmail(myEmail);
                        setVerifiedByName(myName||(await getNameCached(myEmail))||prettyFromEmail(myEmail));
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5"/> I’m the verifier
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!!selectedBatch&&(
            <div className="border rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <QrCode className="w-4 h-4"/>
                <div className="font-semibold">Picked Labels → Stage</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                <label className="text-sm md:col-span-2">
                  <div className="text-xs font-semibold mb-1">Staging Location</div>
                  <input
                    className="border rounded px-3 py-2 w-full"
                    value={stagingLocation}
                    onChange={(e)=>setStagingLocation(e.target.value)}
                    placeholder={DEFAULT_STAGING_LOCATION}
                  />
                </label>
                <div className="text-sm bg-gray-50 border rounded p-2">
                  <div>
                    Picked (Recorded):{" "}
                    <b>
                      {qty3(pickedRecordedSum)} {uom||""}
                    </b>
                  </div>
                  <div>
                    Picked (Handled):{" "}
                    <b>
                      {qty3(pickedHandledSum)} {uom||""}
                    </b>
                  </div>
                  <div className="text-xs text-gray-600 mt-1">
                    <Info className="w-3.5 h-3.5 inline mr-1"/>
                    Only labels not yet staged for this DAEC|APOA|PO are listed.
                  </div>
                </div>
              </div>

              <div className="overflow-auto">
                <table className="min-w-[1040px] w-full border rounded">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="border p-2">
                        <input type="checkbox" checked={allSelected} onChange={toggleAll}/>
                      </th>
                      <th className="border p-2 text-left">Label UID</th>
                      <th className="border p-2">Location</th>
                      <th className="border p-2 text-right">Recorded Qty</th>
                      <th className="border p-2 text-right">Physical Qty</th>
                      <th className="border p-2">Ctn</th>
                      <th className="border p-2">Expiry</th>
                      <th className="border p-2">Retest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labels.length?(
                      labels.map((ln)=>(
                        <tr key={ln.id}>
                          <td className="border p-2 text-center">
                            <input type="checkbox" checked={selectedLabelIds.has(ln.id)} onChange={()=>toggleOne(ln.id)}/>
                          </td>
                          <td className="border p-2 font-mono text-xs">{ln.label_uid}</td>
                          <td className="border p-2">{ln.location_code}</td>
                          <td className="border p-2 text-right">
                            {qty3(ln._qty)} {uom||""}
                          </td>
                          <td className="border p-2 text-right">
                            {qty3(ln._physical_qty)} {uom||""}
                          </td>
                          <td className="border p-2">{ln.containers||0}</td>
                          <td className="border p-2">{ln.exp_date?fmtDT(ln.exp_date):"—"}</td>
                          <td className="border p-2">{ln.next_inspection_date?fmtDT(ln.next_inspection_date):"—"}</td>
                        </tr>
                      ))
                    ):(
                      <tr>
                        <td colSpan={8} className="text-center p-3 text-gray-500">
                          No remaining picked labels to stage.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                  disabled={saving||selectedLabelIds.size===0}
                  onClick={()=>{
                    if(!selectedSerial||!selectedApoa||!selectedPo){
                      toast.error("Pick DAEC, APOA and PO first.");
                      return;
                    }
                    if(!selectedMaterial||!selectedBatch){
                      toast.error("Pick Material and Batch.");
                      return;
                    }
                    const ids=Array.from(selectedLabelIds);
                    if(!ids.length){
                      toast.error("Select at least one picked label to stage.");
                      return;
                    }
                    const chosen=labels.filter((r)=>ids.includes(r.id));
                    if(!chosen.length){
                      toast.error("No valid labels selected.");
                      return;
                    }
                    const totalPhysical=chosen.reduce(
                      (s,r)=>s+num(r._physical_qty!=null?r._physical_qty:r._qty),
                      0
                    );
                    const labelText=chosen.map((r)=>r.label_uid).filter(Boolean).join(", ");
                    setEsignSnapshot({
                      serial_code:selectedSerial,
                      apoa_no:selectedApoa,
                      po_code:selectedPo,
                      ebr_no:ebrNo||"",
                      staging_location:stagingLocation||DEFAULT_STAGING_LOCATION,
                      staged_qty:totalPhysical,
                      uom:uom||"",
                      label_uids_text:labelText,
                      staged_by_name:myName||prettyFromEmail(myEmail)
                    });
                    setEsignError("");
                    setEsignOpen(true);
                  }}
                >
                  <Save className="w-4 h-4"/> {saving?"Saving…":"Stage Selected"}
                </button>
                <button
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border"
                  onClick={async()=>{
                    if(!selectedSerial||!selectedApoa||!selectedPo)return toast.error("Select DAEC/APOA/PO first.");
                    const group={serial_code:selectedSerial,apoa_no:selectedApoa,po_code:selectedPo};
                    const matRows=await getMaterialSummary(group);
                    const {data:lines}=await supabase
                      .from(STAGING_LABELS_VIEW)
                      .select("label_uid,staging_location,picked_for_ui,containers,exp_date,next_inspection_date")
                      .eq("serial_code",selectedSerial)
                      .eq("apoa_no",selectedApoa)
                      .eq("po_code",selectedPo)
                      .order("id",{ascending:true});
                    await exportToPdf(
                      {
                        serial_code:selectedSerial,
                        apoa_no:selectedApoa,
                        po_code:selectedPo,
                        ebr_no:ebrNo||"",
                        uom:uom||"KG",
                        staging_location:stagingLocation||DEFAULT_STAGING_LOCATION,
                        staged_by:myEmail,
                        staged_by_name:myName||prettyFromEmail(myEmail),
                        staged_at:new Date(),
                        materialRows:matRows
                      },
                      lines||[]
                    );
                  }}
                >
                  <FileText className="w-4 h-4"/> PDF
                </button>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Printer className="w-4 h-4"/> Print via PDF
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {tab==="preview"&&(
        <div className="space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            Preview is read-only and intended for reviewing staged groups, label-level details, and PDF outputs.
          </div>

          <div className="flex items-center gap-2">
            <Search className="w-4 h-4"/>
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Search by DAEC / APOA / PO"
              value={q}
              onChange={(e)=>setQ(e.target.value)}
              onKeyDown={(e)=>e.key==="Enter"&&loadPreview()}
            />
            <button className="border rounded px-3 py-2 text-sm" onClick={loadPreview} disabled={loadingPrev}>
              {loadingPrev?"Loading…":"Search"}
            </button>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[1200px] w-full border rounded">
              <thead className="bg-gray-50">
                <tr>
                  <th className="border p-2">DAEC</th>
                  <th className="border p-2">APOA</th>
                  <th className="border p-2">PO</th>
                  <th className="border p-2">EBR</th>
                  <th className="border p-2">Location</th>
                  <th className="border p-2 text-right">Staged (SUM)</th>
                  <th className="border p-2">Ctn</th>
                  <th className="border p-2">UOM</th>
                  <th className="border p-2 w-40">Actions</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((g)=>{
                  const isOpen=expanded.has(g.key);
                  const lines=linesByGroup.get(g.key)||[];
                  return (
                    <React.Fragment key={g.key}>
                      <tr>
                        <td className="border p-2 font-mono">{g.serial_code}</td>
                        <td className="border p-2">{g.apoa_no}</td>
                        <td className="border p-2">{g.po_code||"—"}</td>
                        <td className="border p-2">{g.ebr_no||"—"}</td>
                        <td className="border p-2">{g.location_text}</td>
                        <td className="border p-2 text-right">{qty3(g.sum_picked)}</td>
                        <td className="border p-2">{g.sum_ctn}</td>
                        <td className="border p-2">{g.uom||"KG"}</td>
                        <td className="border p-2">
                          <div className="flex items-center gap-2">
                            <button
                              className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                              onClick={()=>toggleExpand(g)}
                              title={isOpen?"Hide":"Show"}
                            >
                              {loadingLinesKey===g.key?(
                                <Loader2 className="w-4 h-4 animate-spin"/>
                              ):(
                                <ChevronsRight className={cls("w-4 h-4 transition-transform",isOpen&&"rotate-90")}/>
                              )}
                              <span className="text-xs">{isOpen?"Hide":"Details"}</span>
                            </button>
                            <button
                              className="inline-flex items-center gap-1 text-slate-800 hover:underline"
                              onClick={async()=>{
                                const matRows=await getMaterialSummary(g);
                                await exportToPdf(
                                  {
                                    serial_code:g.serial_code,
                                    apoa_no:g.apoa_no,
                                    po_code:g.po_code,
                                    ebr_no:g.ebr_no||"",
                                    uom:g.uom||"KG",
                                    staging_location:g.location_text,
                                    staged_by:g.staged_by,
                                    staged_by_name:(await getNameCached(g.staged_by))||prettyFromEmail(g.staged_by),
                                    staged_at:g.staged_at,
                                    materialRows:matRows
                                  },
                                  lines
                                );
                              }}
                            >
                              <FileText className="w-4 h-4"/> PDF
                            </button>
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Printer className="w-4 h-4"/> Print via PDF
                            </span>
                          </div>
                        </td>
                      </tr>
                      {isOpen&&(
                        <tr>
                          <td colSpan={9} className="border-l border-r border-b bg-gray-50 p-0">
                            <div className="p-3 space-y-3">
                              <div className="overflow-auto">
                                <table className="min-w-[820px] w-full text-sm border rounded bg-white">
                                  <thead>
                                    <tr>
                                      <th className="border p-2 text-left">Label UID</th>
                                      <th className="border p-2">Location</th>
                                      <th className="border p-2 text-right">Staged Qty</th>
                                      <th className="border p-2">Ctn</th>
                                      <th className="border p-2">Expiry</th>
                                      <th className="border p-2">Retest</th>
                                      <th className="border p-2">Staged At</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {lines.length?(
                                      lines.map((ln)=>(
                                        <tr key={ln.id}>
                                          <td className="border p-2 font-mono text-xs">{ln.label_uid}</td>
                                          <td className="border p-2">{ln.staging_location}</td>
                                          <td className="border p-2 text-right">{qty3(ln.picked_for_ui)}</td>
                                          <td className="border p-2">{ln.containers||0}</td>
                                          <td className="border p-2">{ln.exp_date?fmtDT(ln.exp_date):"—"}</td>
                                          <td className="border p-2">{ln.next_inspection_date?fmtDT(ln.next_inspection_date):"—"}</td>
                                          <td className="border p-2">{ln.staged_at?fmtDT(ln.staged_at):"—"}</td>
                                        </tr>
                                      ))
                                    ):(
                                      <tr>
                                        <td colSpan={7} className="border p-3 text-center text-gray-500">
                                          No lines.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {previewRows.length===0&&(
                  <tr>
                    <td colSpan={9} className="text-center p-4 text-gray-500">
                      No staging yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab==="history"&&(
        <div className="space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            History is read-only and intended for QA review, traceability, and downstream analytics.
          </div>

          <div className="flex items-center gap-2">
            <Search className="w-4 h-4"/>
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Search by DAEC / APOA / PO / Material / Label / Initials"
              value={historyQ}
              onChange={(e)=>setHistoryQ(e.target.value)}
              onKeyDown={(e)=>e.key==="Enter"&&loadHistory()}
            />
            <button className="border rounded px-3 py-2 text-sm" onClick={loadHistory} disabled={historyLoading}>
              {historyLoading?"Loading…":"Search"}
            </button>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[1200px] w-full border rounded">
              <thead className="bg-gray-50">
                <tr>
                  <th className="border p-2">Time</th>
                  <th className="border p-2">DAEC</th>
                  <th className="border p-2">APOA</th>
                  <th className="border p-2">PO</th>
                  <th className="border p-2">EBR</th>
                  <th className="border p-2">Material</th>
                  <th className="border p-2">Batch</th>
                  <th className="border p-2 text-right">Staged Qty</th>
                  <th className="border p-2">Location</th>
                  <th className="border p-2">Staged By / Initials</th>
                  <th className="border p-2 w-40">Label UID(s)</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((r)=>{
                  const isOpen=historyExpandedIds.has(r.id);
                  const labelCount=r.label_uids_text
                    ?r.label_uids_text.split(",").filter((x)=>x.trim().length).length
                    :0;
                  return (
                    <React.Fragment key={r.id}>
                      <tr>
                        <td className="border p-2 text-xs">{fmtDT(r.event_ts)}</td>
                        <td className="border p-2 font-mono text-xs">{r.serial_code}</td>
                        <td className="border p-2 text-xs">{r.apoa_no}</td>
                        <td className="border p-2 text-xs">{r.po_code||"—"}</td>
                        <td className="border p-2 text-xs">{r.ebr_no||"—"}</td>
                        <td className="border p-2 text-xs">{r.material_code||"—"}</td>
                        <td className="border p-2 text-xs">{r.item_batch_no||"—"}</td>
                        <td className="border p-2 text-right text-xs">
                          {qty3(r.staged_qty)} {r.uom||uom||""}
                        </td>
                        <td className="border p-2 text-xs">{r.staging_location||"—"}</td>
                        <td className="border p-2 text-xs">
                          <div className="flex flex-col gap-0.5">
                            <span>{r.signed_by_name||r.signed_by_email||"—"}</span>
                            <span className="text-[11px] text-slate-500">
                              Initials: {r.initials||"—"}
                            </span>
                            {r.remark&&(
                              <span className="text-[11px] text-slate-600">
                                Remark: {r.remark}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="border p-2 text-xs align-top">
                          {r.label_uids_text?(
                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-white text-[11px] hover:bg-slate-50"
                                title={isOpen?"Hide labels":"Show labels"}
                                onClick={()=>toggleHistoryExpand(r.id)}
                              >
                                <span role="img" aria-label="labels">🔍</span>
                                <span>View Labels</span>
                                {labelCount>0&&(
                                  <span className="ml-1 text-[10px] text-slate-500">
                                    ({labelCount})
                                  </span>
                                )}
                              </button>
                            </div>
                          ):"—"}
                        </td>
                      </tr>
                      {isOpen&&r.label_uids_text&&(
                        <tr>
                          <td colSpan={11} className="border-l border-r border-b bg-gray-50 p-0">
                            <div className="p-3">
                              <div className="text-[11px] text-slate-700 mb-1">
                                Label UID(s)
                              </div>
                              <div className="font-mono text-[11px] bg-white border rounded px-2 py-2 break-all whitespace-pre-wrap">
                                {r.label_uids_text}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {historyRows.length===0&&!historyLoading&&(
                  <tr>
                    <td colSpan={11} className="text-center p-4 text-gray-500">
                      No staging history yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {esignOpen&&(
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600"/>
                <h2 className="font-semibold text-sm">Confirm Staging E-Sign</h2>
              </div>
              <button
                className="text-xs px-2 py-1 rounded border"
                onClick={()=>{
                  if(esignBusy)return;
                  setEsignOpen(false);
                  setEsignError("");
                }}
              >
                Close
              </button>
            </div>

            <div className="text-xs text-slate-700 space-y-1 mb-3">
              <div>
                <b>Staged By:</b>{" "}
                {esignSnapshot?.staged_by_name||myName||prettyFromEmail(myEmail)||"—"}
              </div>
              <div>
                <b>DAEC / APOA / PO:</b>{" "}
                {esignSnapshot?.serial_code||selectedSerial||"—"} •{" "}
                {esignSnapshot?.apoa_no||selectedApoa||"—"} •{" "}
                {esignSnapshot?.po_code||selectedPo||"—"}
              </div>
              <div>
                <b>EBR No.:</b> {esignSnapshot?.ebr_no||ebrNo||"—"}
              </div>
              <div>
                <b>Staged Qty:</b>{" "}
                {qty3(esignSnapshot?.staged_qty||0)} {esignSnapshot?.uom||uom||""}
              </div>
              <div>
                <b>Location:</b>{" "}
                {esignSnapshot?.staging_location||stagingLocation||"—"}
              </div>
              <div className="flex items-start gap-1">
                <b className="mt-0.5">Label UID(s):</b>
                <span className="font-mono text-[11px] break-all">
                  {esignSnapshot?.label_uids_text||"—"}
                </span>
              </div>
            </div>

            <div className="border-t pt-3 space-y-2">
              <div className="text-xs text-slate-700 mb-1">
                Enter your initials to confirm this staging action. This will be stored in the audit trail.
              </div>
              <div className="flex gap-2">
                <label className="flex-1 text-xs">
                  <div className="font-semibold mb-1">Initials (required)</div>
                  <input
                    className="border rounded px-2 py-1 w-full text-sm"
                    value={esignInitials}
                    onChange={(e)=>setEsignInitials(e.target.value.toUpperCase())}
                    maxLength={6}
                  />
                </label>
                <label className="flex-1 text-xs">
                  <div className="font-semibold mb-1">Remark (optional)</div>
                  <input
                    className="border rounded px-2 py-1 w-full text-sm"
                    value={esignRemark}
                    onChange={(e)=>setEsignRemark(e.target.value)}
                    maxLength={120}
                  />
                </label>
              </div>
              {esignError&&(
                <div className="text-xs text-red-600">{esignError}</div>
              )}
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  className="text-xs px-3 py-1 rounded border"
                  disabled={esignBusy}
                  onClick={()=>{
                    if(esignBusy)return;
                    setEsignOpen(false);
                    setEsignError("");
                  }}
                >
                  Cancel
                </button>
                <button
                  className={cls(
                    "inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs text-white",
                    "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
                  )}
                  disabled={esignBusy}
                  onClick={async()=>{
                    if(!esignInitials.trim()){
                      setEsignError("Initials are required.");
                      return;
                    }
                    setEsignError("");
                    setEsignBusy(true);
                    try{
                      await doStage({
                        initials:esignInitials.trim(),
                        remark:esignRemark.trim()
                      });
                      setEsignOpen(false);
                      setEsignInitials("");
                      setEsignRemark("");
                      setEsignSnapshot(null);
                    }finally{
                      setEsignBusy(false);
                    }
                  }}
                >
                  {esignBusy?(
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin"/> Saving…
                    </>
                  ):(
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5"/> Confirm & Stage
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
