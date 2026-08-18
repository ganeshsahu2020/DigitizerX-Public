// src/components/submodules/dispensing/MaterialDispensing.jsx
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
  BadgeCheck,
  ChevronsRight,
  Edit3,
  Trash2,
  Scale,
  Info,
  Timer,
  Play,
  Square,
  CheckCircle2,
  XCircle,
  Download,
  Plus,
  X
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {getBalancesByArea}from "../../../utils/sampling.api";
import {useAuth}from "../../../contexts/AuthContext";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

import DX_LOGO from "@/assets/logo.png";

/* ---- toast helper: always after paint ---- */
const deferToast={
  success:(msg,opts)=>requestAnimationFrame(()=>toast.success(msg,opts)),
  error:(msg,opts)=>requestAnimationFrame(()=>toast.error(msg,opts)),
  promise:(p,cfg)=>requestAnimationFrame(()=>toast.promise(p,cfg)),
  show:(msg,opts)=>requestAnimationFrame(()=>toast(msg,opts)),
};

/* ---------------- label headers / branding ---------------- */
const LABEL_FORMAT_NO=import.meta.env.VITE_LABEL_FORMAT_NO||"Sample Format";
const LABEL_SOP_NO=import.meta.env.VITE_LABEL_SOP_NO||"Sample SOP NO.";
const COMPANY_NAME="DigitizerX";

/* ---------------- helpers ---------------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const num=(v)=>Number(v||0);
const qty3=(v)=>(Number.isFinite(Number(v))?Number(v).toFixed(3):"-");

const fmt3=(v,dash="—")=>{
  const n=Number(v);
  return Number.isFinite(n)?n.toFixed(3):dash;
};

const fmtDT=(v)=>{
  if(!v) return "-";
  try{
    const d=new Date(v);
    const p=(n)=>String(n).padStart(2,"0");
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }catch{
    return String(v);
  }
};

const todayYMD=()=>{
  const d=new Date();
  const p=(n)=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
};

const getTodayLocalYmd=()=>{
  const now=new Date();
  const p=(n)=>String(n).padStart(2,"0");
  return `${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())}`;
};

const balToken=(b)=>String(b?._uid??b?.id??b?._code??b?.balance_id??"");
const balanceUuid=(b)=>String(b?.id??b?._uid??"");

const formatBalanceText=(b)=>{
  if(!b) return "—";
  const id=b.balance_id??b._code??b._uid??b.id??b.code??b.description??"";
  const model=b.model??b.balance_model??b.description??"";
  const cap=b.capacity??b.balance_capacity??"";
  const uom=b.uom??b.balance_uom??"";
  return `${id}${model?` · ${model}`:""}${cap?` · cap ${fmt3(cap)} ${uom||""}`:""}`;
};

/* --- unit helpers --- */
const kgToUom=(kg,U)=>{
  switch((U||"").toUpperCase()){
    case "KG":return kg;
    case "G":return kg*1_000;
    case "MG":return kg*1_000_000;
    default:return kg;
  }
};
const LToUom=(L,U)=>(String(U).toUpperCase()==="ML"?L*1_000:L);

/* --------------- constants --------------- */
const STAGING_TABLE="disp_staging";
const RVP_VIEW="vw_disp_required_vs_picked_v2";
const DISP_TABLE="disp_dispensing";
const APOA_ITEMS="disp_area_po_assignment_items";
const DISP_AUDIT_TABLE="disp_dispensed_material_audit";
const DISP_AUDIT_VIEW="vw_dispensed_material_history_flat";

const MASS=new Set(["KG","G","MG"]);
const VOLUME=new Set(["L","ML"]);
const COUNT=new Set(["EA","EACH","NOS","PACKS","PK","PCS"]);

const ENABLE_BALANCE_SNAPSHOT=
  (import.meta.env.VITE_ENABLE_BALANCE_SNAPSHOT??"0")==="1";

/* ---------------- image helper ---------------- */
async function toDataURL(url){
  try{
    const blob=await(await fetch(url)).blob();
    const reader=new FileReader();
    return await new Promise((res)=>{
      reader.onload=()=>res(reader.result);
      reader.readAsDataURL(blob);
    });
  }catch{
    return null;
  }
}

/* ---- PO+Material key helper for preview status ---- */
const poMatKey=(serial,apoa,po,material,batch)=>
  [serial||"",apoa||"",po||"",material||"",batch||""].join("|");

/* ---------------- instructions modal ---------------- */
const InstructionsModal=({open,onClose})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Material Dispensing</div>
            <div className="text-sm text-white/90">
              Record container-wise dispensing against staged material with balance verification, GMP e-sign, labels, and audit trail.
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
              This screen converts staged material into dispensed container records for the selected
              DAEC, APOA, PO, material, and batch. Each container receives its own LBL-DSP label UID,
              time stamps, balance linkage, and GMP e-sign traceability.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected sequence</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select DAEC, APOA, and PO.</li>
                <li>Select the correct material and item batch.</li>
                <li>Choose a valid staged container or label.</li>
                <li>Select a weighing balance or enter manual balance code.</li>
                <li>Check daily verification for the chosen balance.</li>
                <li>Capture gross, tare, net, packs, or density details as applicable.</li>
                <li>Add each dispensed container into the session table.</li>
                <li>Review total dispensed, rejected, and remaining quantity.</li>
                <li>Complete GMP e-sign and save all session containers.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Create-focused behavior</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>This screen is primarily for new dispensing capture.</li>
                <li>Manage tab is optimized for transaction entry, not bulk review.</li>
                <li>Preview and History remain read-only review surfaces.</li>
                <li>Dispensing is controlled by required vs already-dispensed quantity.</li>
                <li>When required quantity is fulfilled, further create action is blocked.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Quantity controls</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Required quantity is the controlling quantity for dispensing completion.</li>
                <li>Reserved/Picked and Physical/Staged values are shown for operational context.</li>
                <li>Over-use and under-use are displayed explicitly.</li>
                <li>Variance against required quantity requires a reason before save.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">GMP expectation</div>
              <div>
                By confirming e-sign, the operator attests that the entered container-wise dispensing
                values, timestamps, balance usage, and rejection details are accurate and recorded in
                real time as per SOP.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* --------------- component --------------- */
export default function MaterialDispensing(){
  const {session}=useAuth()||{};
  const myEmail=session?.user?.email||"-";
  const myNameMeta=
    session?.user?.user_metadata?.full_name||
    session?.user?.user_metadata?.name||
    [session?.user?.user_metadata?.first_name,session?.user?.user_metadata?.last_name].filter(Boolean).join(" ")||
    "";

  const [logoDataUrl,setLogoDataUrl]=useState(null);
  const [helpOpen,setHelpOpen]=useState(false);

  useEffect(()=>{
    (async()=>setLogoDataUrl(await toDataURL(DX_LOGO)))();
  },[]);

  /* tabs */
  const [tab,setTab]=useState("manage");

  /* e-sign modal state */
  const [esignOpen,setEsignOpen]=useState(false);
  const [esignInitials,setEsignInitials]=useState("");
  const [esignRemark,setEsignRemark]=useState("");
  const [esignBusy,setEsignBusy]=useState(false);

  /* keys */
  const [serials,setSerials]=useState([]);
  const [selectedSerial,setSelectedSerial]=useState("");
  const [apoaList,setApoaList]=useState([]);
  const [selectedApoa,setSelectedApoa]=useState("");
  const [poOptions,setPoOptions]=useState([]);
  const [selectedPo,setSelectedPo]=useState("");

  /* per-PO material completion */
  const [poStatusMap,setPoStatusMap]=useState({});

  /* product / ebr */
  const [productName,setProductName]=useState("");
  const [ebrNo,setEbrNo]=useState("");

  /* materials & batches */
  const [materials,setMaterials]=useState([]);
  const [selectedMaterial,setSelectedMaterial]=useState("");
  const [batches,setBatches]=useState([]);
  const [selectedBatch,setSelectedBatch]=useState("");
  const [uom,setUom]=useState("");

  /* labels (staged containers) */
  const [labels,setLabels]=useState([]);
  const [selectedLabelId,setSelectedLabelId]=useState(null);

  /* area → balances */
  const [areaUid,setAreaUid]=useState("");
  const [balances,setBalances]=useState([]);
  const [selectedBalance,setSelectedBalance]=useState(null);
  const [manualBalance,setManualBalance]=useState("");

  /* daily verification state */
  const [checkingDaily,setCheckingDaily]=useState(false);
  const [dailyStatus,setDailyStatus]=useState({ok:null,effective_date:null});

  /* required vs staged + already dispensed */
  const [requiredQty,setRequiredQty]=useState(0);
  const [stagedQtySum,setStagedQtySum]=useState(0);
  const [dispensedSoFar,setDispensedSoFar]=useState(0);
  const [rejectedSoFar,setRejectedSoFar]=useState(0);

  /* session lock */
  const [lockedKey,setLockedKey]=useState("");
  const currentKey=`${selectedSerial}|${selectedApoa}|${selectedPo}`;

  /* editor fields (single container) */
  const [mode,setMode]=useState("standard");
  const [gross,setGross]=useState("");
  const [tare,setTare]=useState("");
  const [net,setNet]=useState("");
  const [packsCount,setPacksCount]=useState("");
  const [density,setDensity]=useState("");
  const [volCalc,setVolCalc]=useState("");
  const [rejectedQty,setRejectedQty]=useState("");
  const [rejectReason,setRejectReason]=useState("");
  const [overUnderReason,setOverUnderReason]=useState("");
  const [dispStart,setDispStart]=useState(null);
  const [dispEnd,setDispEnd]=useState(null);
  const [loading,setLoading]=useState(false);

  /* saving state */
  const [saving,setSaving]=useState(false);

  /* basket */
  const [weighments,setWeighments]=useState([]);
  const [editIdx,setEditIdx]=useState(-1);

  /* preview */
  const [q,setQ]=useState("");
  const [loadingPrev,setLoadingPrev]=useState(false);
  const [rows,setRows]=useState([]);
  const [expanded,setExpanded]=useState(new Set());
  const [loadingLinesKey,setLoadingLinesKey]=useState("");

  /* preview: required vs dispensed by material for each PO */
  const [poMaterialReq,setPoMaterialReq]=useState({});
  const [reqLoaded,setReqLoaded]=useState(new Set());
  const [loadingPoKey,setLoadingPoKey]=useState("");

  /* audit history tab */
  const [histQ,setHistQ]=useState("");
  const [histRows,setHistRows]=useState([]);
  const [histLoading,setHistLoading]=useState(false);

  /* bridge: Preview → Edit in Manage */
  const [pendingEdit,setPendingEdit]=useState(null);

  /* utils */
  const clearEntryFields=()=>{
    setGross("");setTare("");setNet("");
    setPacksCount("");
    setRejectedQty("");setRejectReason("");
    setDispStart(null);setDispEnd(null);
  };
  const clearAllSession=()=>{
    clearEntryFields();
    setWeighments([]);setEditIdx(-1);setOverUnderReason("");
  };

  /* ----------------- loaders ----------------- */

  const loadSerials=async()=>{
    setLoading(true);
    try{
      const {data:staging,error:stagingErr}=await supabase
        .from(STAGING_TABLE)
        .select("serial_code")
        .order("serial_code",{ascending:false});

      if(stagingErr) throw stagingErr;

      const uniq=Array.from(
        new Set((staging||[]).map((d)=>d.serial_code))
      ).filter(Boolean);

      if(!uniq.length){
        setSerials([]);
        setSelectedSerial("");
        return;
      }

      let filtered=uniq;

      try{
        const {data:rvp,error:rvpErr}=await supabase
          .from(RVP_VIEW)
          .select("serial_code,apoa_no,po_code,material_code,item_batch_no,required_qty")
          .in("serial_code",uniq);

        if(rvpErr) throw rvpErr;

        const {data:disp,error:dispErr}=await supabase
          .from(DISP_TABLE)
          .select("serial_code,apoa_no,po_code,material_code,item_batch_no,net_qty,qty_packs")
          .in("serial_code",uniq);

        if(dispErr) throw dispErr;

        const dispMap=new Map();
        for(const row of disp||[]){
          const key=[
            row.serial_code||"",
            row.apoa_no||"",
            row.po_code||"",
            row.material_code||"",
            row.item_batch_no||""
          ].join("|");
          const prev=dispMap.get(key)||0;
          dispMap.set(key,prev+num(row.net_qty??row.qty_packs??0));
        }

        const openSerials=new Set();
        const seenSerials=new Set();

        for(const row of rvp||[]){
          const serial=row.serial_code;
          if(!serial) continue;
          seenSerials.add(serial);

          const required=num(row.required_qty);
          if(required<=0) continue;

          const key=[
            row.serial_code||"",
            row.apoa_no||"",
            row.po_code||"",
            row.material_code||"",
            row.item_batch_no||""
          ].join("|");
          const dispensed=dispMap.get(key)||0;

          if(dispensed<required-0.0005){
            openSerials.add(serial);
          }
        }

        filtered=uniq.filter(
          (s)=>openSerials.has(s)||!seenSerials.has(s)
        );
      }catch(e2){
        console.warn(
          "[dispensing] DAEC filter by RVP+DISP failed; showing all serials.",
          e2?.message||e2
        );
        filtered=uniq;
      }

      setSerials(filtered);

      if(filtered.length===1){
        setSelectedSerial(filtered[0]);
      }else if(!filtered.includes(selectedSerial)){
        setSelectedSerial("");
      }
    }catch(e){
      deferToast.error(e.message||"Failed to load DAEC serials");
      setSerials([]);
      setSelectedSerial("");
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{
    loadSerials();
  },[]);

  useEffect(()=>{
    setApoaList([]);setSelectedApoa("");
    setPoOptions([]);setSelectedPo("");
    setProductName("");setEbrNo("");
    setMaterials([]);setSelectedMaterial("");
    setBatches([]);setSelectedBatch("");
    setLabels([]);setSelectedLabelId(null);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    if(!selectedSerial) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(STAGING_TABLE)
          .select("apoa_no")
          .eq("serial_code",selectedSerial);
        if(error) throw error;
        const uniq=Array.from(new Set((data||[]).map((d)=>d.apoa_no))).filter(Boolean);
        setApoaList(uniq);
      }catch(e){
        deferToast.error(e.message||"Failed to load APOA");
      }
    })();
  },[selectedSerial]);

  useEffect(()=>{
    setPoOptions([]);setSelectedPo("");
    setProductName("");setEbrNo("");
    setMaterials([]);setSelectedMaterial("");
    setBatches([]);setSelectedBatch("");
    setLabels([]);setSelectedLabelId(null);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    setPoStatusMap({});
    if(!selectedSerial||!selectedApoa) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(STAGING_TABLE)
          .select("po_code")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa);
        if(error) throw error;
        const uniq=Array.from(new Set((data||[]).map((d)=>d.po_code))).filter(Boolean);
        setPoOptions(uniq);
      }catch(e){
        deferToast.error(e.message||"Failed to load materials");
      }
    })();
  },[selectedApoa,selectedSerial]);

  useEffect(()=>{
    if(!selectedSerial||!selectedApoa||!poOptions.length) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(RVP_VIEW)
          .select("po_code,material_code,item_batch_no,required_qty,picked_qty")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .in("po_code",poOptions);
        if(error) throw error;
        const map={};
        for(const row of data||[]){
          const key=row.po_code;
          if(!key) continue;
          const required=num(row.required_qty);
          const picked=num(row.picked_qty);
          let agg=map[key]||{completed:0,total:0};
          agg.total++;
          if(required>0&&picked>=required-0.0005){
            agg.completed++;
          }
          map[key]=agg;
        }
        setPoStatusMap(map);
      }catch(e){
        console.warn("[dispensing] failed to compute PO status",e?.message||e);
      }
    })();
  },[selectedSerial,selectedApoa,poOptions.join("|")]);

  useEffect(()=>{
    setProductName("");setEbrNo("");
    setMaterials([]);setSelectedMaterial("");
    setBatches([]);setSelectedBatch("");
    setLabels([]);setSelectedLabelId(null);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    if(!selectedSerial||!selectedApoa||!selectedPo) return;
    (async()=>{
      try{
        const {data}=await supabase
          .from(APOA_ITEMS)
          .select("product_name, ebr_no")
          .eq("po_code",selectedPo)
          .limit(1);
        setProductName(data?.[0]?.product_name||"");
        setEbrNo(data?.[0]?.ebr_no||"");
      }catch{/* ignore */}
    })();
  },[selectedPo,selectedApoa,selectedSerial]);

  useEffect(()=>{
    setMaterials([]);setSelectedMaterial("");
    setBatches([]);setSelectedBatch("");
    setLabels([]);setSelectedLabelId(null);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    if(!selectedSerial||!selectedApoa||!selectedPo) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(STAGING_TABLE)
          .select("material_code, material_name, uom")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .eq("po_code",selectedPo);
        if(error) throw error;
        const map=new Map();
        for(const r of (data||[])){
          const k=r.material_code;
          if(!k) continue;
          if(!map.has(k)) map.set(k,{code:k,name:r.material_name||"",uom:r.uom||""});
        }
        setMaterials(Array.from(map.values()).sort((a,b)=>a.code.localeCompare(b.code)));
      }catch(e){
        deferToast.error(e.message||"Failed to load materials");
      }
    })();
  },[selectedPo,selectedApoa,selectedSerial]);

  useEffect(()=>{
    setBatches([]);setSelectedBatch("");
    setLabels([]);setSelectedLabelId(null);
    setUom("");setRequiredQty(0);setStagedQtySum(0);setDispensedSoFar(0);setRejectedSoFar(0);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    if(!selectedMaterial) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(STAGING_TABLE)
          .select("item_batch_no, uom")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .eq("po_code",selectedPo)
          .eq("material_code",selectedMaterial);
        if(error) throw error;
        const uniq=Array.from(new Set((data||[]).map((d)=>d.item_batch_no))).filter(Boolean);
        setBatches(uniq);
        const firstUom=data?.find((x)=>x.uom)?.uom||
          materials.find((m)=>m.code===selectedMaterial)?.uom||"";
        setUom(firstUom||"");
      }catch(e){
        deferToast.error(e.message||"Failed to load batches");
      }
    })();
  },[selectedMaterial]);

  useEffect(()=>{
    setLabels([]);setSelectedLabelId(null);
    setRequiredQty(0);setStagedQtySum(0);setDispensedSoFar(0);setRejectedSoFar(0);
    setAreaUid("");setBalances([]);setSelectedBalance(null);
    setDailyStatus({ok:null,effective_date:null});
    clearAllSession();
    if(!selectedBatch) return;
    (async()=>{
      try{
        const {data:staged,error:sErr}=await supabase
          .from(STAGING_TABLE)
          .select("id,label_uid,containers,physical_qty,exp_date,next_inspection_date,staging_location,material_name")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .eq("po_code",selectedPo)
          .eq("material_code",selectedMaterial)
          .eq("item_batch_no",selectedBatch)
          .order("id",{ascending:true});
        if(sErr) throw sErr;
        setLabels(staged||[]);
        const a=staged?.[0]?.staging_location||"";
        setAreaUid(a||"");

        const {data:rvp}=await supabase
          .from(RVP_VIEW)
          .select("required_qty,picked_qty")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .eq("po_code",selectedPo)
          .eq("material_code",selectedMaterial)
          .eq("item_batch_no",selectedBatch)
          .limit(1);
        setRequiredQty(num(rvp?.[0]?.required_qty));
        setStagedQtySum(num(rvp?.[0]?.picked_qty));

        const {data:agg}=await supabase
          .from(DISP_TABLE)
          .select("net_qty, qty_packs, uom")
          .eq("serial_code",selectedSerial)
          .eq("apoa_no",selectedApoa)
          .eq("po_code",selectedPo)
          .eq("material_code",selectedMaterial)
          .eq("item_batch_no",selectedBatch);
        const total=(agg||[]).reduce((a,r)=>a+num(r.net_qty??r.qty_packs??0),0);
        setDispensedSoFar(total);
      }catch(e){
        deferToast.error(e.message||"Failed to load staged labels / RVP");
      }
    })();
  },[selectedBatch]);

  useEffect(()=>{
    (async()=>{
      if(!areaUid){
        setBalances([]);setSelectedBalance(null);setDailyStatus({ok:null,effective_date:null});
        return;
      }
      try{
        const {data,balanceError}=await getBalancesByArea(areaUid);
        if(balanceError){
          console.warn("[dispensing] getBalancesByArea error:",balanceError);
          setBalances([]);setSelectedBalance(null);setDailyStatus({ok:null,effective_date:null});
          return;
        }
        const bals=data||[];
        const today0=new Date();today0.setHours(0,0,0,0);
        const filtered=(bals||[]).filter((b)=>{
          const stat=(b.status||b.balance_status||"").toLowerCase();
          const isActive=!stat||stat==="active";
          const due=b.stamping_due_on||b.stamping_due_date||b.valid_till||null;
          const okStamp=!due||new Date(due).getTime()>=today0.getTime();
          return isActive&&okStamp;
        });
        setBalances(filtered||[]);
        if(selectedBalance){
          const again=(filtered||[]).find((b)=>balToken(b)===balToken(selectedBalance));
          if(!again){setSelectedBalance(null);setDailyStatus({ok:null,effective_date:null});}
        }
      }catch(e){
        console.warn("Balance load failed:",e?.message||e);
        setBalances([]);setSelectedBalance(null);setDailyStatus({ok:null,effective_date:null});
      }
    })();
  },[areaUid]);

  /* ----------------- DAILY VERIFICATION ----------------- */
  const isDailyVerifNotConfigured=(err)=>{
    const msg=(err?.message||"").toLowerCase();
    return (
      msg.includes("fn_require_daily_verification")&&
      (msg.includes("does not exist")||msg.includes("not found"))
    );
  };

  const ensureDailyVerificationDone=async(balanceId)=>{
    const id=String(balanceId||"").trim();
    if(!id){
      console.warn("[dispensing] No balanceId passed to ensureDailyVerificationDone");
      return null;
    }

    const businessDate=getTodayLocalYmd();

    try{
      const {data,error}=await supabase.rpc("fn_require_daily_verification",{
        p_balance_id:id,
        p_business_date:businessDate,
      });

      if(error){
        if(isDailyVerifNotConfigured(error)){
          console.warn("[dispensing] Daily verification RPC not configured; skipping hard gate.");
          setDailyStatus({ok:null,effective_date:null});
          return null;
        }

        console.error("[dispensing] fn_require_daily_verification error",error);
        throw error;
      }

      const record=data;
      if(!record){
        setDailyStatus({ok:false,effective_date:null});
        throw new Error("No verified Daily Verification entry found today for this balance.");
      }

      const eff=record.date||record.effective_date||record.created_at||null;
      setDailyStatus({ok:true,effective_date:eff});
      return eff;
    }catch(err){
      console.error("[dispensing] daily_verification_log check failed",err);
      if(!/No verified Daily Verification entry/.test(err?.message||"")){
        setDailyStatus({ok:false,effective_date:null});
      }
      throw new Error(
        err?.message||
        "Daily verification check failed. Please contact QA/IT to verify configuration."
      );
    }
  };

  const snapshotBalance=async(ok,effDate)=>{
    if(!ENABLE_BALANCE_SNAPSHOT) return;
    try{
      const stampDue=
        selectedBalance?.stamping_due_on||
        selectedBalance?.stamping_due_date||
        selectedBalance?.valid_till||
        null;

      await supabase.from("disp_balance_snapshot").insert([{
        serial_code:selectedSerial||null,
        apoa_no:selectedApoa||null,
        po_code:selectedPo||null,
        balance_code:
          selectedBalance?.balance_id||
          selectedBalance?._code||
          selectedBalance?._uid||
          selectedBalance?.id||
          manualBalance||
          null,
        balance_model:selectedBalance?.model||selectedBalance?.description||null,
        daily_verified_at:effDate||null,
        calibrated_at:null,
        stamping_due_date:stampDue||null,
        validated_ok:ok,
        validated_at:new Date().toISOString(),
      }]);
    }catch{/* ignore */}
  };

  const runDailyCheck=async()=>{
    if(!selectedBalance){
      deferToast.error("Select a balance first.");
      return;
    }
    const balanceId=balanceUuid(selectedBalance);
    if(!balanceId){
      deferToast.error("Balance identifier (UUID) missing.");
      return;
    }
    setCheckingDaily(true);
    try{
      const eff=await ensureDailyVerificationDone(balanceId);
      if(ENABLE_BALANCE_SNAPSHOT){
        await snapshotBalance(true,eff);
      }
      deferToast.success("Daily verification is done for today.");
    }catch(e){
      console.error("[dispensing] runDailyCheck error:",e);
      deferToast.error(e?.message||"Daily verification not done for today.");
    }finally{
      setCheckingDaily(false);
    }
  };

  useEffect(()=>{
    if(!lockedKey) return;
    if(lockedKey!==currentKey){
      setLockedKey("");
      clearAllSession();
    }
  },[selectedSerial,selectedApoa,selectedPo]);

  /* ----------------- derived ----------------- */
  const matName=useMemo(
    ()=>materials.find((m)=>m.code===selectedMaterial)?.name||labels?.[0]?.material_name||"",
    [materials,selectedMaterial,labels]
  );

  const uomBucket=useMemo(()=>{
    const U=(uom||"").toUpperCase();
    if(MASS.has(U)) return "MASS";
    if(VOLUME.has(U)) return "VOLUME";
    if(COUNT.has(U)) return "COUNT";
    return "OTHER";
  },[uom]);

  const physicalStagedTotal=useMemo(
    ()=>labels.reduce((a,l)=>a+num(l.physical_qty||0),0),
    [labels]
  );

  const sessionTotal=useMemo(
    ()=>weighments.reduce((a,w)=>a+num(w.net_qty??w.qty_packs??0),0),
    [weighments]
  );

  const sessionRejectedTotal=useMemo(
    ()=>weighments.reduce((a,w)=>a+num(w.rejected_qty||0),0),
    [weighments]
  );

  const totalDispensed=useMemo(
    ()=>dispensedSoFar+sessionTotal,
    [dispensedSoFar,sessionTotal]
  );

  const totalRejected=useMemo(
    ()=>rejectedSoFar+sessionRejectedTotal,
    [rejectedSoFar,sessionRejectedTotal]
  );

  const remainingQty=Math.max(0,num(requiredQty)-totalDispensed);

  const totalVsRequired=useMemo(
    ()=>+(totalDispensed-requiredQty).toFixed(3),
    [totalDispensed,requiredQty]
  );

  const needOverUnderReason=Math.abs(totalVsRequired)>0.0005;

  const overUseQty=useMemo(
    ()=>Math.max(0,totalDispensed-requiredQty),
    [totalDispensed,requiredQty]
  );

  const underUseQty=useMemo(
    ()=>Math.max(0,requiredQty-totalDispensed),
    [requiredQty,totalDispensed]
  );

  const grossKg=useMemo(()=>num(gross),[gross]);
  const tareKg=useMemo(()=>num(tare),[tare]);
  const densityVal=useMemo(()=>num(density),[density]);

  const netKgComputed=useMemo(()=>{
    if(uomBucket==="VOLUME") return Math.max(0,grossKg-tareKg);
    if(uomBucket==="MASS"&&mode!=="gross") return Math.max(0,grossKg-tareKg);
    const typed=num(net);
    return typed>0?typed:Math.max(0,grossKg-tareKg);
  },[uomBucket,mode,grossKg,tareKg,net]);

  const volLComputed=useMemo(()=>{
    if(uomBucket!=="VOLUME") return null;
    if(densityVal<=0) return null;
    const v=netKgComputed/densityVal;
    return Number.isFinite(v)&&v>0?+v.toFixed(3):null;
  },[uomBucket,densityVal,netKgComputed]);

  /* ----------------- balance capture ----------------- */
  const captureFromBalance=async(setter)=>{
    try{
      if(!("serial" in navigator)){
        toast.error("Web Serial not supported in this browser.");
        return;
      }
      const port=await navigator.serial.requestPort();
      await port.open({baudRate:9600});
      const reader=port.readable.getReader();
      const decoder=new TextDecoder();
      let buf="";
      const t0=Date.now();
      while(Date.now()-t0<2500){
        const {value,done}=await reader.read();
        if(done) break;
        buf+=decoder.decode(value||new Uint8Array());
        const m=buf.match(/-?\d+(?:\.\d+)?/);
        if(m){setter(m[0]);break;}
        if(/\r?\n/.test(buf)) buf="";
      }
      reader.releaseLock();
      await port.close();
    }catch(e){
      deferToast.error(e?.message||"Capture failed");
    }
  };

  /* ----------------- session weighments ----------------- */
  const addOrUpdateWeighment=()=>{
    if(!selectedLabelId) return deferToast.error("Select a staged label/container.");
    if(remainingQty<=0) return deferToast.error(
      "Required quantity is already fulfilled for this material & batch. Further dispensing is locked."
    );

    const labelRow=labels.find((l)=>l.id===selectedLabelId);
    if(!labelRow) return deferToast.error("Invalid label selection.");

    const U=(uom||"").toUpperCase();
    let qtyForDB=0;
    let volLForLabel=null;

    if(uomBucket==="MASS"){
      const nKg=netKgComputed;
      if(nKg<=0) return deferToast.error("Enter valid weights (G & T) or Net Wt.).");
      qtyForDB=kgToUom(nKg,U);
    }else if(uomBucket==="VOLUME"){
      if(!volLComputed) return deferToast.error("Enter G, T and Density (kg/L).");
      volLForLabel=volLComputed;
      qtyForDB=LToUom(volLComputed,U);
    }else if(uomBucket==="COUNT"){
      qtyForDB=num(packsCount);
      if(qtyForDB<=0) return deferToast.error("Enter number of packs.");
    }

    if(remainingQty>0&&qtyForDB>remainingQty){
      deferToast.show("This exceeds remaining required qty, but will be added.",{icon:"⚠️"});
    }

    const uniqueSuffix=`${String(Date.now()).slice(-6)}-${Math.random().toString(36).slice(2,6).toUpperCase()}`;

    const sourceUid=labelRow.label_uid||"";
    let baseUid=sourceUid.replace(/^LBL-GRN/,"LBL-DSP");
    if(!/^LBL-DSP/.test(baseUid)){
      baseUid=`LBL-DSP-${sourceUid||"GEN"}`;
    }
    const dispLabelUid=`${baseUid}-${uniqueSuffix}`;

    const entry={
      id:crypto.randomUUID(),
      mode,
      gross_wt:(uomBucket!=="COUNT")?(gross?num(gross):null):null,
      tare_wt:(uomBucket!=="COUNT")?(tare?num(tare):null):null,
      net_qty:uomBucket==="COUNT"?null:qtyForDB,
      qty_packs:uomBucket==="COUNT"?qtyForDB:null,
      vol_calc:volLForLabel,
      density_kg_per_L:uomBucket==="VOLUME"&&densityVal>0?densityVal:null,
      rejected_qty:rejectedQty?num(rejectedQty):0,
      reject_reason:rejectReason||null,
      source_label_uid:labelRow.label_uid,
      disp_label_uid:dispLabelUid,
      started_at:dispStart||new Date(),
      ended_at:dispEnd||new Date(),
      container_no:0,
    };

    let toastKind="success";
    let toastMsg="";

    setWeighments((prev)=>{
      const next=[...prev];

      if(editIdx>=0&&editIdx<next.length){
        next[editIdx]={...next[editIdx],...entry};
        toastMsg="Container updated.";
        return next;
      }

      if(next.some((x)=>x.disp_label_uid===dispLabelUid)){
        toastKind="error";
        toastMsg="Duplicate container UID generated; try again.";
        return prev;
      }

      next.push(entry);
      toastMsg="Container added.";
      return next;
    });

    if(toastMsg) deferToast[toastKind](toastMsg);

    setEditIdx(-1);
    clearEntryFields();
  };

  const loadWeighmentToEditor=(idx)=>{
    const w=weighments[idx];
    if(!w) return;
    setMode(w.mode);
    setGross(w.gross_wt??"");
    setTare(w.tare_wt??"");
    setNet("");
    setPacksCount(w.qty_packs??"");
    setDensity(w.density_kg_per_L??"");
    setVolCalc(w.vol_calc??"");
    setRejectedQty(w.rejected_qty??"");
    setRejectReason(w.reject_reason??"");
    setDispStart(w.started_at?new Date(w.started_at):null);
    setDispEnd(w.ended_at?new Date(w.ended_at):null);
    setEditIdx(idx);
  };

  const removeWeighment=(idx)=>{
    setWeighments((prev)=>prev.filter((_,i)=>i!==idx));
    setEditIdx(-1);
  };

  /* ----------------- DB save ----------------- */
  const reloadLabelsForCurrentMat=async()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedMaterial||!selectedBatch) return;
    const {data}=await supabase
      .from(STAGING_TABLE)
      .select("id,label_uid,containers,physical_qty,exp_date,next_inspection_date,staging_location,material_name")
      .eq("serial_code",selectedSerial)
      .eq("apoa_no",selectedApoa)
      .eq("po_code",selectedPo)
      .eq("material_code",selectedMaterial)
      .eq("item_batch_no",selectedBatch)
      .order("id",{ascending:true});
    setLabels(data||[]);
    const a=data?.[0]?.staging_location||"";
    setAreaUid(a||"");
  };

  const reloadDispensedSoFar=async()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedMaterial||!selectedBatch) return;
    const {data:agg}=await supabase
      .from(DISP_TABLE)
      .select("net_qty, qty_packs, uom, rejected_qty")
      .eq("serial_code",selectedSerial)
      .eq("apoa_no",selectedApoa)
      .eq("po_code",selectedPo)
      .eq("material_code",selectedMaterial)
      .eq("item_batch_no",selectedBatch);

    const totalDisp=(agg||[]).reduce(
      (a,r)=>a+num(r.net_qty??r.qty_packs??0),
      0
    );
    const totalRej=(agg||[]).reduce(
      (a,r)=>a+num(r.rejected_qty||0),
      0
    );

    setDispensedSoFar(totalDisp);
    setRejectedSoFar(totalRej);
  };

  const doSave=async(esign)=>{
    const initials=(esign?.initials||"").trim();
    const remark=(esign?.remark||"").trim();

    if(!selectedSerial||!selectedApoa||!selectedPo) return toast.error("Pick DAEC, APOA & PO first.");
    if(!selectedMaterial||!selectedBatch) return toast.error("Pick Material & Batch.");
    if(!uom) return toast.error("UOM missing.");
    if(!weighments.length) return toast.error("Add at least one weighed container.");
    if(!initials) return toast.error("Enter your initials to sign.");

    const balance_code=
      selectedBalance
        ?(selectedBalance.balance_id??selectedBalance._code??selectedBalance._uid??selectedBalance.id)
        :(manualBalance||null);

    if(selectedBalance){
      try{
        const balanceId=balanceUuid(selectedBalance);
        if(!balanceId) throw new Error("Balance identifier (UUID) missing.");
        await ensureDailyVerificationDone(balanceId);
      }catch(e){
        return toast.error(e?.message||"Daily verification not done for today.");
      }
    }

    if(needOverUnderReason&&!overUnderReason.trim()) return toast.error("Enter Reason for Excess/Less Quantity against Required Quantity.");

    let baseContainerNo=0;
    try{
      const {data:existing}=await supabase
        .from(DISP_TABLE)
        .select("container_no")
        .eq("serial_code",selectedSerial)
        .eq("apoa_no",selectedApoa)
        .eq("po_code",selectedPo)
        .eq("material_code",selectedMaterial)
        .eq("item_batch_no",selectedBatch);

      baseContainerNo=(existing||[]).reduce(
        (max,row)=>Math.max(max,Number(row.container_no||0)),
        0
      );
    }catch(e){
      console.warn("[dispensing] failed to read existing container_no",e?.message||e);
    }

    const payloads=weighments.map((w,idx)=>({
      serial_code:selectedSerial,
      apoa_no:selectedApoa,
      po_code:selectedPo,
      product_name:productName||null,
      ebr_no:ebrNo||null,
      material_code:selectedMaterial,
      material_name:matName||null,
      item_batch_no:selectedBatch,
      uom:(uom||"").toUpperCase(),
      label_uid:w.disp_label_uid,
      mode:w.mode,
      gross_wt:w.gross_wt,
      tare_wt:w.tare_wt,
      net_qty:w.net_qty,
      qty_packs:w.qty_packs,
      density_kg_per_l:w.density_kg_per_L??null,
      vol_calc:w.vol_calc??null,
      rejected_qty:w.rejected_qty,
      reject_reason:w.reject_reason,
      diff_reason:needOverUnderReason?overUnderReason:null,
      balance_code,
      staged_location:labels.find((l)=>l.label_uid===w.source_label_uid)?.staging_location||null,
      disp_started_at:w.started_at,
      disp_ended_at:w.ended_at,
      dispensed_by:myEmail,
      dispensed_by_name:myNameMeta||myEmail,
      container_no:baseContainerNo+idx+1,
    }));

    const auditContainers=weighments.map((w,idx)=>({
      container_no:baseContainerNo+idx+1,
      source_label_uid:w.source_label_uid,
      disp_label_uid:w.disp_label_uid,
      dispensed_qty:num(w.net_qty??w.qty_packs??0),
      rejected_qty:num(w.rejected_qty||0),
      uom:(uom||"").toUpperCase(),
      started_at:w.started_at,
      ended_at:w.ended_at,
    }));

    setSaving(true);
    try{
      const {error}=await supabase
        .from(DISP_TABLE)
        .insert(payloads,{returning:"minimal"});
      if(error){
        if(error.code==="23505"||/duplicate key value/i.test(error.message||"")){
          throw new Error("Duplicate label UID. It looks like the same container was saved twice. Each dispensed container needs a unique UID.");
        }
        throw error;
      }

      try{
        const remarkParts=[];
        if(overUnderReason?.trim()){
          remarkParts.push(`Variance: ${overUnderReason.trim()}`);
        }
        if(remark){
          remarkParts.push(remark);
        }
        const auditRemark=remarkParts.join(" | ")||null;

        await supabase.from(DISP_AUDIT_TABLE).insert([{
          event_type:"DISPENSED",
          serial_code:selectedSerial,
          apoa_no:selectedApoa,
          po_code:selectedPo,
          ebr_no:ebrNo||null,
          product_name:productName||null,
          material_code:selectedMaterial,
          material_name:matName||null,
          item_batch_no:selectedBatch,
          dispensed_by_email:myEmail,
          dispensed_by_name:myNameMeta||myEmail,
          dispensed_initials:initials,
          remark:auditRemark,
          containers:auditContainers,
          created_by:session?.user?.id||null,
        }]);
      }catch(e){
        console.warn("[dispensing] audit insert failed",e?.message||e);
      }

      if(!lockedKey) setLockedKey(currentKey);
      toast.success("Saved.");
      clearAllSession();

      reloadLabelsForCurrentMat();
      reloadDispensedSoFar();
      loadPreview();
      if(tab==="history"){
        loadHistory();
      }
    }catch(e){
      deferToast.error(e?.message||"Save failed");
    }finally{
      setSaving(false);
    }
  };

  /* ----------------- preview history ----------------- */
  const loadPreview=async()=>{
    setLoadingPrev(true);
    try{
      let qBase=supabase
        .from(DISP_TABLE)
        .select(
          "id,serial_code,apoa_no,po_code,product_name,ebr_no,material_code,material_name,item_batch_no,uom,label_uid,mode,gross_wt,tare_wt,net_qty,qty_packs,rejected_qty,balance_code,disp_started_at,disp_ended_at,dispensed_by,dispensed_by_name"
        )
        .order("disp_ended_at",{ascending:false})
        .limit(2000);
      if(q&&q.trim().length>1){
        qBase=qBase.or(
          `serial_code.ilike.%${q}%,apoa_no.ilike.%${q}%,po_code.ilike.%${q}%,material_code.ilike.%${q}%,item_batch_no.ilike.%${q}%`
        );
      }
      const {data,error}=await qBase;
      if(error) throw error;
      setRows(data||[]);
    }catch(e){
      deferToast.error(e.message||"Failed to load history");
    }finally{
      setLoadingPrev(false);
    }
  };
  useEffect(()=>{loadPreview();},[]);

  /* ----------------- audit History tab loader ----------------- */
  const loadHistory=async()=>{
    setHistLoading(true);
    try{
      let qBase=supabase
        .from(DISP_AUDIT_VIEW)
        .select(
          "audit_id,event_type,serial_code,apoa_no,po_code,ebr_no,product_name,material_code,material_name,item_batch_no,dispensed_by_email,dispensed_by_name,dispensed_initials,remark,created_at,container_no,source_label_uid,disp_label_uid,dispensed_qty,rejected_qty,uom"
        )
        .order("created_at",{ascending:false})
        .limit(500);

      if(histQ&&histQ.trim().length>1){
        const s=histQ.trim();
        qBase=qBase.or(
          `serial_code.ilike.%${s}%,apoa_no.ilike.%${s}%,po_code.ilike.%${s}%,material_code.ilike.%${s}%,item_batch_no.ilike.%${s}%,disp_label_uid.ilike.%${s}%,dispensed_by_email.ilike.%${s}%,dispensed_by_name.ilike.%${s}%`
        );
      }

      const {data,error}=await qBase;
      if(error) throw error;
      setHistRows(data||[]);
    }catch(e){
      deferToast.error(e.message||"Failed to load dispensing audit history");
    }finally{
      setHistLoading(false);
    }
  };

  useEffect(()=>{
    if(tab==="history"){
      loadHistory();
    }
  },[tab]);

  /* ----------------- helper: group materials under a PO ----------------- */
  const groupByMaterial=(items)=>{
    const map=new Map();
    for(const r of items){
      const key=`${r.material_code||""}|${r.item_batch_no||""}`;
      let g=map.get(key);
      if(!g){
        g={
          material_code:r.material_code,
          material_name:r.material_name,
          item_batch_no:r.item_batch_no,
          uom:r.uom,
          total_net:0,
          total_rejected:0,
          lines:[],
        };
        map.set(key,g);
      }
      const qty=num(r.net_qty??r.qty_packs??0);
      g.total_net+=qty;
      g.total_rejected+=num(r.rejected_qty||0);
      g.lines.push(r);
    }
    return Array.from(map.values()).sort((a,b)=>{
      if(a.material_code===b.material_code){
        return String(a.item_batch_no||"").localeCompare(String(b.item_batch_no||""));
      }
      return String(a.material_code||"").localeCompare(String(b.material_code||""));
    });
  };

  /* ----------------- helper: ensure required qty per material for a PO ----------------- */
  const ensurePoReqLoaded=async(serial_code,apoa_no,po_code)=>{
    const poKey=`${serial_code||""}|${apoa_no||""}|${po_code||""}`;
    if(reqLoaded.has(poKey)) return;
    setLoadingPoKey(poKey);
    try{
      const {data,error}=await supabase
        .from(RVP_VIEW)
        .select("serial_code,apoa_no,po_code,material_code,item_batch_no,required_qty,picked_qty")
        .eq("serial_code",serial_code)
        .eq("apoa_no",apoa_no)
        .eq("po_code",po_code);
      if(error) throw error;
      setPoMaterialReq((prev)=>{
        const next={...prev};
        for(const row of data||[]){
          const mk=poMatKey(row.serial_code,row.apoa_no,row.po_code,row.material_code,row.item_batch_no);
          next[mk]={
            required:num(row.required_qty),
            picked:num(row.picked_qty),
          };
        }
        return next;
      });
      setReqLoaded((prev)=>{
        const n=new Set(prev);
        n.add(poKey);
        return n;
      });
    }catch(e){
      console.warn("[preview] failed loading RVP for PO",poKey,e?.message||e);
    }finally{
      setLoadingPoKey("");
    }
  };

  /* ----------------- PDF Export: Dispensing Sheet ----------------- */
  const exportingRef=useRef(false);
  const exportDispensingPdf=async(groupKey,lines)=>{
    if(exportingRef.current) return;
    exportingRef.current=true;
    try{
      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);
      const doc=new jsPDF("p","mm","a4");
      const pageW=doc.internal.pageSize.getWidth();

      if(logoDataUrl) doc.addImage(logoDataUrl,"PNG",10,6,18,8);
      doc.setFont("helvetica","bold");
      doc.setFontSize(12);
      doc.text(COMPANY_NAME,32,12);
      doc.setFont("helvetica","bold");
      doc.setFontSize(13);
      doc.text("Material Dispensing Sheet",pageW/2,13,{align:"center"});
      doc.setFont("helvetica","normal");
      doc.setFontSize(9);
      doc.text(`Effective: ${todayYMD()}`,pageW-10,8,{align:"right"});

      const L=(k,v,y)=>{
        doc.setFont("helvetica","bold");
        doc.setFontSize(9);
        doc.text(k,10,y);
        doc.setFont("helvetica","normal");
        doc.text(` ${v??"-"}`,10+doc.getTextWidth(k),y);
      };

      let y=20;
      L("DAEC Serial:",groupKey.serial_code,y);
      L("APOA No.:",groupKey.apoa_no,(y+=6));
      L("PO:",groupKey.po_code||"-",(y+=6));
      L("Product Name:",groupKey.product_name||"-",(y+=6));
      L("EBR No.:",groupKey.ebr_no||"-",(y+=6));
      L("UOM:",groupKey.uom||"-",(y+=6));
      L("Balance:",groupKey.balance_code||"-",(y+=6));

      doc.setFont("helvetica","bold");
      doc.setFontSize(9);
      doc.text("Dispensed Items",10,(y+=10));

      autoTable(doc,{
        startY:y+2,
        head:[[
          "Material Code","Material Name","Batch","Mode","Gross","Tare","Net / Qty","Rejected","Label UID","Start","End"
        ]],
        body:(lines||[]).map((r)=>[
          r.material_code,
          r.material_name||"",
          r.item_batch_no,
          r.mode?.toUpperCase(),
          r.gross_wt!=null?qty3(r.gross_wt):"-",
          r.tare_wt!=null?qty3(r.tare_wt):"-",
          qty3(r.net_qty??r.qty_packs??0),
          qty3(r.rejected_qty||0),
          r.label_uid||"-",
          r.disp_started_at?fmtDT(r.disp_started_at):"-",
          r.disp_ended_at?fmtDT(r.disp_ended_at):"-",
        ]),
        styles:{font:"helvetica",fontSize:8,cellPadding:2,valign:"top",lineColor:[17,17,17],lineWidth:0.25},
        headStyles:{fillColor:[239,246,255],textColor:[15,23,42],halign:"center"},
        theme:"grid",
        margin:{left:10,right:10},
      });

      let after=doc.lastAutoTable?doc.lastAutoTable.finalY+6:y+40;
      doc.setFont("helvetica","bold");
      doc.setFontSize(9);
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
      doc.setFontSize(9);
      doc.text("Dispensed By",x+2,boxY+5);
      doc.setFont("helvetica","normal");
      doc.setFontSize(8);
      doc.text(`Name: ${groupKey.dispensed_by_name||groupKey.dispensed_by||"__________"}`,x+2,boxY+13);
      doc.text(`Date: ${fmtDT(groupKey.disp_ended_at||new Date())}`,x+2,boxY+19);

      const pages=doc.getNumberOfPages();
      for(let i=1;i<=pages;i++){
        doc.setPage(i);
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${pages}`,pageW/2,doc.internal.pageSize.getHeight()-8,{align:"center"});
      }
      doc.save(`${groupKey.serial_code||"DAEC"}-DISPENSING-${groupKey.apoa_no||"APOA"}.pdf`);
    }catch(e){
      deferToast.error(e?.message||"Export failed");
    }finally{
      exportingRef.current=false;
    }
  };

  /* ----------------- PDF Export: Labels ----------------- */
  const qrDataUrl=async(text)=>{
    try{
      const mod=await import("qrcode");
      return await mod.toDataURL(text,{margin:1,scale:3});
    }catch{
      return null;
    }
  };

  const exportLabelPdf=async(
    entries,
    packUomBucket=uomBucket,
    ctx={},
    opts={size:[130,170]}
  )=>{
    try{
      const {default:jsPDF}=await import("jspdf");
      const doc=new jsPDF("p","mm",opts.size||[130,170]);
      const pageW=doc.internal.pageSize.getWidth();
      const pageH=doc.internal.pageSize.getHeight();

      const c={
        productName:ctx.productName??productName,
        ebrNo:ctx.ebrNo??ebrNo,
        serial_code:ctx.serial_code??selectedSerial,
        apoa_no:ctx.apoa_no??selectedApoa,
        po_code:ctx.po_code??selectedPo,
        material_code:ctx.material_code??selectedMaterial,
        material_name:ctx.material_name??matName,
        batch_no:ctx.batch_no??selectedBatch,
        uom:(ctx.uom??uom)?.toUpperCase?.()??"",
        totalContainers:ctx.totalContainers??null,
      };

      const totalN=c.totalContainers??entries.length;

      for(let i=0;i<entries.length;i++){
        const w=entries[i];
        if(i>0) doc.addPage();

        doc.setFont("helvetica","bold");
        doc.setFontSize(9);
        doc.text(`Format No.: ${LABEL_FORMAT_NO}`,8,8);
        doc.text(`SOP No.: ${LABEL_SOP_NO}`,pageW-8,8,{align:"right"});
        if(logoDataUrl) doc.addImage(logoDataUrl,"PNG",pageW-36,10,26,10);

        doc.setFont("helvetica","bold");
        doc.setFontSize(11);
        doc.text("Material Dispensed (Raw Material / Packing Material)",pageW/2,24,{align:"center",maxWidth:pageW-16});

        const L=(k,v,y)=>{
          doc.setFont("helvetica","bold");
          doc.setFontSize(8);
          doc.text(k,8,y);
          doc.setFont("helvetica","normal");
          const txt=String(v??"-");
          doc.setFontSize(8);
          doc.text(txt,58,y,{maxWidth:pageW-66});
        };

        let y=32;
        L("Product Name:",c.productName||"-",y);
        L("Batch No. (EBR No.):",c.ebrNo||"-",(y+=5));
        L("Batch Size:","-",(y+=5));
        L("Material Code:",c.material_code||"-",(y+=5));
        L("Material Description:",c.material_name||"-",(y+=5));
        L("A.R. No.:",c.serial_code||"-",(y+=5));
        L("Item Batch No.:",c.batch_no||"-",(y+=5));

        L("(Mass) Gross Wt.:",w.gross_wt!=null?`${qty3(w.gross_wt)} KG`:"-",(y+=5));
        L("(Mass) Tare Wt.:",w.tare_wt!=null?`${qty3(w.tare_wt)} KG`:"-",(y+=5));
        const volL=w.vol_calc??null;
        const netMassKg=(packUomBucket==="VOLUME"&&volL!=null&&w.density_kg_per_L)
          ?(Number(w.density_kg_per_L)*Number(volL))
          :(packUomBucket!=="COUNT"?w.net_qty:null);
        L("(Mass) Net Wt.:",netMassKg!=null?`${qty3(netMassKg)} KG`:"-",(y+=5));

        const volForUom=volL==null?null:(c.uom==="ML"?volL*1000:volL);
        L("(Volume) Net Vol.:",volForUom!=null?`${qty3(volForUom)} ${c.uom}`:"-",(y+=5));

        const issued=(packUomBucket==="COUNT")?(w.qty_packs??0):(w.net_qty??0);
        L("Issued / Dispensed Qty.:",`${qty3(issued)} ${(packUomBucket==="COUNT")?"PACKS":c.uom}`,(y+=5));
        const seqNo=w.container_no||i+1;
        const seqTxt=`${seqNo} of ${totalN}`;
        const packLabel=packUomBucket==="COUNT"?"Pack No.":"Container No.";
        L(`${packLabel}:`,seqTxt,(y+=5));

        L("Dispensed By & Date:",`${myNameMeta||myEmail} @ ${fmtDT(w.ended_at)}`,(y+=5));
        L("Checked By & Date:","__________________",(y+=5));
        L("Printed By & Date:",`${myNameMeta||myEmail} @ ${fmtDT(new Date())}`,(y+=5));

        doc.setFont("helvetica","bold");
        doc.setFontSize(9);
        doc.text(COMPANY_NAME,8,y+7);

        const payload={
          type:"dispensed_label",
          staged_label_uid:w.source_label_uid,
          disp_label_uid:w.disp_label_uid,
          serial_code:c.serial_code,
          apoa_no:c.apoa_no,
          po_code:c.po_code,
          material_code:c.material_code,
          item_batch_no:c.batch_no,
          container_no:seqNo,
          qty:issued,
          uom:(packUomBucket==="COUNT")?"PACKS":c.uom,
          ts:new Date().toISOString(),
        };
        const qr=await qrDataUrl(JSON.stringify(payload));
        if(qr){
          const qrSize=22;
          doc.addImage(qr,"PNG",pageW-qrSize-8,y-4,qrSize,qrSize);
        }

        doc.setDrawColor(0);
        doc.setLineWidth(0.2);
        doc.rect(5,5,pageW-10,pageH-10);
      }

      doc.save(`${(ctx.material_code??selectedMaterial)||"MATERIAL"}-${(ctx.batch_no??selectedBatch)||"BATCH"}-labels.pdf`);
    }catch(e){
      deferToast.error(e?.message||"Label print failed");
    }
  };

  const printAllLabels=async()=>{
    if(!weighments.length) return toast.error("Nothing to print.");
    const entries=weighments.map((w,i)=>({...w,container_no:i+1}));
    await exportLabelPdf(entries,uomBucket,{totalContainers:entries.length});
  };
  const printOneLabel=async(idx)=>{
    const w=weighments[idx];
    if(!w) return;
    await exportLabelPdf([{...w,container_no:idx+1}],uomBucket,{totalContainers:weighments.length||1});
  };

  const reprintFromRow=async(r)=>{
    const RU=(r.uom||"").toUpperCase();
    const packUomBucket=
      MASS.has(RU)?"MASS":VOLUME.has(RU)?"VOLUME":COUNT.has(RU)?"COUNT":"OTHER";

    let totalContainers=1;
    let container_no=1;
    try{
      const {data}=await supabase
        .from(DISP_TABLE)
        .select("id,disp_ended_at")
        .eq("serial_code",r.serial_code)
        .eq("apoa_no",r.apoa_no)
        .eq("po_code",r.po_code)
        .eq("material_code",r.material_code)
        .eq("item_batch_no",r.item_batch_no)
        .order("disp_ended_at",{ascending:true});
      const siblings=data||[];
      totalContainers=siblings.length||1;
      const idx=siblings.findIndex((x)=>x.id===r.id);
      container_no=idx>=0?(idx+1):1;
    }catch(e){
      console.warn("[reprint] failed to compute container_no",e?.message||e);
    }

    const volL=
      packUomBucket==="VOLUME"
        ?(RU==="ML"?num(r.net_qty)/1000:num(r.net_qty))
        :null;

    const entry={
      id:crypto.randomUUID(),
      mode:r.mode,
      gross_wt:r.gross_wt??null,
      tare_wt:r.tare_wt??null,
      net_qty:packUomBucket==="COUNT"?null:r.net_qty,
      qty_packs:packUomBucket==="COUNT"?r.qty_packs:null,
      vol_calc:volL,
      density_kg_per_L:null,
      rejected_qty:r.rejected_qty??0,
      reject_reason:null,
      source_label_uid:r.label_uid||null,
      disp_label_uid:r.label_uid||r.disp_label_uid||`LBL-${String(r.id||"").slice(0,8)}`,
      started_at:r.disp_started_at,
      ended_at:r.disp_ended_at,
      container_no,
    };

    await exportLabelPdf(
      [entry],
      packUomBucket,
      {
        productName:r.product_name,
        ebrNo:r.ebr_no,
        serial_code:r.serial_code,
        apoa_no:r.apoa_no,
        po_code:r.po_code,
        material_code:r.material_code,
        material_name:r.material_name,
        batch_no:r.item_batch_no,
        uom:RU,
        totalContainers,
      },
      {size:[130,170]}
    );
  };

  const exportCurrentKeyPdf=async()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo) return toast.error("Select DAEC/APOA/PO first.");
    const {data}=await supabase
      .from(DISP_TABLE)
      .select(
        "serial_code,apoa_no,po_code,product_name,ebr_no,uom,balance_code,material_code,material_name,item_batch_no,mode,gross_wt,tare_wt,net_qty,qty_packs,rejected_qty,label_uid,disp_started_at,disp_ended_at,dispensed_by,dispensed_by_name"
      )
      .eq("serial_code",selectedSerial)
      .eq("apoa_no",selectedApoa)
      .eq("po_code",selectedPo)
      .order("disp_ended_at",{ascending:true});
    const lines=data||[];
    const key={
      serial_code:selectedSerial,
      apoa_no:selectedApoa,
      po_code:selectedPo,
      product_name:productName,
      ebr_no:ebrNo,
      uom,
      balance_code:selectedBalance?(selectedBalance.balance_id??selectedBalance._code??selectedBalance._uid??selectedBalance.id):manualBalance,
      dispensed_by:myEmail,
      dispensed_by_name:myNameMeta||myEmail,
      disp_ended_at:new Date(),
    };
    await exportDispensingPdf(key,lines);
  };

  /* ----------------- grouped preview structure ----------------- */
  const groupedByPo=useMemo(()=>{
    const map=new Map();
    for(const r of rows){
      const poKey=`${r.serial_code||""}|${r.apoa_no||""}|${r.po_code||""}`;
      let g=map.get(poKey);
      if(!g){
        g={poKey,header:r,items:[]};
        map.set(poKey,g);
      }
      g.items.push(r);
    }
    return Array.from(map.values());
  },[rows]);

  /* ----------------- Preview → Edit bridge effect ----------------- */
  useEffect(()=>{
    if(!pendingEdit) return;

    if(tab!=="manage"){
      setTab("manage");
      return;
    }

    const target=pendingEdit;

    if(selectedSerial!==target.serial_code){
      if(serials.includes(target.serial_code)){
        setSelectedSerial(target.serial_code);
      }else{
        deferToast.error("DAEC Serial for this record is not available in staging.");
        setPendingEdit(null);
      }
      return;
    }

    if(selectedApoa!==target.apoa_no){
      if(apoaList.includes(target.apoa_no)){
        setSelectedApoa(target.apoa_no);
      }
      return;
    }

    if(selectedPo!==target.po_code){
      if(poOptions.includes(target.po_code)){
        setSelectedPo(target.po_code);
      }
      return;
    }

    if(selectedMaterial!==target.material_code){
      if(materials.some((m)=>m.code===target.material_code)){
        setSelectedMaterial(target.material_code);
      }
      return;
    }

    if(selectedBatch!==target.item_batch_no){
      if(batches.includes(target.item_batch_no)){
        setSelectedBatch(target.item_batch_no);
      }
      return;
    }

    if(!labels.length){
      return;
    }

    const labelRow=labels.find((l)=>l.label_uid===target.label_uid);
    if(labelRow){
      setSelectedLabelId(labelRow.id);
    }

    const U=(target.uom||"").toUpperCase();
    const kind=MASS.has(U)?"MASS":VOLUME.has(U)?"VOLUME":COUNT.has(U)?"COUNT":"OTHER";

    let volL=null;
    if(kind==="VOLUME"){
      if(U==="ML"){
        volL=target.net_qty!=null?num(target.net_qty)/1000:null;
      }else{
        volL=target.net_qty!=null?num(target.net_qty):null;
      }
    }

    const w={
      id:target.id,
      mode:target.mode||"standard",
      gross_wt:target.gross_wt,
      tare_wt:target.tare_wt,
      net_qty:kind==="COUNT"?null:target.net_qty,
      qty_packs:kind==="COUNT"?target.qty_packs:null,
      vol_calc:volL,
      density_kg_per_L:target.density_kg_per_l??target.density_kg_per_L??null,
      rejected_qty:target.rejected_qty||0,
      reject_reason:target.reject_reason||null,
      source_label_uid:target.label_uid||null,
      disp_label_uid:target.label_uid||target.disp_label_uid||`LBL-${String(target.id||"").slice(0,8)}`,
      started_at:target.disp_started_at||target.started_at||null,
      ended_at:target.disp_ended_at||target.ended_at||new Date().toISOString(),
      container_no:0,
    };

    setWeighments([w]);
    setEditIdx(0);

    setMode(w.mode);
    setGross(w.gross_wt!=null?String(w.gross_wt):"");
    setTare(w.tare_wt!=null?String(w.tare_wt):"");
    setNet("");
    setPacksCount(w.qty_packs!=null?String(w.qty_packs):"");
    setDensity(w.density_kg_per_L!=null?String(w.density_kg_per_L):"");
    setVolCalc(w.vol_calc!=null?String(w.vol_calc):"");
    setRejectedQty(w.rejected_qty!=null?String(w.rejected_qty):"");
    setRejectReason(w.reject_reason||"");
    setDispStart(w.started_at?new Date(w.started_at):null);
    setDispEnd(w.ended_at?new Date(w.ended_at):null);

    deferToast.show("Loaded container into Manage tab for edit.",{icon:"✏️"});

    setPendingEdit(null);
  },[
    pendingEdit,
    tab,
    serials,
    selectedSerial,
    apoaList,
    selectedApoa,
    poOptions,
    selectedPo,
    materials,
    selectedMaterial,
    batches,
    selectedBatch,
    labels,
  ]);

  /* ----------------- e-sign handlers ----------------- */
  const handleEsignConfirm=async()=>{
    if(!weighments.length){
      setEsignOpen(false);
      return;
    }
    if(!esignInitials.trim()){
      toast.error("Enter your initials to sign.");
      return;
    }
    setEsignBusy(true);
    try{
      await doSave({initials:esignInitials.trim(),remark:esignRemark.trim()});
      setEsignOpen(false);
      setEsignInitials("");
      setEsignRemark("");
    }finally{
      setEsignBusy(false);
    }
  };
  const handleEsignCancel=()=>{
    if(esignBusy) return;
    setEsignOpen(false);
  };

  return(
    <div className="p-4">
      <div className="rounded-2xl overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-5 py-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
              Dispensing • Material Dispensing
            </h1>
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
                stepId="material-dispensing"
                className="bg-white/10 hover:bg-white/20 text-white border-white/20"
              />
              <button
                onClick={()=>{
                  loadSerials();
                  loadPreview();
                  if(tab==="history"){loadHistory();}
                  deferToast.success("Refreshed");
                }}
                className="bg-white/10 hover:bg:white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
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
          className={cls("px-4 py-2 rounded border text-sm",tab==="manage"?"bg-blue-600 text-white border-blue-600":"bg-white")}
          onClick={()=>setTab("manage")}
        >
          Manage
        </button>
        <button
          className={cls("px-4 py-2 rounded border text-sm",tab==="preview"?"bg-blue-600 text-white border-blue-600":"bg-white")}
          onClick={()=>setTab("preview")}
        >
          Preview All
        </button>
        <button
          className={cls("px-4 py-2 rounded border text-sm",tab==="history"?"bg-blue-600 text-white border-blue-600":"bg-white")}
          onClick={()=>setTab("history")}
        >
          History
        </button>
      </div>

      {tab==="manage"&&(
        <>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700 mb-4">
            This page is operating in create-focused dispensing mode. Select the valid DAEC/APOA/PO context,
            choose the material and staged label, record container-wise weights or pack counts, review totals,
            and complete GMP e-sign to save the dispensing transaction.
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
                  disabled={loading||!serials.length}
                >
                  <option value="">— Pick DAEC —</option>
                  {serials.map((v)=><option key={v}value={v}>{v}</option>)}
                </select>
                {!serials.length&&(
                  <div className="text-[11px] text-slate-500 mt-1">
                    No open DAEC serials available for dispensing. Completed DAECs are hidden.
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
                  {apoaList.map((a)=><option key={a}value={a}>{a}</option>)}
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
                  {poOptions.map((p)=>{
                    const st=poStatusMap[p];
                    const total=st?.total||0;
                    const completed=st?.completed||0;
                    const allDone=total>0&&completed>=total;
                    return(
                      <option key={p}value={p}>
                        {p}
                        {total>0?` — ${completed}/${total} materials completed`:""}
                        {allDone?" (Completed)":""}
                      </option>
                    );
                  })}
                </select>
                <div className="text-[11px] text-slate-500 mt-1">
                  Completed POs show as (Completed). Further dispensing is controlled by required vs dispensed checks.
                </div>
              </label>

              <div className="text-xs text-gray-700 flex items-end">
                <div className="bg-gray-50 border rounded p-2 w-full">
                  Product: <b>{productName||"—"}</b> • EBR: <b>{ebrNo||"—"}</b>
                </div>
              </div>
            </div>

            {!!(selectedSerial&&selectedApoa)&&(
              <div className="mt-3 p-2 border rounded bg-gray-50 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <BadgeCheck className="w-4 h-4"/> Keys:
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border">DAEC|<b>{selectedSerial}</b>|</span>
                  <span className="px-2 py-0.5 rounded bg-white border">APOA|<b>{selectedApoa}</b>|</span>
                  <span className="px-2 py-0.5 rounded bg-white border">PO|<b>{selectedPo||"—"}</b>|</span>
                  {!!lockedKey&&(
                    <span className="text-emerald-700">
                      Session locked to <b>{lockedKey}</b>
                    </span>
                  )}
                </div>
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
                      <option key={m.code}value={m.code}>
                        {m.code}{m.name?` — ${m.name}`:""}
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
                    {batches.map((b)=><option key={b}value={b}>{b}</option>)}
                  </select>
                </label>

                <div className="text-xs text-gray-700 flex items-end">
                  <div className="bg-gray-50 border rounded p-2 w-full text-xs space-y-1">
                    <div>
                      UOM: <b>{uom||"-"}</b>
                    </div>
                    <div>
                      Required Qty: <b>{qty3(requiredQty)} {uom||""}</b>{" "}
                      • Reserved/Picked Qty: <b>{qty3(stagedQtySum)} {uom||""}</b>{" "}
                      • Physical/Staged Qty: <b>{qty3(physicalStagedTotal)} {uom||""}</b>
                    </div>
                    <div>
                      Dispensed Qty (saved + session):{" "}
                      <b>{qty3(totalDispensed)} {uom||""}</b>{" "}
                      • Remaining vs Required: <b>{qty3(remainingQty)} {uom||""}</b>
                    </div>
                    <div>
                      Loss / Rejected Qty (total):{" "}
                      <b>{qty3(totalRejected)} {uom||""}</b>{" "}
                      • Over Use Qty: <b>{qty3(overUseQty)} {uom||""}</b>{" "}
                      • Under Use Qty: <b>{qty3(underUseQty)} {uom||""}</b>
                    </div>
                  </div>
                </div>
              </div>

              {!!selectedBatch&&(
                <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="text-sm md:col-span-1">
                    <div className="text-xs font-semibold mb-1">Select Weighing Balance</div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <select
                        className="border rounded p-2 min-w-[380px] w-full"
                        value={selectedBalance
                          ?String(
                            selectedBalance._uid||
                            selectedBalance.id||
                            selectedBalance._code||
                            selectedBalance.balance_id||
                            ""
                          )
                          :""
                        }
                        onChange={(e)=>{
                          const id=e.target.value;
                          const b=balances.find((x)=>
                            String(
                              x._uid||
                              x.id||
                              x._code||
                              x.balance_id||
                              ""
                            )===id
                          );
                          setSelectedBalance(b||null);
                        }}
                      >
                        <option value="">
                          {areaUid
                            ?(balances.length
                                ?"— choose (filtered by area) —"
                                :"— none found for this area —")
                            :"— pick batch to load area —"}
                        </option>

                        {balances.map((b)=>{
                          const key=String(b._uid||b.id||b._code||b.balance_id);
                          return(
                            <option key={key}value={key}>
                              {formatBalanceText(b)}
                            </option>
                          );
                        })}
                      </select>
                      <Scale className="w-5 h-5 self-center text-gray-500"/>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {selectedBalance
                        ?`Stamp due: ${fmtDT(
                            selectedBalance.stamping_due_on||
                            selectedBalance.stamping_due_date||
                            selectedBalance.valid_till
                          )}`
                        :(areaUid
                          ?(balances.length
                              ?"List filtered by staging location (area)."
                              :"No balances returned for this area; use manual override.")
                          :"Area derives from the staged label’s location.")}
                    </div>
                    <input
                      className="mt-2 border rounded px-3 py-2 w-full"
                      placeholder="BAL-XXXX (manual override)"
                      value={manualBalance}
                      onChange={(e)=>setManualBalance(e.target.value)}
                    />

                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        className="px-2 py-1 rounded border inline-flex items-center text-sm"
                        onClick={runDailyCheck}
                        disabled={!selectedBalance||checkingDaily}
                        title="Check QC Daily Verification (today)"
                      >
                        {checkingDaily?"Checking…":"Check Daily Verification"}
                      </button>
                      {dailyStatus.ok===true&&(
                        <span className="inline-flex items-center gap-1 text-emerald-700 border border-emerald-200 bg-emerald-50 px-2 py-1 rounded text-xs">
                          <CheckCircle2 className="w-4 h-4"/>
                          Done today
                        </span>
                      )}
                      {dailyStatus.ok===false&&(
                        <span className="inline-flex items-center gap-1 text-rose-700 border border-rose-200 bg-rose-50 px-2 py-1 rounded text-xs">
                          <XCircle className="w-4 h-4"/>
                          Not done today
                        </span>
                      )}
                    </div>
                  </label>

                  <div className="text-sm md:col-span-2">
                    <div className="text-xs font-semibold mb-1">Identity</div>
                    <div className="bg-gray-50 border rounded p-2 flex items-center gap-3 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                        {myNameMeta||myEmail}
                      </span>
                      <span className="inline-flex items-center text-xs text-gray-600 gap-1">
                        <Info className="w-3.5 h-3.5"/>
                        Start/End times are recorded below.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!!selectedBatch&&(
            <div className="border rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <QrCode className="w-4 h-4"/>
                <div className="font-semibold">Staged Containers / Labels</div>
              </div>

              <div className="overflow-auto">
                <table className="min-w-[1000px] w-full border rounded">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="border p-2 w-28">Use</th>
                      <th className="border p-2 text-left">Label UID</th>
                      <th className="border p-2">Ctn</th>
                      <th className="border p-2 text-right">Staged Qty</th>
                      <th className="border p-2">Expiry</th>
                      <th className="border p-2">Retest</th>
                      <th className="border p-2">Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(labels||[]).length?(
                      labels.map((ln)=>(
                        <tr key={ln.id}className={cls(selectedLabelId===ln.id&&"bg-blue-50")}>
                          <td className="border p-2 text-center">
                            <input
                              type="radio"
                              name="lbl"
                              checked={selectedLabelId===ln.id}
                              onChange={()=>setSelectedLabelId(ln.id)}
                            />
                          </td>
                          <td className="border p-2 font-mono text-xs">{ln.label_uid}</td>
                          <td className="border p-2 text-center">{ln.containers||0}</td>
                          <td className="border p-2 text-right">{qty3(ln.physical_qty)} {uom||""}</td>
                          <td className="border p-2">{ln.exp_date?fmtDT(ln.exp_date):"-"}</td>
                          <td className="border p-2">{ln.next_inspection_date?fmtDT(ln.next_inspection_date):"-"}</td>
                          <td className="border p-2">{ln.staging_location||"-"}</td>
                        </tr>
                      ))
                    ):(
                      <tr>
                        <td colSpan={7}className="text-center p-3 text-gray-500">
                          No staged labels for this material/batch.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {remainingQty<=0&&(
                <div className="mt-3 p-2 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-sm">
                  Required quantity has been met for <b>{selectedMaterial}</b> / <b>{selectedBatch}</b>.
                  Additional dispensing is blocked. To dispense more, adjust the required quantity or
                  delete existing entries.
                </div>
              )}

              <div className="mt-4">
                <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                  <label className="text-sm">
                    <div className="text-xs font-semibold mb-1">Mode</div>
                    <select
                      className="border rounded px-3 py-2 w-full"
                      value={mode}
                      onChange={(e)=>setMode(e.target.value)}
                    >
                      {uomBucket==="MASS"&&(
                        <>
                          <option value="standard">Standard (G−T = Net)</option>
                          <option value="gross">Gross Weighing (enter any two)</option>
                        </>
                      )}
                      {uomBucket==="COUNT"&&<option value="packs">Packs / Each</option>}
                      {uomBucket==="VOLUME"&&<option value="volume">Volume (mass & density)</option>}
                      {uomBucket==="OTHER"&&<option value="standard">Standard</option>}
                    </select>
                  </label>

                  {uomBucket==="COUNT"?(
                    <>
                      <label className="text-sm md:col-span-2">
                        <div className="text-xs font-semibold mb-1">No. of Packs / Each</div>
                        <input
                          className="border rounded px-3 py-2 w-full"
                          value={packsCount}
                          onChange={(e)=>setPacksCount(e.target.value)}
                          placeholder="e.g. 3"
                          inputMode="decimal"
                        />
                      </label>
                      <div className="md:col-span-3"/>
                    </>
                  ):(
                    <>
                      <label className="text-sm">
                        <div className="text-xs font-semibold mb-1 flex items-center justify-between">
                          <span>Gross Wt. (kg)</span>
                          <button
                            type="button"
                            className="text-xs underline flex items-center gap-1"
                            onClick={()=>captureFromBalance(setGross)}
                            title="Capture from balance (Web Serial)"
                          >
                            <Download className="w-3 h-3"/> Capture
                          </button>
                        </div>
                        <input
                          className="border rounded px-3 py-2 w-full"
                          value={gross}
                          onChange={(e)=>setGross(e.target.value)}
                          placeholder="e.g. 12.345"
                          inputMode="decimal"
                        />
                      </label>
                      <label className="text-sm">
                        <div className="text-xs font-semibold mb-1 flex items-center justify-between">
                          <span>Tare Wt. (kg)</span>
                          <button
                            type="button"
                            className="text-xs underline flex items-center gap-1"
                            onClick={()=>captureFromBalance(setTare)}
                            title="Capture from balance (Web Serial)"
                          >
                            <Download className="w-3 h-3"/> Capture
                          </button>
                        </div>
                        <input
                          className="border rounded px-3 py-2 w-full"
                          value={tare}
                          onChange={(e)=>setTare(e.target.value)}
                          placeholder="e.g. 0.345"
                          inputMode="decimal"
                        />
                      </label>

                      {uomBucket!=="COUNT"&&(
                        <label className="text-sm">
                          <div className="text-xs font-semibold mb-1">
                            Net Mass (kg){(uomBucket==="VOLUME"||mode!=="gross")?" (auto)":" "}
                          </div>
                          {uomBucket==="MASS"&&mode==="gross"?(
                            <input
                              className="border rounded px-3 py-2 w-full"
                              value={net}
                              onChange={(e)=>setNet(e.target.value)}
                              placeholder="enter Net or use G−T"
                              inputMode="decimal"
                            />
                          ):(
                            <div className="bg-gray-50 border rounded px-3 py-2">
                              {netKgComputed?qty3(netKgComputed):"—"}
                            </div>
                          )}
                        </label>
                      )}

                      {uomBucket==="VOLUME"&&(
                        <>
                          <label className="text-sm">
                            <div className="text-xs font-semibold mb-1">Density (kg/L)</div>
                            <input
                              className="border rounded px-3 py-2 w-full"
                              value={density}
                              onChange={(e)=>setDensity(e.target.value)}
                              placeholder="e.g. 1.040"
                              inputMode="decimal"
                            />
                          </label>
                          <div className="text-sm">
                            <div className="text-xs font-semibold mb-1">
                              Calc. Volume ({(uom||"").toUpperCase()==="ML"?"mL":"L"})
                            </div>
                            <div className="bg-gray-50 border rounded px-3 py-2">
                              {volLComputed==null
                                ?"—"
                                :((String(uom).toUpperCase()==="ML")
                                  ?qty3(volLComputed*1000)
                                  :qty3(volLComputed))}
                            </div>
                            <div className="text-[11px] text-gray-600 mt-1">
                              <b>Formula:</b> Volume (L) = Net Mass (kg) ÷ Density (kg/L).
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Rejected Qty.</div>
                  <input
                    className="border rounded px-3 py-2 w-full"
                    value={rejectedQty}
                    onChange={(e)=>setRejectedQty(e.target.value)}
                    placeholder="0.000"
                    inputMode="decimal"
                  />
                </label>
                <label className="text-sm md:col-span-2">
                  <div className="text-xs font-semibold mb-1">Reject Reason</div>
                  <input
                    className="border rounded px-3 py-2 w-full"
                    value={rejectReason}
                    onChange={(e)=>setRejectReason(e.target.value)}
                    placeholder="Reason for reject (optional)"
                  />
                </label>
              </div>

              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button
                  className="inline-flex items-center gap-2 px-3 py-2 rounded border"
                  onClick={()=>setDispStart((s)=>s||new Date())}
                  disabled={!!dispStart}
                >
                  <Play className="w-4 h-4"/> Start {dispStart?`(${fmtDT(dispStart)})`:""}
                </button>
                <button
                  className="inline-flex items-center gap-2 px-3 py-2 rounded border"
                  onClick={()=>setDispEnd(new Date())}
                >
                  <Square className="w-4 h-4"/> Stop {dispEnd?`(${fmtDT(dispEnd)})`:""}
                </button>
                <span className="inline-flex items-center gap-1 text-slate-600 text-sm">
                  <Timer className="w-4 h-4"/> Times stored with the record.
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  className="inline-flex items-center gap-2 px-3 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
                  onClick={addOrUpdateWeighment}
                  disabled={remainingQty<=0}
                  title={remainingQty<=0?"Required qty fulfilled – cannot add more.":""}
                >
                  <Plus className="w-4 h-4"/> {editIdx>=0?"Update Container":"Add Container"}
                </button>
                <button
                  className="inline-flex items-center gap-2 px-3 py-2 rounded border"
                  onClick={clearEntryFields}
                >
                  Clear Fields
                </button>
                <div className="text-sm text-slate-700">
                  Session Total: <b>{qty3(sessionTotal)} {uom}</b> • Remaining: <b>{qty3(remainingQty)} {uom}</b>
                </div>
              </div>

              <div className="mt-3">
                <label className="text-sm w-full">
                  <div className="text-xs font-semibold mb-1">
                    Reason for Excess or Less Quantity (required if total ≠ required)
                    {needOverUnderReason&&(
                      <span className="ml-2 text-rose-600">(Required)</span>
                    )}
                  </div>
                  <input
                    className={cls("border rounded px-3 py-2 w-full",needOverUnderReason?"border-rose-400":"")}
                    value={overUnderReason}
                    onChange={(e)=>setOverUnderReason(e.target.value)}
                    placeholder="Explain any variance vs. Required Quantity"
                  />
                </label>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between mb-1">
                  <div className="font-semibold">Containers in this Session</div>
                  <div className="flex gap-2">
                    <button
                      className="inline-flex items-center gap-2 px-3 py-2 rounded border"
                      onClick={printAllLabels}
                      disabled={!weighments.length}
                    >
                      <Printer className="w-4 h-4"/> Print All Labels (170×130)
                    </button>
                  </div>
                </div>

                <div className="overflow-auto">
                  <table className="min-w-[900px] w-full border rounded">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="border p-2 w-16">#</th>
                        <th className="border p-2">Mode</th>
                        <th className="border p-2">Gross</th>
                        <th className="border p-2">Tare</th>
                        <th className="border p-2">Net / Qty</th>
                        <th className="border p-2">Label UID (LBL-DSP)</th>
                        <th className="border p-2">Start</th>
                        <th className="border p-2">End</th>
                        <th className="border p-2 w-56">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weighments.length?(
                        weighments.map((w,i)=>(
                          <tr key={w.id}>
                            <td className="border p-2 text-center">{i+1}</td>
                            <td className="border p-2">{w.mode}</td>
                            <td className="border p-2 text-right">{w.gross_wt!=null?qty3(w.gross_wt):"-"}</td>
                            <td className="border p-2 text-right">{w.tare_wt!=null?qty3(w.tare_wt):"-"}</td>
                            <td className="border p-2 text-right">
                              {qty3(w.net_qty??w.qty_packs??0)} {(uom||"").toUpperCase()}
                            </td>
                            <td className="border p-2 font-mono text-xs">{w.disp_label_uid}</td>
                            <td className="border p-2">{fmtDT(w.started_at)}</td>
                            <td className="border p-2">{fmtDT(w.ended_at)}</td>
                            <td className="border p-2">
                              <div className="flex items-center gap-2">
                                <button
                                  className="text-blue-700 border px-2 py-1 rounded text-xs inline-flex items-center gap-1"
                                  onClick={()=>loadWeighmentToEditor(i)}
                                >
                                  <Edit3 className="w-4 h-4"/> Edit
                                </button>
                                <button
                                  className="text-rose-700 border px-2 py-1 rounded text-xs inline-flex items-center gap-1"
                                  onClick={()=>removeWeighment(i)}
                                >
                                  <Trash2 className="w-4 h-4"/> Delete
                                </button>
                                <button
                                  className="text-slate-800 border px-2 py-1 rounded text-xs inline-flex items-center gap-1"
                                  onClick={()=>printOneLabel(i)}
                                >
                                  <Printer className="w-4 h-4"/> Label (170×130)
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ):(
                        <tr>
                          <td colSpan={9}className="text-center p-3 text-gray-500">
                            No containers added yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <button
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    onClick={()=>setEsignOpen(true)}
                    disabled={!weighments.length||saving}
                  >
                    <Save className="w-4 h-4"/> {saving?"Saving…":"Save All Containers"}
                  </button>
                  <button
                    className="inline-flex items-center gap-2 px-4 py-2 rounded border"
                    onClick={exportCurrentKeyPdf}
                  >
                    <FileText className="w-4 h-4"/> Dispensing Sheet (PDF)
                  </button>
                  <span className="inline-flex items-center gap-1 text-slate-600 text-xs">
                    <Printer className="w-4 h-4"/>
                    After save, labels and audit trail are available under Preview and History tabs.
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {tab==="preview"&&(
        <div className="border rounded-lg p-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700 mb-3">
            Preview is read-only and intended for reviewing dispensed records by DAEC/APOA/PO and by material/batch.
          </div>

          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4"/>
              <span className="font-semibold">Dispensed Material – Preview</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2 top-2.5 text-slate-400"/>
                <input
                  className="border rounded pl-7 pr-3 py-1.5 text-sm"
                  placeholder="Search DAEC / APOA / PO / Material / Batch"
                  value={q}
                  onChange={(e)=>setQ(e.target.value)}
                  onKeyDown={(e)=>{if(e.key==="Enter"){loadPreview();}}}
                />
              </div>
              <button
                className="border rounded px-3 py-1.5 text-sm inline-flex items-center gap-1"
                onClick={loadPreview}
              >
                <RefreshCw className="w-4 h-4"/> Reload
              </button>
            </div>
          </div>

          {loadingPrev&&(
            <div className="text-sm text-slate-600 mb-2">Loading…</div>
          )}

          {!rows.length&&!loadingPrev&&(
            <div className="text-sm text-slate-500">
              No dispensed material found yet.
            </div>
          )}

          <div className="space-y-3">
            {groupedByPo.map((g)=>{
              const h=g.header;
              const [s,a,p]=g.poKey.split("|");
              const isOpen=expanded.has(g.poKey);
              const mats=groupByMaterial(g.items);
              return(
                <div key={g.poKey}className="border rounded-md">
                  <button
                    className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-slate-100 text-left"
                    onClick={()=>{
                      const key=g.poKey;
                      const next=new Set(expanded);
                      if(next.has(key)){next.delete(key);}else{
                        next.add(key);
                        ensurePoReqLoaded(s,a,p);
                      }
                      setExpanded(next);
                    }}
                  >
                    <div className="flex items-center gap-2 text-sm">
                      <ChevronsRight className={cls("w-4 h-4 transition-transform",isOpen&&"rotate-90")}/>
                      <span className="font-semibold">DAEC {s}</span>
                      <span className="text-slate-500">APOA {a}</span>
                      <span className="text-slate-500">PO {p}</span>
                      {h.product_name&&(
                        <span className="text-xs px-2 py-0.5 rounded bg-white border">
                          {h.product_name}
                        </span>
                      )}
                      {h.ebr_no&&(
                        <span className="text-xs px-2 py-0.5 rounded bg-white border">
                          EBR {h.ebr_no}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {loadingPoKey===g.poKey&&<span>Loading required vs picked…</span>}
                      <span>{g.items.length} lines</span>
                    </div>
                  </button>

                  {isOpen&&(
                    <div className="p-3 border-t space-y-3">
                      {mats.map((m)=>{
                        const mk=poMatKey(s,a,p,m.material_code,m.item_batch_no);
                        const req=poMaterialReq[mk];
                        const required=req?.required??null;
                        const picked=req?.picked??null;
                        const totalNet=m.total_net;
                        return(
                          <div key={mk}className="border rounded-md">
                            <div className="px-3 py-2 bg-slate-50 flex items-center justify-between text-xs">
                              <div className="flex flex-wrap gap-2 items-center">
                                <span className="font-semibold">{m.material_code}</span>
                                {m.material_name&&<span>{m.material_name}</span>}
                                <span className="px-2 py-0.5 rounded bg-white border">
                                  Batch: <b>{m.item_batch_no}</b>
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px]">
                                <span>
                                  Required: <b>{required!=null?qty3(required):"—"}</b> {m.uom}
                                </span>
                                <span>
                                  Picked: <b>{picked!=null?qty3(picked):"—"}</b> {m.uom}
                                </span>
                                <span>
                                  Dispensed: <b>{qty3(totalNet)}</b> {m.uom}
                                </span>
                              </div>
                            </div>
                            <div className="overflow-auto">
                              <table className="min-w-[900px] w-full text-xs">
                                <thead className="bg-gray-50">
                                  <tr>
                                    <th className="border p-2">#</th>
                                    <th className="border p-2">Mode</th>
                                    <th className="border p-2">Gross</th>
                                    <th className="border p-2">Tare</th>
                                    <th className="border p-2">Net / Qty</th>
                                    <th className="border p-2">Label UID (LBL-DSP)</th>
                                    <th className="border p-2">Dispensed By</th>
                                    <th className="border p-2">Start</th>
                                    <th className="border p-2">End</th>
                                    <th className="border p-2">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {m.lines.map((r,idx)=>(
                                    <tr key={r.id}>
                                      <td className="border p-2 text-center">{idx+1}</td>
                                      <td className="border p-2">{r.mode}</td>
                                      <td className="border p-2 text-right">{r.gross_wt!=null?qty3(r.gross_wt):"-"}</td>
                                      <td className="border p-2 text-right">{r.tare_wt!=null?qty3(r.tare_wt):"-"}</td>
                                      <td className="border p-2 text-right">
                                        {qty3(r.net_qty??r.qty_packs??0)} {(r.uom||"").toUpperCase()}
                                      </td>
                                      <td className="border p-2 font-mono text-[10px]">
                                        {r.label_uid}
                                      </td>
                                      <td className="border p-2">
                                        <div>{r.dispensed_by_name||r.dispensed_by}</div>
                                        <div className="text-[10px] text-slate-500">{r.dispensed_by}</div>
                                      </td>
                                      <td className="border p-2">{fmtDT(r.disp_started_at)}</td>
                                      <td className="border p-2">{fmtDT(r.disp_ended_at)}</td>
                                      <td className="border p-2">
                                        <div className="flex flex-wrap gap-1">
                                          <button
                                            className="border px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1"
                                            onClick={()=>setPendingEdit(r)}
                                          >
                                            <Edit3 className="w-3 h-3"/> Edit in Manage
                                          </button>
                                          <button
                                            className="border px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1"
                                            onClick={()=>reprintFromRow(r)}
                                          >
                                            <Printer className="w-3 h-3"/> Reprint Label
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab==="history"&&(
        <div className="border rounded-lg p-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700 mb-3">
            History is read-only and intended for GMP audit review, traceability, and downstream analytics.
          </div>

          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4"/>
              <span className="font-semibold">Dispensed Material – GMP History</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2 top-2.5 text-slate-400"/>
                <input
                  className="border rounded pl-7 pr-3 py-1.5 text-sm"
                  placeholder="Search DAEC / APOA / PO / Material / Batch / Label UID"
                  value={histQ}
                  onChange={(e)=>setHistQ(e.target.value)}
                  onKeyDown={(e)=>{if(e.key==="Enter"){loadHistory();}}}
                />
              </div>
              <button
                className="border rounded px-3 py-1.5 text-sm inline-flex items-center gap-1"
                onClick={loadHistory}
              >
                <RefreshCw className="w-4 h-4"/> Reload
              </button>
            </div>
          </div>

          {histLoading&&<div className="text-sm text-slate-600 mb-2">Loading audit history…</div>}

          {!histRows.length&&!histLoading&&(
            <div className="text-sm text-slate-500">
              No audit history found. Save some dispensing entries first.
            </div>
          )}

          {!!histRows.length&&(
            <div className="overflow-auto">
              <table className="min-w-[1100px] w-full text-xs border rounded">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border p-2">When</th>
                    <th className="border p-2">Event</th>
                    <th className="border p-2">DAEC / APOA / PO</th>
                    <th className="border p-2">EBR / Product</th>
                    <th className="border p-2">Material / Batch</th>
                    <th className="border p-2">Dispensed Qty</th>
                    <th className="border p-2">Label UID (LBL-DSP)</th>
                    <th className="border p-2">Dispensed By</th>
                    <th className="border p-2">Initials</th>
                    <th className="border p-2">Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {histRows.map((r)=>(
                    <tr key={`${r.audit_id}-${r.container_no||0}`}>
                      <td className="border p-2 whitespace-nowrap">{fmtDT(r.created_at)}</td>
                      <td className="border p-2 text-center">
                        {r.event_type||"-"}
                      </td>
                      <td className="border p-2">
                        <div className="font-mono text-xs">{r.serial_code||"-"}</div>
                        <div className="text-[10px] text-slate-500">
                          APOA {r.apoa_no||"-"} • PO {r.po_code||"-"}
                        </div>
                      </td>
                      <td className="border p-2">
                        <div className="text-xs font-medium">{r.ebr_no||"-"}</div>
                        <div className="text-[11px] text-slate-600 truncate max-w-[220px]">
                          {r.product_name||"-"}
                        </div>
                      </td>
                      <td className="border p-2">
                        <div className="text-xs font-mono">{r.material_code||"-"}</div>
                        <div className="text-[11px] text-slate-600 truncate max-w-[220px]">
                          {r.material_name||"-"}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Batch {r.item_batch_no||"-"}
                        </div>
                      </td>
                      <td className="border p-2 text-right">
                        <div>
                          {qty3(r.dispensed_qty)} {(r.uom||"").toUpperCase()}
                        </div>
                        {r.rejected_qty?(
                          <div className="text-[10px] text-rose-600">
                            Rej: {qty3(r.rejected_qty)} {(r.uom||"").toUpperCase()}
                          </div>
                        ):null}
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Ctn #{r.container_no||"-"}
                        </div>
                      </td>
                      <td className="border p-2">
                        <div className="font-mono text-[10px] break-all">
                          {r.disp_label_uid||r.source_label_uid||"-"}
                        </div>
                        {r.source_label_uid&&(
                          <div className="text-[10px] text-slate-500">
                            From: {r.source_label_uid}
                          </div>
                        )}
                      </td>
                      <td className="border p-2">
                        <div className="text-xs">
                          {r.dispensed_by_name||r.dispensed_by_email||"-"}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {r.dispensed_by_email||""}
                        </div>
                      </td>
                      <td className="border p-2 text-center">
                        {r.dispensed_initials||"—"}
                      </td>
                      <td className="border p-2 text-xs">
                        {r.remark||"—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {esignOpen&&(
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-emerald-600"/>
                <span className="font-semibold text-sm">
                  GMP E-Sign – Material Dispensing
                </span>
              </div>
              <button
                type="button"
                className="text-slate-400 hover:text-slate-600"
                onClick={handleEsignCancel}
                disabled={esignBusy}
              >
                <XCircle className="w-4 h-4"/>
              </button>
            </div>

            <div className="text-xs text-slate-600 mb-3 space-y-1">
              <p>Confirm that the following dispensing action is performed by you:</p>
              <ul className="list-disc ml-4 space-y-0.5">
                <li>
                  DAEC <b>{selectedSerial||"—"}</b>, APOA <b>{selectedApoa||"—"}</b>, PO <b>{selectedPo||"—"}</b>
                </li>
                <li>
                  Material <b>{selectedMaterial||"—"}</b> / Batch <b>{selectedBatch||"—"}</b>, EBR <b>{ebrNo||"—"}</b>
                </li>
                <li>
                  Session Dispensed Qty:{" "}
                  <b>{qty3(sessionTotal)} {(uom||"").toUpperCase()}</b>
                </li>
              </ul>
            </div>

            <div className="space-y-2 mb-3">
              <label className="text-xs block">
                <span className="font-semibold mb-1 inline-block">
                  Initials / Short Signature
                </span>
                <input
                  className="border rounded px-3 py-2 w-full text-sm"
                  value={esignInitials}
                  onChange={(e)=>setEsignInitials(e.target.value)}
                  placeholder="e.g. GCS"
                  autoFocus
                />
              </label>
              <label className="text-xs block">
                <span className="font-semibold mb-1 inline-block">
                  Remark (optional)
                </span>
                <input
                  className="border rounded px-3 py-2 w-full text-sm"
                  value={esignRemark}
                  onChange={(e)=>setEsignRemark(e.target.value)}
                  placeholder="Any GMP comment about this dispensing"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded border text-xs"
                onClick={handleEsignCancel}
                disabled={esignBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs disabled:opacity-60"
                onClick={handleEsignConfirm}
                disabled={esignBusy}
              >
                {esignBusy?"Signing…":"Confirm & Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
