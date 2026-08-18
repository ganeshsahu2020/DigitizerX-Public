// src/components/submodules/qc/Sampling.jsx
import React,{useEffect,useMemo,useState}from "react";
import{
  RefreshCw,Printer,CheckCircle2,PackageOpen,Eye,Settings,FileText,FileDown,Loader2,
  CircleDot,Check,XCircle,Scale,FlaskConical,Trash2,Pencil,Save,X
}from "lucide-react";
import jsPDF from "jspdf";

import{supabase}from "../../../utils/supabaseClient";
import logo from "../../../assets/logo.png";
import{
  getPickings,getPickLabels,getBalancesByArea,getGrnMetaByBatch,findOpenSession,createSessionFromPick,
  getSession,getDashboard,upsertSessionLabel,updateSessionLabel,deleteSessionLabel,getWeights,addWeightLine,
  updateWeightLine,deleteWeightLine,checkDailyVerificationToday,saveBalanceSnapshot,
  completeSession as rpcComplete,applyLoss as apiApplyLoss,reallocateToSource as apiReallocateToSource,
  getSessionLabels,listSessions,autoContainerNos,clamp,LABEL_MM
}from "../../../utils/sampling.api";

import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* ---------- helpers ---------- */
const todayISO=()=>new Date().toISOString().slice(0,10);
const toDataURL=(src)=>new Promise((resolve,reject)=>{
  const img=new Image();
  img.crossOrigin="anonymous";
  img.onload=()=>{
    const cvs=document.createElement("canvas");
    cvs.width=img.width;
    cvs.height=img.height;
    const ctx=cvs.getContext("2d");
    ctx.drawImage(img,0,0);
    resolve(cvs.toDataURL("image/png"));
  };
  img.onerror=reject;
  img.src=src;
});

const fmt3=(v,dash="—")=>{
  const n=Number(v);
  return Number.isFinite(n)?n.toFixed(3):dash;
};
const fmt3Signed=(v)=>{
  const n=Number(v);
  if(!Number.isFinite(n))return "—";
  const s=Math.sign(n)<0?"-":"";
  return `${s}${Math.abs(n).toFixed(3)}`;
};
const keyOf=(obj)=>`${obj.serial_code}|${obj.material_code}|${obj.item_batch_no}`;

const METHODS=[
  {value:"TRANSFER_PUMP",label:"Transfer Pump"},
  {value:"MEASURING_VESSEL",label:"Calibrated Measuring Vessel"},
  {value:"OTHER",label:"Other / Not recorded"},
];

const sstr=(v)=> (v==null?"":String(v));

// Convert any qty+uom to kg; for L we use density_kg_per_l if available
const toKg=(qty,uom,materialCode,densityMap)=>{
  const q=Number(qty||0); const U=(uom||"KG").toUpperCase();
  if(!(q>0))return 0;
  if(U==="KG")return q;
  if(U==="G")return q/1000;
  if(U==="MG")return q/1e6;
  if(U==="L"){
    const d=Number(densityMap?.[materialCode]||0);
    return d>0?q*d:q;
  }
  return q;
};

// Robustly normalize container numbers from array or comma string
const normalizeContainerNos=(val)=>{
  if(!val)return [];
  if(Array.isArray(val))return val.map(String).filter(Boolean);
  if(typeof val==="string")return val.split(/[,\s]+/).map((x)=>x.trim()).filter(Boolean);
  return [];
};

const formatBalanceText=(b)=>{
  if(!b)return "—";
  const id=b.balance_id??b._code??b._uid??b.id??b.code??b.description??"";
  const model=b.model??b.balance_model??b.description??"";
  const cap=b.capacity??b.balance_capacity??"";
  const uom=b.uom??b.balance_uom??"";
  return `${id}${model?` · ${model}`:""}${cap?` · cap ${fmt3(cap)} ${uom||""}`:""}`;
};

// Try to fetch a balance snapshot if it wasn't hydrated on the session
const fetchBalanceText=async(supabaseClient,s,selectedBalance)=>{
  if(s?.balance_id||s?.balance_model||s?.balance_capacity||s?.balance_uom)return formatBalanceText(s);
  if(selectedBalance)return formatBalanceText(selectedBalance);
  try{
    const {data:snap}=await supabaseClient
      .from("qc_sampling_balance_snapshot")
      .select("balance_id, model, capacity, uom, description")
      .eq("sampling_uid",s.sampling_uid)
      .order("saved_at",{ascending:false})
      .limit(1)
      .maybeSingle();
    if(snap)return formatBalanceText(snap);
  }catch(_){}
  return "—";
};

// Session status chip
const SessionStatusChip=({status})=>{
  const base="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium";
  if(status==="COMPLETED"){
    return <span className={`${base} bg-emerald-50 text-emerald-700 border border-emerald-200`}>Completed</span>;
  }
  if(status==="IN_PROGRESS"||status==="STARTED"){
    return <span className={`${base} bg-sky-50 text-sky-700 border border-sky-200`}>In progress</span>;
  }
  return <span className={`${base} bg-amber-50 text-amber-700 border border-amber-200`}>Pending</span>;
};

// Relocation status chip (uses qty_to_reallocate)
const RelocStatusChip=({row})=>{
  const left=Number(row?.qty_to_reallocate||0);
  const base="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium";
  if(row?.status!=="COMPLETED"){
    return <span className={`${base} bg-slate-50 text-slate-700 border border-slate-200`}>Sampling pending</span>;
  }
  if(left>0){
    return <span className={`${base} bg-amber-50 text-amber-700 border border-amber-200`}>Relocation pending</span>;
  }
  return <span className={`${base} bg-emerald-50 text-emerald-700 border border-emerald-200`}>Relocation complete</span>;
};

// Preview: compute relocated amount from known pieces
const computeRelocatedKg=(row,pickQtyByUid)=>{
  const received=Number(pickQtyByUid[row.pick_uid]||0);
  if(!(received>0))return null;
  const selectedMass=Number(row.selected_mass_kg??row.selected_qty??0);
  const loss=Number(row.loss_qty||0);
  const left=Number(row.qty_to_reallocate||0);
  const moved=received-selectedMass-loss-left;
  return Math.max(0,+Number(moved).toFixed(3));
};

/* ---------- worklist fetch helper ---------- */
const getRelocWorklistRow=async(supabaseClient,sampling_uid)=>{
  const {data,error}=await supabaseClient
    .from("vw_qc_sampling_reloc_worklist")
    .select("*")
    .eq("sampling_uid",sampling_uid)
    .maybeSingle();
  if(error){console.warn("worklist row error",error);}
  return data||null;
};

/* ---------- session normalizer ---------- */
const normalizeSessions=(arr)=> (arr||[]).map((r)=>({
  ...r,
  selected_mass_kg:r.selected_mass_kg??r.selected_qty??0,
  selected_vol_l:r.selected_vol_l??0,
  qty_to_reallocate:r.qty_to_reallocate??r.qty_left_to_return_kg??0,
  completed_by:r.completed_by??r.completed_by_email??null,
}));

/* ---------- header ---------- */
const Header=({onRefresh,activeTab,setActiveTab,onOpenHelp})=>(
  <div className="rounded-2xl overflow-hidden mb-4">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">Quality Control • Sampling</h1>
        <div className="flex items-center gap-2">
          <div className="bg-white/10 rounded-lg p-0.5">
            <button
              className={`px-3 py-1.5 rounded ${activeTab==="manage"?"bg-white text-sky-700":"text-white hover:bg-white/20"}`}
              onClick={()=>setActiveTab("manage")}
            >
              <Settings className="inline w-4 h-4 mr-1"/>Manage
            </button>
            <button
              className={`px-3 py-1.5 rounded ${activeTab==="preview"?"bg-white text-sky-700":"text-white hover:bg-white/20"}`}
              onClick={()=>setActiveTab("preview")}
            >
              <Eye className="inline w-4 h-4 mr-1"/>Preview All
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center border border-white/20"
            title="Sampling Instructions"
          >
            <FileText className="w-4 h-4 mr-1"/>Instructions
          </button>

          <button type="button" onClick={onRefresh} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <RefreshCw className="w-4 h-4 mr-1"/>Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="quality-control"
            stepId="qc-sampling"
            className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
          />
        </div>
      </div>
    </div>
  </div>
);

export default function Sampling(){
  const [activeTab,setActiveTab]=useState("manage");
  const [loading,setLoading]=useState(false);
  const [userEmail,setUserEmail]=useState(null);

  // ✅ Instructions modal
  const [helpOpen,setHelpOpen]=useState(false);

  const commitContainerized=async(sampling_uid)=>{
    try{
      const {error}=await supabase.rpc("fn_qc_sampling_commit_containerized",{
        p_sampling_uid:sampling_uid
      });
      return {error:error||null};
    }catch(e){
      return {error:e};
    }
  };

  // ✅ tiny toast
  const [toast,setToast]=useState(null);
  const showToast=(kind,msg)=>{
    setToast({kind,msg,id:Date.now()});
    setTimeout(()=>setToast(null),3500);
  };

  // ✅ pick selection UI (declare ONCE)
  const [hiddenCompletedCount,setHiddenCompletedCount]=useState(0);
  const [selectedPick,setSelectedPick]=useState(null);

  // ✅ lists used later
  const [pickings,setPickings]=useState([]);
  const [pickQtyByUid,setPickQtyByUid]=useState({});

  // session
  const [session,setSession]=useState(null);
  const [dashboard,setDashboard]=useState(null);

  // labels
  const [pickLabels,setPickLabels]=useState([]);
  const [labelEdits,setLabelEdits]=useState({});
  const [sessionLabels,setSessionLabels]=useState([]);
  const [editingLabel,setEditingLabel]=useState(null);
  const [editingLabelDraft,setEditingLabelDraft]=useState({});

  // balances
  const [balances,setBalances]=useState([]);
  const [selectedBalance,setSelectedBalance]=useState(null);
  const [balanceStatus,setBalanceStatus]=useState(null);

  // weights
  const [weighMode,setWeighMode]=useState("standard");
  const [weights,setWeights]=useState([]);
  const [weightInput,setWeightInput]=useState({gross:"",tare:"",net:"",remarks:""});
  const [editingWeightId,setEditingWeightId]=useState(null);
  const [editingWeightDraft,setEditingWeightDraft]=useState({});

  // packs / label printing
  const [packs,setPacks]=useState({count:"",labelType:"CHEM"});
  const [labelExtra,setLabelExtra]=useState({mfgName:"",grnNo:"",arNo:"",mfgDate:"",expDate:"",sampledBy:"",date:todayISO()});

  // loss
  const [loss,setLoss]=useState({qty:"",reason:""});
  const [applyMsg,setApplyMsg]=useState(null);

  // reallocate UX
  const [reallocMsg,setReallocMsg]=useState(null);
  const [reallocState,setReallocState]=useState({phase:"idle",startQty:null,leftQty:null,lastUpdated:null});

  // preview-all
  const [allSessions,setAllSessions]=useState([]);

  // densities cache (material_code -> density_kg_per_l)
  const [densities,setDensities]=useState({});

  // materials map for friendly names
  const [materialsMap,setMaterialsMap]=useState({});

  // worklist row state
  const [worklistRow,setWorklistRow]=useState(null);

  /* computed */

  // 1) derive from weights FIRST (so it's defined before any use)
  const totalNetWeighed=useMemo(()=> (weights??[]).reduce((a,w)=>a+Number(w.net||0),0),[weights]);

  const computedSelectedMassKg=useMemo(()=> (sessionLabels??[]).reduce((a,r)=>a+(Number(r.sample_qty_mass_kg)||Number(r.sample_qty)||0),0),[sessionLabels]);
  const computedSelectedVolL=useMemo(()=> (sessionLabels??[]).reduce((a,r)=>a+Number(r.sample_qty_vol_l||0),0),[sessionLabels]);
  const computedSelectedCtn=useMemo(()=> (sessionLabels??[]).reduce((a,r)=>a+Number(r.sample_containers||0),0),[sessionLabels]);

  // Selected mass (actual only): prefer saved labels → weights → 0
  const selectedMassBasis=useMemo(()=>{
    const m=Number(computedSelectedMassKg||0);
    if(m>0)return +m.toFixed(3);
    if(totalNetWeighed>0)return +totalNetWeighed.toFixed(3);
    return 0;
  },[computedSelectedMassKg,totalNetWeighed]);

  // Remaining should subtract selectedMassBasis
  const remainingQtySigned=useMemo(()=>{
    const req=Number(session?.required_qty||0);
    return +(req-selectedMassBasis).toFixed(3);
  },[session?.required_qty,selectedMassBasis]);

  // pick header meta
  const receivedQty=useMemo(()=>Number(selectedPick?.total_qty||0),[selectedPick]);

  // relocation math (uses totalNetWeighed now safely)
  const qtyToReallocate=useMemo(()=>{
    const fromDash=Number(dashboard?.qty_to_reallocate);
    if(Number.isFinite(fromDash))return +fromDash.toFixed(3);
    const consumed=totalNetWeighed>0?totalNetWeighed:Number(computedSelectedMassKg||0);
    const lossQty=Number(session?.loss_qty||0);
    const val=receivedQty-consumed-lossQty;
    return Math.max(0,+val.toFixed(3));
  },[dashboard?.qty_to_reallocate,computedSelectedMassKg,session?.loss_qty,receivedQty,totalNetWeighed]);

  const materialRemaining=useMemo(()=>{
    const consumed=totalNetWeighed>0?totalNetWeighed:Number(computedSelectedMassKg||0);
    const lossQty=Number(session?.loss_qty||0);
    return Math.max(0,+(receivedQty-consumed-lossQty).toFixed(3));
  },[receivedQty,computedSelectedMassKg,session?.loss_qty,totalNetWeighed]);

  const resolveFromLocation=(pick,dash,s)=>(
    pick?.scanned_location
    || dash?.from_location
    || dash?.from_location_code
    || s?.from_location
    || s?.from_location_code
    || "—"
  );

  const resolveToLocation=(dash,s)=>(
    dash?.to_location
    || dash?.to_location_code
    || dash?.reported_to_location
    || dash?.report_to_location
    || s?.to_location
    || s?.to_location_code
    || s?.reported_to_location
    || s?.report_to_location
    || "—"
  );

  /* boot */
  useEffect(()=>{
    (async()=>{
      try{
        const {data:auth}=await supabase.auth.getUser();
        const user=auth?.user;
        setUserEmail(user?.email??null);
        setLabelExtra((s)=>({...s,sampledBy:user?.email??""}));

        const [{data:picks},{data:sess}]=await Promise.all([getPickings(200),listSessions(500)]);

        // Fetch densities and friendly names for visible materials
        const matCodes=Array.from(new Set((picks||[]).map((p)=>p.material_code)));
        if(matCodes.length){
          const [densRes,namesRes]=await Promise.all([
            supabase.from("qc_material_density").select("material_code,density_kg_per_l").in("material_code",matCodes),
            supabase.from("materials").select("code,name").in("code",matCodes),
          ]);
          const dmap={};(densRes.data||[]).forEach((d)=>(dmap[d.material_code]=Number(d.density_kg_per_l)));
          setDensities(dmap);
          const mmap={};(namesRes.data||[]).forEach((m)=>(mmap[m.code]=m.name));
          setMaterialsMap(mmap);
        }else{
          setDensities({}); setMaterialsMap({});
        }

        const completedPickUids=new Set((sess??[]).filter((s)=>s.status==="COMPLETED"&&s.pick_uid).map((s)=>s.pick_uid));
        const visible=(picks??[]).filter((p)=>!completedPickUids.has(p.pick_uid));
        setHiddenCompletedCount((picks??[]).length-visible.length);
        setPickings(visible);

        // normalize + set sessions for Preview
        const sessNorm=normalizeSessions(sess);
        setAllSessions(sessNorm);

        // prime pick header qty for relocated computation
        const uids=Array.from(new Set((sessNorm||[]).map((x)=>x.pick_uid).filter(Boolean)));
        if(uids.length){
          const {data:pkRows}=await supabase.from("qc_picking").select("pick_uid,total_qty").in("pick_uid",uids);
          const map={};(pkRows||[]).forEach((p)=>(map[p.pick_uid]=Number(p.total_qty||0)));
          setPickQtyByUid(map);
        }else{
          setPickQtyByUid({});
        }
      }catch(e){
        console.error("Sampling boot failed:",e);
      }
    })();
  },[]);

  /* pick change -> labels + balances + GRN meta */
  useEffect(()=>{
    (async()=>{
      if(!selectedPick?.pick_uid){
        setPickLabels([]);
        return;
      }
      try{
        const [{data:labels},{data:bals}]=await Promise.all([
          getPickLabels(selectedPick.pick_uid),
          getBalancesByArea(selectedPick.area_uid),
        ]);
        setPickLabels(labels??[]);
        setBalances(bals??[]);

        const defaultDensity=densities[selectedPick.material_code]??null;

        const seed={};
        (labels??[]).forEach((r)=>{
          seed[r.label_uid]={
            basis:"MASS",
            sample_qty_mass_kg:"",
            sample_qty_vol_l:"",
            density_kg_per_l:defaultDensity,
            sample_method:"TRANSFER_PUMP",
            device_id:"",
            sample_qty:"",
            sample_containers:"",
            container_nos:r.container_nos??[],
          };
        });
        setLabelEdits(seed);

        const {data:grnMeta}=await getGrnMetaByBatch(selectedPick.material_code,selectedPick.item_batch_no);
        if(grnMeta){
          const mfgDateISO=grnMeta.mfg_date?String(grnMeta.mfg_date).slice(0,10):"";
          const expDateISO=grnMeta.exp_date?String(grnMeta.exp_date).slice(0,10):"";
          setLabelExtra((s)=>({
            ...s,
            mfgName:grnMeta.manufacturer??s.mfgName,
            grnNo:grnMeta.grn_no??grnMeta.grn??s.grnNo,
            arNo:grnMeta.analytical_ref_no??grnMeta.analytica_ref_no??grnMeta.ar_no??s.arNo,
            mfgDate:mfgDateISO||s.mfgDate,
            expDate:expDateISO||s.expDate,
          }));
        }
      }catch(e){
        console.warn("Pick-change load failed:",e?.message||e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selectedPick?.pick_uid]);

  /* landing via Preview All -> hydrate */
  useEffect(()=>{
    (async()=>{
      if(!session?.sampling_uid)return;

      const [{data:w},{data:sl}]=await Promise.all([
        getWeights(session.sampling_uid),
        getSessionLabels(session.sampling_uid),
      ]);
      setWeights(w??[]);
      setSessionLabels(sl??[]);

      if(!selectedPick?.pick_uid&&session.pick_uid){
        const {data:pk}=await supabase
          .from("qc_picking")
          .select("pick_uid, serial_code, ama_no, area_uid, material_code, item_batch_no, uom, scanned_location, total_qty, total_containers")
          .eq("pick_uid",session.pick_uid)
          .maybeSingle();
        if(pk)setSelectedPick(pk);

        const {data:labels}=await getPickLabels(session.pick_uid);
        if(labels)setPickLabels(labels);
      }
    })();
  },[session?.sampling_uid,session?.pick_uid,selectedPick?.pick_uid]);

  const refreshSessionAndDash=async(sampling_uid)=>{
    const [{data:ses},{data:dash},{data:sl},{data:w}]=await Promise.all([
      getSession(sampling_uid),getDashboard(sampling_uid),getSessionLabels(sampling_uid),getWeights(sampling_uid),
    ]);
    if(ses)setSession(ses);
    if(dash)setDashboard(dash);
    if(sl)setSessionLabels(sl);
    if(w)setWeights(w);

    const wl=await getRelocWorklistRow(supabase,sampling_uid);
    setWorklistRow(wl);
  };

  const hardRefresh=async()=>{
    const [{data:picks},{data:sess}]=await Promise.all([getPickings(200),listSessions(500)]);
    const completed=new Set((sess??[]).filter((s)=>s.status==="COMPLETED").map((s)=>keyOf(s)));
    const visible=(picks??[]).filter((p)=>!completed.has(keyOf(p)));
    setHiddenCompletedCount((picks??[]).length-visible.length);
    setPickings(visible);
    setAllSessions(normalizeSessions(sess));
    try{
      const uids=(sess??[]).map((x)=>x.pick_uid).filter(Boolean);
      if(uids.length){
        const {data:pkRows}=await supabase.from("qc_picking").select("pick_uid, total_qty").in("pick_uid",uids);
        const map={};
        (pkRows||[]).forEach((p)=>(map[p.pick_uid]=Number(p.total_qty||0)));
        setPickQtyByUid(map);
      }else{
        setPickQtyByUid({});
      }
    }catch(_){
      setPickQtyByUid({});
    }
    if(session){
      await refreshSessionAndDash(session.sampling_uid);
    }
  };

  /* ---------- REQUIRED QTY (FIX) ----------
     Goal: Required sampling quantity must come from area assignment (e.g., 0.500 kg),
     NOT from received qty (e.g., 40.000 kg).
  */
  const getRequiredQtyForPick=async(pick,densMap)=>{
    const mat=pick.material_code;

    // ✅ Priority 1: assignment header + items (best “server truth” for sampling qty)
    // (works when qc_area_assignment stores ama_no + area_uid; items store qty_to_sample)
    try{
      const {data:hdrs,error:hErr}=await supabase
        .from("qc_area_assignment")
        .select("assignment_uid")
        .eq("area_uid",pick.area_uid)
        .eq("ama_no",pick.ama_no)
        .eq("status","ASSIGNED");
      if(!hErr&&(hdrs||[]).length){
        const aUids=(hdrs||[]).map((h)=>h.assignment_uid).filter(Boolean);
        if(aUids.length){
          const {data:it,error:iErr}=await supabase
            .from("qc_area_assignment_items")
            .select("qty_to_sample,uom,material_code,status")
            .in("assignment_uid",aUids)
            .eq("material_code",mat)
            .eq("status","ASSIGNED");
          if(!iErr&&(it||[]).length){
            const kg=(it||[]).reduce((s,r)=>s+toKg(r.qty_to_sample,r.uom,mat,densMap),0);
            if(kg>0)return +Number(kg).toFixed(3);
          }
        }
      }
    }catch(_){}

    // ✅ Priority 2: view (AMA/Area/Material)
    try{
      const {data:reqRows,error:reqErr}=await supabase
        .from("vw_qc_ama_area_details")
        .select("qty,uom")
        .eq("area_uid",pick.area_uid)
        .eq("material_code",mat)
        .eq("ama_no",pick.ama_no);
      if(!reqErr&&(reqRows||[]).length){
        const kg=(reqRows||[]).reduce((s,r)=>s+toKg(r.qty,r.uom,mat,densMap),0);
        if(kg>0)return +Number(kg).toFixed(3);
      }
    }catch(_){}

    // ✅ Priority 3: label-linked items (if assignment items are label_uid based)
    try{
      const {data:lbls}=await supabase
        .from("qc_picking_labels")
        .select("label_uid")
        .eq("pick_uid",pick.pick_uid);
      const labelUids=(lbls||[]).map((x)=>x.label_uid);
      if(labelUids.length){
        const {data:itms}=await supabase
          .from("qc_area_assignment_items")
          .select("qty_to_sample,uom,material_code,status")
          .in("label_uid",labelUids)
          .eq("material_code",mat)
          .eq("status","ASSIGNED");
        if((itms||[]).length){
          const kg=(itms||[]).reduce((s,r)=>s+toKg(r.qty_to_sample,r.uom,mat,densMap),0);
          if(kg>0)return +Number(kg).toFixed(3);
        }
      }
    }catch(_){}

    // 🚫 Never default to received qty as “required sampling qty”
    return 0;
  };

  /* start session */
  const handleStartSession=async()=>{
    if(!selectedPick)return;

    const {data:existing}=await findOpenSession({
      serial_code:selectedPick.serial_code,
      material_code:selectedPick.material_code,
      item_batch_no:selectedPick.item_batch_no,
      pick_uid:selectedPick.pick_uid
    });
    if(existing){
      setSession(existing);
      await refreshSessionAndDash(existing.sampling_uid);
      setActiveTab("manage");
      return;
    }

    let requiredQty=0;
    try{
      requiredQty=await getRequiredQtyForPick(selectedPick,densities);
    }catch(_){
      requiredQty=0;
    }

    const {data:created,error}=await createSessionFromPick(selectedPick,requiredQty);
    if(error){ alert(`Could not start session: ${error.message}`); return; }

    setSession(created);
    await refreshSessionAndDash(created.sampling_uid);
    setActiveTab("manage");
  };

  /* ---------- MASS ⇄ VOLUME helpers ---------- */
  const computeMassFromVol=(volL,density)=>{
    const v=Number(volL);
    const d=Number(density);
    if(!(v>0)||!(d>0))return "";
    return +(v*d).toFixed(3);
  };
  const computeVolFromMass=(massKg,density)=>{
    const m=Number(massKg);
    const d=Number(density);
    if(!(m>0)||!(d>0))return "";
    return +(m/d).toFixed(3);
  };

  /* add / upsert label */
  const addLabelToSession=async(labelRow)=>{
    if(!session)return;
    const edit=labelEdits[labelRow.label_uid]||{};

    // normalize + convert
    const density=Number(edit.density_kg_per_l||0)||null;
    const basis=edit.basis||"MASS";
    let massKg=Number(edit.sample_qty_mass_kg||0);
    let volL=Number(edit.sample_qty_vol_l||0);

    if(basis==="MASS"&&!(volL>0)&&massKg>0&&density)volL=computeVolFromMass(massKg,density);
    if(basis==="VOLUME"&&!(massKg>0)&&volL>0&&density)massKg=computeMassFromVol(volL,density);

    let sample_qty=massKg||0;

    const sample_containers=parseInt(edit.sample_containers||0,10);
    let container_nos=edit.container_nos||[];

    if((!container_nos||container_nos.length===0)&&sample_containers>0){
      container_nos=autoContainerNos(clamp(sample_containers,0,Number(labelRow.containers||0)));
    }

    const today=new Date(todayISO());
    if(labelRow.exp_date&&new Date(labelRow.exp_date)<today)return alert(`Label ${labelRow.label_uid} is expired.`);
    if(labelRow.next_inspection_date&&new Date(labelRow.next_inspection_date)<today){
      if(!confirm(`Label ${labelRow.label_uid}: Retest/Next inspection date has passed. Continue?`))return;
    }
    if(!(massKg>0)&&!(volL>0))return alert("Enter sample quantity (kg or L) > 0");
    if(massKg>Number(labelRow.qty||Number.POSITIVE_INFINITY))return alert("Sample mass cannot exceed label qty (kg).");
    if(sample_containers<=0||sample_containers>Number(labelRow.containers||0))return alert("Invalid sample containers count.");
    if(container_nos.length&&container_nos.length!==sample_containers)return alert("Container numbers count must equal sample containers.");

    if(session.material_code!==selectedPick.material_code||session.item_batch_no!==selectedPick.item_batch_no)
      return alert("Selected label does not match session material/batch.");

    const req=Number(session.required_qty||0);
    const remaining=+(req-selectedMassBasis).toFixed(3);
    if(req>0&&massKg>remaining&&remaining>0){
      if(!confirm(`Selected sample mass (${fmt3(massKg)} kg) exceeds remaining (${fmt3(remaining)} kg). Use ${fmt3(remaining)} kg instead?`))return;
      massKg=+remaining.toFixed(3);
      if(density)volL=computeVolFromMass(massKg,density);
      sample_qty=massKg;
    }

    const payload={
      sampling_uid:session.sampling_uid,
      labelRow,
      sample_qty,
      sample_containers,
      container_nos,
      sample_qty_mass_kg:massKg||null,
      sample_qty_vol_l:volL||null,
      density_kg_per_l:density||null,
      sample_basis:basis,
      sample_method:edit.sample_method||null,
      device_id:(edit.device_id||"").trim()||null,
    };

    let err=null;
    try{
      const {error}=await upsertSessionLabel(payload);
      err=error||null;
    }catch(e){
      err=e;
    }

    if(err&&String(err.message||"").toLowerCase().includes("unexpected argument")){
      const {error:legacyError}=await upsertSessionLabel({
        sampling_uid:session.sampling_uid,
        labelRow,
        sample_qty:sample_qty,
        sample_containers,
        container_nos,
      });
      if(legacyError){
        alert(`Could not add label: ${legacyError.message}`);
        return;
      }
      try{
        await supabase.from("qc_sampling_session_labels")
          .update({
            sample_qty_mass_kg:massKg||null,
            sample_qty_vol_l:volL||null,
            density_kg_per_l:density||null,
            sample_basis:basis,
            sample_method:edit.sample_method||null,
            device_id:(edit.device_id||"").trim()||null,
          })
          .eq("sampling_uid",session.sampling_uid)
          .eq("label_uid",labelRow.label_uid);
      }catch(e2){
        console.warn("Patch new cols failed",e2);
      }
    }else if(err){
      alert(`Could not add label: ${err.message||err}`);
      return;
    }

    await refreshSessionAndDash(session.sampling_uid);
    alert("Label added to session.");
  };

  /* balance validate & snapshot */
  const validateAndSaveBalance=async()=>{
    if(!session||!selectedBalance)return;
    setBalanceStatus(null);

    if(selectedBalance.stamping_due_on&&selectedBalance.stamping_due_on<todayISO()){
      setBalanceStatus("⚠️ Stamping due date is past. Cannot proceed.");
      return;
    }

    const token=selectedBalance._code??selectedBalance.balance_id??selectedBalance._uid??selectedBalance.id??"";

    const {ok,msg}=await checkDailyVerificationToday(token);
    if(!ok){
      setBalanceStatus(`⚠️ ${msg}`);
      return;
    }

    const {error:uerr}=await saveBalanceSnapshot(session.sampling_uid,selectedBalance,todayISO());
    if(uerr)setBalanceStatus(`Failed to save balance: ${uerr.message}`);
    else{
      setBalanceStatus("✅ Balance validated & saved.");
      setSession((s)=>s?{
        ...s,
        balance_id:selectedBalance.balance_id??selectedBalance._code??selectedBalance._uid??selectedBalance.id??s.balance_id,
        balance_model:selectedBalance.model??selectedBalance.description??s.balance_model,
        balance_capacity:selectedBalance.capacity??s.balance_capacity,
        balance_uom:selectedBalance.uom??s.balance_uom,
      }:s);
    }
    await refreshSessionAndDash(session.sampling_uid);
  };

  /* add weight */
  const addWeight=async()=>{
    if(!session)return;

    const gross=Number(weightInput.gross||0);
    const tareIn=Number(weightInput.tare||0);
    const netIn=Number(weightInput.net||0);

    let tare=tareIn;
    let net=netIn;

    if(weighMode==="standard"){
      if(gross<=0||tare<=0||tare>=gross)return alert("Standard Weighing: enter valid Gross and Tare (gross > tare > 0).");
    }else{
      if(gross<=0)return alert("Gross Weighing: enter Gross > 0.");
      if(tare<=0&&net<=0)return alert("Enter either Net or Tare.");
      if(tare>0&&net>0)return alert("Enter only one of Net or Tare, not both.");

      if(net>0){
        tare=+(gross-net).toFixed(3);
        if(tare<=0||tare>=gross)return alert("Derived Tare is invalid (check Gross/Net).");
      }else{
        if(tare>=gross)return alert("Tare must be < Gross.");
        net=+(gross-tare).toFixed(3);
      }
    }

    const {data,error}=await addWeightLine({sampling_uid:session.sampling_uid,gross,tare,remarks:weightInput.remarks||null});
    if(error)return alert(error.message);

    setWeights((w)=>[...w,data]);
    setWeightInput({gross:"",tare:"",net:"",remarks:""});
  };

  /* loss — fallback when RPC missing */
  const submitLoss=async()=>{
    setApplyMsg(null);
    if(!session)return;
    const qty=Number(loss.qty||0);
    const reason=(loss.reason||"").trim();
    if(!(qty>0))return setApplyMsg("Enter a loss/rejected quantity > 0.");
    if(!reason)return setApplyMsg("Enter a reason for loss/rejection.");

    try{
      const {error}=await apiApplyLoss(session.sampling_uid,qty,reason);
      if(error)throw error;
      setApplyMsg("✅ Loss applied.");
    }catch(e){
      const msg=String(e?.message||"");
      if(msg.includes("Could not find the function")||msg.includes("function")||msg.includes("rpc")){
        const {error:uerr}=await supabase
          .from("qc_sampling_session")
          .update({loss_qty:qty,loss_reason:reason,updated_at:new Date().toISOString()})
          .eq("sampling_uid",session.sampling_uid);
        if(uerr){
          setApplyMsg(`⚠️ ${uerr.message}`);
          return;
        }
        setApplyMsg("✅ Loss applied (fallback).");
      }else{
        setApplyMsg(`⚠️ ${msg||"Apply loss failed."}`);
        return;
      }
    }
    await refreshSessionAndDash(session.sampling_uid);
  };

  /* reallocate */
  const doReallocate=async()=>{
    setReallocMsg(null);
    if(!session)return;
    try{
      const {error}=await apiReallocateToSource(session.sampling_uid);
      if(error)throw error;
      setReallocMsg("⏳ Relocation queued…");
      setReallocState({phase:"queued",startQty:qtyToReallocate,leftQty:qtyToReallocate,lastUpdated:Date.now()});
    }catch(e){
      const msg=String(e?.message||"");
      setReallocState((s)=>({...s,phase:"error"}));
      if(msg.includes("Could not find the function")){
        setReallocMsg("⚠️ Reallocation RPC missing (fn_qc_sampling_reallocate).");
      }else{
        setReallocMsg(`⚠️ ${msg||"Reallocation failed."}`);
      }
    }
  };

  const reallocEvenIfInProgress=async(sampling_uid,currentStatus)=>{
    if(currentStatus!=="COMPLETED"){
      const ok=confirm("This session is still IN_PROGRESS. Continue to reallocate anyway?");
      if(!ok)return;
    }
    await doReallocate();
  };

  // reallocate polling (worklist + dashboard)
  useEffect(()=>{
    if(!session?.sampling_uid)return;
    if(!["queued","moving"].includes(reallocState.phase))return;

    const id=setInterval(async()=>{
      const [dash,wl]=await Promise.all([
        getDashboard(session.sampling_uid).then((r)=>r.data).catch(()=>null),
        getRelocWorklistRow(supabase,session.sampling_uid),
      ]);
      if(dash) setDashboard(dash);
      if(wl) setWorklistRow(wl);

      const left=Number(wl?.remaining_to_relocate_kg??dash?.qty_to_reallocate??0);
      const phase=left>0?"moving":"done";
      setReallocState((s)=>({...s,phase,leftQty:+left.toFixed(3),lastUpdated:Date.now()}));

      if(phase==="done"){
        const hopTxt=dash?.last_move_qty&&(dash?.from_location||dash?.to_location)
          ?` Last hop ${fmt3(dash.last_move_qty)} from ${dash.from_location??"—"} → ${dash.to_location??"—"} @ ${dash.last_move_at?new Date(dash.last_move_at).toLocaleString():"—"}.`
          :"";
        setReallocMsg(`✅ Relocation done.${hopTxt}`);
        showToast("success","Relocation completed.");
        clearInterval(id);
        await refreshSessionAndDash(session.sampling_uid);
        await hardRefresh();
      }
    },2500);
    return ()=>clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[reallocState.phase,session?.sampling_uid]);

  // complete session with commit + refresh + jump
  const completeSession=async()=>{
    if(!session) return;

    try{
      const {error:cerr}=await commitContainerized(session.sampling_uid);
      if(cerr) throw cerr;
    }catch(e){
      const msg=String(e?.message||"");
      console.warn("[Sampling] completeSession primary failed:",msg);

      try{
        const {error}=await rpcComplete(session.sampling_uid);
        if(error) throw error;
      }catch(e2){
        const ok=confirm("Sampling completion failed.\nFallback: directly mark COMPLETE in DB?");
        if(!ok) return;

        const {error:uerr}=await supabase
          .from("qc_sampling_session")
          .update({
            status:"COMPLETED",
            completed_at:new Date().toISOString(),
            completed_by:userEmail??null
          })
          .eq("sampling_uid",session.sampling_uid);

        if(uerr){
          alert(`Fallback failed: ${uerr.message}`);
          return;
        }
      }
    }

    try{
      const {error}=await apiReallocateToSource(session.sampling_uid);
      if(error) console.warn("[Sampling] reallocate warn:",error.message);
    }catch(_){}

    await refreshSessionAndDash(session.sampling_uid);
    await hardRefresh();
    showToast("success","Sampling completed and consumption recorded.");
    setActiveTab("preview");
  };

  /* ---------- containerized label helpers ---------- */

  const mergeSavedAndDraftLabels=(savedArr,edits,sourceLabels)=>{
    const rows=[...(savedArr||[])];
    (sourceLabels||[]).forEach((pl)=>{
      const e=edits?.[pl.label_uid]||{};
      const hasMass=Number(e.sample_qty_mass_kg||0)>0;
      const hasVol=Number(e.sample_qty_vol_l||0)>0;
      const c=parseInt(e.sample_containers||0,10);
      if((hasMass||hasVol)&&c>0){
        const safeC=clamp(c,0,Number(pl.containers||0));
        const nos=e.container_nos&&e.container_nos.length===safeC?e.container_nos:autoContainerNos(safeC);
        rows.push({
          label_uid:pl.label_uid,
          sample_qty_mass_kg:Number(e.sample_qty_mass_kg||0)||null,
          sample_qty_vol_l:Number(e.sample_qty_vol_l||0)||null,
          density_kg_per_l:Number(e.density_kg_per_l||0)||null,
          sample_method:e.sample_method||null,
          device_id:e.device_id||null,
          sample_containers:safeC,
          container_nos:nos,
        });
      }
    });
    return rows;
  };

  const getDraftContainerCount=(edits,sourceLabels)=>{
    let sum=0;
    (sourceLabels||[]).forEach((pl)=>{
      const e=edits?.[pl.label_uid]||{};
      const hasMass=Number(e.sample_qty_mass_kg||0)>0;
      const hasVol=Number(e.sample_qty_vol_l||0)>0;
      const c=parseInt(e.sample_containers||0,10);
      if((hasMass||hasVol)&&c>0){
        sum+=clamp(c,0,Number(pl.containers||0));
      }
    });
    return sum;
  };

  const buildContainerLabels=(labelsArr)=>{
    const out=[];
    (labelsArr||[]).forEach((r)=>{
      const ctn=Math.max(1,Number(r.sample_containers||0));
      const massPer=ctn>0?Number(r.sample_qty_mass_kg||0)/ctn:Number(r.sample_qty_mass_kg||0);
      const volPer=ctn>0?Number(r.sample_qty_vol_l||0)/ctn:Number(r.sample_qty_vol_l||0);
      const nums=r.container_nos&&r.container_nos.length?r.container_nos:autoContainerNos(ctn);
      for(let i=0;i<ctn;i++){
        out.push({massKg:+Number(massPer||0).toFixed(3)||null,volL:+Number(volPer||0).toFixed(3)||null,container_no:nums[i]??i+1});
      }
    });
    return out;
  };

  /* PDF: 100×90 label — one per sampled container (i of N) */
  const printLabelPDF=async(rowSession=null)=>{
    setLoading(true);
    try{
      const s=rowSession||session;
      if(!s)throw new Error("No session.");

      const [{data:sl},{data:pickMeta}]=await Promise.all([
        getSessionLabels(s.sampling_uid),
        getGrnMetaByBatch(s.material_code,s.item_batch_no),
      ]);

      let wRows=[];
      if(session&&s.sampling_uid===session.sampling_uid){ wRows=weights||[]; }
      else{
        const {data:wFetched}=await getWeights(s.sampling_uid);
        wRows=wFetched||[];
      }

      const merged=mergeSavedAndDraftLabels(sl||[],labelEdits,pickLabels);
      let perContainer=buildContainerLabels(merged);

      if(perContainer.length===0&&wRows.length>0){
        perContainer=wRows.map((rw,i)=>({massKg:+Number(rw.net||0).toFixed(3)||null,volL:null,container_no:i+1}));
      }

      if(perContainer.length===0){
        const inferredDraft=getDraftContainerCount(labelEdits,pickLabels);
        const N=Math.max(1,inferredDraft||Number(packs.count||0));
        const totalMass=(merged||[]).reduce((a,r)=>a+Number(r.sample_qty_mass_kg||0),0)
          || selectedMassBasis
          || 0;
        const totalVol=(merged||[]).reduce((a,r)=>a+Number(r.sample_qty_vol_l||0),0);
        const massPer=N>0?+((Number(totalMass)||0)/N).toFixed(3):0;
        const volPer=N>0&&totalVol>0?+((Number(totalVol)||0)/N).toFixed(3):null;
        perContainer=Array.from({length:N},(_,i)=>({massKg:massPer||null,volL:volPer||null,container_no:i+1}));
      }

      const logoData=await toDataURL(logo).catch(()=>null);
      const doc=new jsPDF({orientation:"p",unit:"mm",format:LABEL_MM});
      const pageW=LABEL_MM[0]; const pageH=LABEL_MM[1];

      const drawOne=(idx,item)=>{
        const margin=5; const maxW=pageW-margin*2;
        const wrap=(t,extraLeft=32)=>doc.splitTextToSize(sstr(t)||"—",Math.max(10,maxW-extraLeft));
        if(logoData)doc.addImage(logoData,"PNG",margin,margin-1,10,10);
        doc.setTextColor(0,0,0);

        const title=packs.labelType==="CHEM"?"Sampled for Chemical Analysis":"Packaging Material Sampled for Analysis";
        doc.setFontSize(12).setFont("helvetica","bold");
        const titleLines=doc.splitTextToSize(sstr(title),maxW-14);
        doc.text(titleLines,margin+12,margin+5);
        let y=margin+14+(Array.isArray(titleLines)?(titleLines.length-1)*4:0);

        const L=(k,v)=>{
          doc.setFont("helvetica","bold").setFontSize(9); doc.text(sstr(`${k}:`),margin,y);
          doc.setFont("helvetica","normal"); const lines=wrap(sstr(v),32); doc.text(lines,margin+32,y);
          const used=Array.isArray(lines)?lines.length:1; y+=6*used;
        };

        L(packs.labelType==="CHEM"?"Material":"Packaging Mat.",sstr(s.material_code));
        L("Batch",sstr(s.item_batch_no));
        const qtyTxt=item?.massKg&&item?.volL?`${sstr(fmt3(item.massKg))} kg (${sstr(fmt3(item.volL))} L)`:
          item?.massKg?`${sstr(fmt3(item.massKg))} kg`:
          item?.volL?`${sstr(fmt3(item.volL))} L`:"—";
        L("Sampled Qty",qtyTxt);

        L("A.R. No.",sstr(labelExtra.arNo||pickMeta?.analytical_ref_no||pickMeta?.analytica_ref_no));
        L("GRN No.",sstr(labelExtra.grnNo||pickMeta?.grn_no||pickMeta?.grn));
        if(packs.labelType==="CHEM")L("Mfg. Date",sstr(labelExtra.mfgDate||(pickMeta?.mfg_date&&String(pickMeta.mfg_date).slice(0,10))));
        L("Exp. Date",sstr(labelExtra.expDate||(pickMeta?.exp_date&&String(pickMeta.exp_date).slice(0,10))));
        L("Name of Mfg.",sstr(labelExtra.mfgName||pickMeta?.manufacturer));
        L("Sampled By",sstr(labelExtra.sampledBy||userEmail));
        L("Date",sstr(labelExtra.date||todayISO()));

        doc.setFont("helvetica","bold").setFontSize(9)
          .text(sstr(`Container ${idx+1} of ${perContainer.length}`),pageW-margin-36,pageH-margin);
      };

      perContainer.forEach((item,i)=>{ if(i>0)doc.addPage("p",LABEL_MM); drawOne(i,item); });
      const name=`Sampling-Label-${sstr(s.material_code)}-${sstr(s.item_batch_no)}.pdf`;
      doc.save(name);
    }finally{ setLoading(false); }
  };

  /* HTML: 100×90 label — one per sampled container (no PDF) */
  const printLabelsHTML=async(rowSession=null)=>{
    const s=rowSession||session;
    if(!s)return alert("No session.");

    const [{data:sl},{data:pickMeta}]=await Promise.all([
      getSessionLabels(s.sampling_uid),
      getGrnMetaByBatch(s.material_code,s.item_batch_no),
    ]);

    let wRows=[];
    if(session&&s.sampling_uid===session.sampling_uid){ wRows=weights||[]; }
    else{
      const {data:wFetched}=await getWeights(s.sampling_uid);
      wRows=wFetched||[];
    }

    const merged=mergeSavedAndDraftLabels(sl||[],labelEdits,pickLabels);
    let perContainer=buildContainerLabels(merged);

    if(perContainer.length===0&&wRows.length>0){
      perContainer=wRows.map((rw,i)=>({massKg:+Number(rw.net||0).toFixed(3)||null,volL:null,container_no:i+1}));
    }

    if(perContainer.length===0){
      const inferredDraft=getDraftContainerCount(labelEdits,pickLabels);
      const N=Math.max(1,inferredDraft||Number(packs.count||0));
      const totalMass=(merged||[]).reduce((a,r)=>a+Number(r.sample_qty_mass_kg||0),0)
        || selectedMassBasis
        || 0;
      const totalVol=(merged||[]).reduce((a,r)=>a+Number(r.sample_qty_vol_l||0),0);
      const massPer=N>0?+((Number(totalMass)||0)/N).toFixed(3):0;
      const volPer=N>0&&totalVol>0?+((Number(totalVol)||0)/N).toFixed(3):null;
      perContainer=Array.from({length:N},(_,i)=>({massKg:massPer||null,volL:volPer||null,container_no:i+1}));
    }

    const isChem=packs.labelType==="CHEM";
    const title=isChem?"Sampled for Chemical Analysis":"Packaging Material Sampled for Analysis";
    const logoURL=(typeof logo==="string"?logo:null)||"";
    const safeDash=(x)=>{const v=sstr(x);return v===""?"—":v;};
    const fmt=(n)=>{const v=Number(n);return Number.isFinite(v)?String(v.toFixed(3)):"—";};

    const labelsHtml=perContainer.map((item,i)=>{
      const qtyTxt=item?.massKg&&item?.volL?`${fmt(item.massKg)} kg (${fmt(item.volL)} L)`:
        item?.massKg?`${fmt(item.massKg)} kg`:
        item?.volL?`${fmt(item.volL)} L`:"—";
      return `
      <section class="label">
        <div class="head">${logoURL?`<img src="${logoURL}" alt="logo" />`:""}<div class="title">${sstr(title)}</div></div>
        <div class="kv"><div class="k">${isChem?"Material":"Packaging Mat."}:</div><div class="v">${safeDash(s.material_code)}</div></div>
        <div class="kv"><div class="k">Batch:</div><div class="v">${safeDash(s.item_batch_no)}</div></div>
        <div class="kv"><div class="k">Sampled Qty:</div><div class="v">${sstr(qtyTxt)}</div></div>
        <div class="kv"><div class="k">A.R. No.:</div><div class="v">${safeDash(labelExtra.arNo||pickMeta?.analytical_ref_no||pickMeta?.analytica_ref_no)}</div></div>
        <div class="kv"><div class="k">GRN No.:</div><div class="v">${safeDash(labelExtra.grnNo||pickMeta?.grn_no||pickMeta?.grn)}</div></div>
        ${isChem?`<div class="kv"><div class="k">Mfg. Date:</div><div class="v">${safeDash(labelExtra.mfgDate||(pickMeta?.mfg_date&&String(pickMeta.mfg_date).slice(0,10)))}</div></div>`:""}
        <div class="kv"><div class="k">Exp. Date:</div><div class="v">${safeDash(labelExtra.expDate||(pickMeta?.exp_date&&String(pickMeta.exp_date).slice(0,10)))}</div></div>
        <div class="kv"><div class="k">Name of Mfg.:</div><div class="v">${safeDash(labelExtra.mfgName||pickMeta?.manufacturer)}</div></div>
        <div class="kv"><div class="k">Sampled By:</div><div class="v">${safeDash(labelExtra.sampledBy||userEmail)}</div></div>
        <div class="kv"><div class="k">Date:</div><div class="v">${safeDash(labelExtra.date||todayISO())}</div></div>
        <div class="footer">Container ${i+1} of ${perContainer.length}</div>
      </section>
    `;
    }).join("");

    const html=`<!doctype html>
<html><head><meta charset="utf-8"/><title>Labels</title>
<style>
  @page{size:100mm 90mm;margin:0;}
  html,body{margin:0;padding:0;}
  .label{width:100mm;height:90mm;box-sizing:border-box;padding:5mm;page-break-after:always;
    font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000;display:flex;flex-direction:column;}
  .head{display:flex;align-items:center;gap:5mm;margin-bottom:3mm;}
  .head img{height:10mm;}
  .title{font-weight:700;font-size:12pt;line-height:1.1;}
  .kv{display:flex;margin:1.2mm 0;}
  .k{width:33mm;font-weight:700;}
  .v{flex:1;}
  .footer{margin-top:auto;text-align:right;font-weight:700;font-size:9pt;}
</style></head>
<body>${labelsHtml}
<script>window.onload=()=>window.print();</script>
</body></html>`;

    const w=window.open("","_blank");
    w.document.write(html);
    w.document.close();
  };

  /* PDF: A4 report */
  const printReportPDF=async(rowSession=null)=>{
    setLoading(true);
    try{
      const s=rowSession||session;
      if(!s)throw new Error("No session.");

      const labelsP=getSessionLabels(s.sampling_uid);
      const weightsP=getWeights(s.sampling_uid);
      const dashP=getDashboard(s.sampling_uid);
      const pickHdrP=s.pick_uid
        ?supabase.from("qc_picking").select("scanned_location, total_qty").eq("pick_uid",s.pick_uid).maybeSingle()
        :Promise.resolve({data:null});

      const [{data:sl},{data:w},{data:dash},pickHdrRes]=await Promise.all([labelsP,weightsP,dashP,pickHdrP]);

      const labelsArr=sl||[];
      const weightsArr=w||[];
      const totalNet=(weightsArr||[]).reduce((a,r)=>a+Number(r.net||0),0);

      let sampledMass=(labelsArr||[]).reduce((a,r)=>a+(Number(r.sample_qty_mass_kg)||Number(r.sample_qty)||0),0);
      let sampledVol=(labelsArr||[]).reduce((a,r)=>a+Number(r.sample_qty_vol_l||0),0);
      if(!(sampledMass>0))sampledMass=totalNet;

      const mergedForNos=mergeSavedAndDraftLabels(labelsArr,labelEdits,pickLabels);
      const sampledCtnSaved=(mergedForNos||[]).reduce((a,r)=>a+Number(r.sample_containers||0),0);
      const sampledContainers=sampledCtnSaved>0?sampledCtnSaved:(weightsArr||[]).length>0?(weightsArr||[]).length:Number(packs.count||0)||0;

      const pickHdr=pickHdrRes?.data||null;
      const receivedQtyRep=Number(selectedPick?.total_qty||pickHdr?.total_qty||0);

      const fromLoc=resolveFromLocation(selectedPick,dash,s);
      const toLoc=resolveToLocation(dash,s);

      const lossQty=Number((dash?.loss_qty??s.loss_qty)||0);
      const lossReason=(dash?.loss_reason??s.loss_reason)||"—";
      const consumed=totalNet>0?totalNet:sampledMass;
      const computedRealloc=Math.max(0,+(receivedQtyRep-consumed-lossQty).toFixed(3));
      const qtyToReallocShown=Number.isFinite(Number(dash?.qty_to_reallocate))?+Number(dash.qty_to_reallocate).toFixed(3):computedRealloc;

      const reqQty=Number(s.required_qty||0);
      const remainingReqSigned=+(reqQty-selectedMassBasis).toFixed(3);

      const logoData=await toDataURL(logo).catch(()=>null);
      const doc=new jsPDF("p","mm","a4");
      const pageW=doc.internal.pageSize.getWidth();
      const margin=10;
      let y=margin;

      if(logoData)doc.addImage(logoData,"PNG",margin,y,16,16);
      doc.setFont("helvetica","bold").setFontSize(18);
      doc.text("Sampling Report",pageW/2,y+8,{align:"center"});
      y+=24;

      const col1X=margin;
      const col1V=margin+48;
      const col2X=margin+105;
      const col2V=margin+153;
      const lineH=6;

      const kv=(k,v,xk,xv,yRow)=>{
        if(!k)return 0;
        doc.setFont("helvetica","bold").setFontSize(10);
        doc.text(sstr(`${k}:`),xk,yRow);
        doc.setFont("helvetica","normal").setFontSize(10);
        const text=doc.splitTextToSize(sstr(v)||"—",Math.max(30,(xk===col1X?col2X:pageW-margin)-xv-2));
        doc.text(text,xv,yRow);
        return Array.isArray(text)?text.length:1;
      };

      const row2=(k1,v1,k2,v2)=>{
        const rows1=kv(k1,v1,col1X,col1V,y);
        const rows2=kv(k2,v2,col2X,col2V,y);
        y+=Math.max(rows1,rows2,1)*lineH;
      };

      row2("Session",s.serial_code||s.sampling_uid,"Status",s.status);
      row2(
        "Start Time / By",`${s.created_at?new Date(s.created_at).toLocaleString():"—"} / ${s.created_by??"—"}`,
        "End Time / By",`${s.completed_at?new Date(s.completed_at).toLocaleString():"—"} / ${s.completed_by??"—"}`
      );
      row2("Material",s.material_code,"Batch",s.item_batch_no);
      row2("From Location",fromLoc,"To Location",toLoc);

      row2("Required Qty (kg)",fmt3(reqQty),"Selected Qty",sampledVol>0?`${fmt3(sampledMass)} kg (${fmt3(sampledVol)} L)`:`${fmt3(sampledMass)} kg`);
      row2("Remaining Qty (± kg)",fmt3Signed(remainingReqSigned),"Total Net Weighed (kg)",fmt3(totalNet));
      row2("Material Received Qty (kg)",fmt3(receivedQtyRep),"Material Remaining Qty (kg)",fmt3(Math.max(0,+(receivedQtyRep-consumed-lossQty).toFixed(3))));
      row2("Sampled Containers",sampledContainers,"Loss / Rejected (kg)",fmt3(lossQty));
      row2("Loss / Rejected Reason",lossReason,"Weighing Balance",await fetchBalanceText(supabase,s,selectedBalance));
      row2("Qty to Reallocate (kg)",fmt3(qtyToReallocShown),"","");

      y+=4;
      doc.setFont("helvetica","bold").setFontSize(12);
      doc.text("Weights",margin,y);
      y+=6;

      const colX=[margin,margin+60,margin+90,margin+120,margin+150];
      const headY=y;
      doc.setFont("helvetica","bold").setFontSize(10);
      doc.rect(margin,headY,pageW-margin*2,8);
      doc.text("Time",colX[0]+2,headY+5);
      doc.text("Gross",colX[1]+2,headY+5);
      doc.text("Tare",colX[2]+2,headY+5);
      doc.text("Net",colX[3]+2,headY+5);
      doc.text("Remarks",colX[4]+2,headY+5);
      y=headY+8;

      doc.setFont("helvetica","normal").setFontSize(10);
      (w||[]).forEach((rw)=>{
        const h=7;
        doc.rect(margin,y,pageW-margin*2,h);
        doc.text(new Date(rw.weighing_time).toLocaleString(),colX[0]+2,y+5);
        doc.text(fmt3(rw.gross),colX[1]+2,y+5);
        doc.text(fmt3(rw.tare),colX[2]+2,y+5);
        doc.text(fmt3(rw.net),colX[3]+2,y+5);
        const rem=doc.splitTextToSize(sstr(rw.remarks??""),45);
        doc.text(rem,colX[4]+2,y+5);
        y+=h;
      });

      const humanSession=s.serial_code||s.sampling_uid;
      doc.save(`Sampling-Report-${sstr(humanSession)}.pdf`);
    }finally{
      setLoading(false);
    }
  };

  /* ---------- editing handlers (labels & weights) ---------- */

  const labelMetaByUid=(uid)=>(pickLabels||[]).find((x)=>x.label_uid===uid)||null;

  const beginEditLabel=(r)=>{
    setEditingLabel(r.label_uid);
    setEditingLabelDraft({
      sample_qty_mass_kg:r.sample_qty_mass_kg??r.sample_qty??"",
      sample_qty_vol_l:r.sample_qty_vol_l??"",
      density_kg_per_l:r.density_kg_per_l??"",
      sample_method:r.sample_method??"TRANSFER_PUMP",
      device_id:r.device_id??"",
      sample_containers:r.sample_containers??"",
      container_nos:(r.container_nos||[]).join(","),
    });
  };

  const saveEditLabel=async(r)=>{
    if(!session)return;
    const draft=editingLabelDraft;

    const parsed={
      sample_qty_mass_kg:draft.sample_qty_mass_kg===""?null:+Number(draft.sample_qty_mass_kg).toFixed(3),
      sample_qty_vol_l:draft.sample_qty_vol_l===""?null:+Number(draft.sample_qty_vol_l).toFixed(3),
      density_kg_per_l:draft.density_kg_per_l===""?null:+Number(draft.density_kg_per_l).toFixed(3),
      sample_method:draft.sample_method||null,
      device_id:(draft.device_id||"").trim()||null,
      sample_containers:draft.sample_containers===""?null:parseInt(draft.sample_containers,10),
      container_nos:normalizeContainerNos(draft.container_nos)
        .map((x)=>Number(x))
        .filter((n)=>Number.isFinite(n)&&n>0),
    };

    const lbl=labelMetaByUid(r.label_uid);
    if(lbl){
      const payload={
        sampling_uid:session.sampling_uid,
        labelRow:lbl,
        sample_qty:parsed.sample_qty_mass_kg??0,
        sample_containers:parsed.sample_containers||0,
        container_nos:parsed.container_nos,
        sample_qty_mass_kg:parsed.sample_qty_mass_kg,
        sample_qty_vol_l:parsed.sample_qty_vol_l,
        density_kg_per_l:parsed.density_kg_per_l,
        sample_basis:parsed.sample_qty_vol_l&&parsed.sample_qty_vol_l>0?"VOLUME":"MASS",
        sample_method:parsed.sample_method,
        device_id:parsed.device_id,
      };
      const {error}=await updateSessionLabel(payload);
      if(error){
        alert(error.message);
        return;
      }
    }else{
      const {error}=await supabase
        .from("qc_sampling_session_labels")
        .update({
          sample_qty:parsed.sample_qty_mass_kg??r.sample_qty??null,
          sample_qty_mass_kg:parsed.sample_qty_mass_kg,
          sample_qty_vol_l:parsed.sample_qty_vol_l,
          density_kg_per_l:parsed.density_kg_per_l,
          sample_method:parsed.sample_method,
          device_id:parsed.device_id,
          sample_containers:parsed.sample_containers,
          container_nos:parsed.container_nos,
        })
        .eq("sampling_uid",session.sampling_uid)
        .eq("label_uid",r.label_uid);
      if(error){
        alert(error.message);
        return;
      }
    }

    await refreshSessionAndDash(session.sampling_uid);
    setEditingLabel(null);
    setEditingLabelDraft({});
  };

  const destroyLabel=async(label_uid)=>{
    if(!session)return;
    if(!confirm("Remove this sampled label entry?"))return;
    const {error}=await deleteSessionLabel(session.sampling_uid,label_uid);
    if(error)return alert(error.message);
    await refreshSessionAndDash(session.sampling_uid);
  };

  const beginEditWeight=(w)=>{
    setEditingWeightId(w.id);
    setEditingWeightDraft({gross:w.gross,tare:w.tare,remarks:w.remarks||""});
  };

  const saveEditWeight=async(id)=>{
    const patch={id,gross:editingWeightDraft.gross,tare:editingWeightDraft.tare,remarks:editingWeightDraft.remarks};
    const {error}=await updateWeightLine(patch);
    if(error)return alert(error.message);
    await refreshSessionAndDash(session.sampling_uid);
    setEditingWeightId(null);
    setEditingWeightDraft({});
  };

  const destroyWeight=async(id)=>{
    if(!confirm("Delete this weight line?"))return;
    const {error}=await deleteWeightLine(id);
    if(error)return alert(error.message);
    await refreshSessionAndDash(session.sampling_uid);
  };

  /* ---------- UI ---------- */
  return (
    <div className="p-4 space-y-6">
      {/* toast (visible popup) */}
      {toast&&(
        <div className={`fixed top-4 right-4 z-50 rounded-xl shadow-lg px-4 py-3 border
          ${toast.kind==="success"?"bg-emerald-50 border-emerald-200 text-emerald-800":"bg-amber-50 border-amber-200 text-amber-800"}`}>
          <div className="font-medium">{toast.msg}</div>
        </div>
      )}

      <Header onRefresh={hardRefresh} activeTab={activeTab} setActiveTab={setActiveTab} onOpenHelp={()=>setHelpOpen(true)}/>

      <InstructionModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>

      {activeTab==="manage"&&(
        <>
          {/* AEC Serial picker */}
          <section className="space-y-1">
            <div className="font-medium">Select AEC Serial No.</div>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                className="border rounded p-2 min-w-[320px]"
                value={selectedPick?.pick_uid||""}
                onChange={(e)=>{
                  const pk=pickings.find((p)=>p.pick_uid===e.target.value);
                  setSelectedPick(pk||null);
                  setSession(null);
                  setDashboard(null);
                  setSelectedBalance(null);
                  setBalances([]);
                  setWeights([]);
                  setSessionLabels([]);
                  setEditingLabel(null);
                  setEditingWeightId(null);
                  setWorklistRow(null);
                }}
              >
                <option value="">-- choose --</option>
                {pickings.map((p)=>(
                  <option key={p.pick_uid} value={p.pick_uid}>
                    {p.serial_code} · {p.material_code}{materialsMap[p.material_code]?` (${materialsMap[p.material_code]})`:""} · {p.item_batch_no}
                  </option>
                ))}
              </select>
              <button
                className="px-3 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
                onClick={handleStartSession}
                disabled={!selectedPick}
              >
                Start
              </button>
              {hiddenCompletedCount>0&&(
                <span className="text-sm text-slate-500">
                  {hiddenCompletedCount} completed AEC{hiddenCompletedCount>1?"s":""} hidden — use <b>Preview All</b> for further actions.
                </span>
              )}
            </div>
          </section>

          {/* Session summary */}
          {session&&(
            <section className="p-3 border rounded">
              <div className="flex flex-wrap gap-6">
                <Info label="Session" value={session.serial_code||session.sampling_uid} mono/>
                <div>
                  <div className="text-xs text-gray-500">Status</div>
                  <SessionStatusChip status={session.status}/>
                </div>
                <Info label="Required Qty (kg)" value={fmt3(session.required_qty)}/>
                <Info
                  label="Selected Qty"
                  value={computedSelectedVolL>0?`${fmt3(selectedMassBasis)} kg (${fmt3(computedSelectedVolL)} L)`:`${fmt3(selectedMassBasis)} kg`}
                />
                <Info label="Remaining Qty (± kg)" value={fmt3Signed(remainingQtySigned)}/>
                <Info label="Selected Ctn" value={computedSelectedCtn}/>
                <Info label="Total Net Weighed (kg)" value={fmt3(totalNetWeighed)}/>
                <Info label="Material Remaining (kg)" value={fmt3(materialRemaining)}/>
                <Info label="Qty to Reallocate (kg)" value={fmt3(worklistRow?.remaining_to_relocate_kg??qtyToReallocate)}/>
                <Info label="From Location" value={resolveFromLocation(selectedPick,dashboard,session)}/>
                <Info label="Report To Location" value={resolveToLocation(dashboard,session)}/>
                {dashboard&&<Info label="Labels added" value={(sessionLabels??[]).length}/>}
              </div>

              {Number(session.required_qty||0)===0&&(
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 text-sm">
                  Required sampling quantity is <b>0.000</b>. If this looks incorrect, ensure the area assignment is created for this AMA + Area + Material,
                  then press <b>Refresh</b> and <b>Start</b> again (or reopen the session).
                </div>
              )}
            </section>
          )}

          {/* Session summary table (editable/deletable) */}
          {session&&sessionLabels.length>0&&(
            <section className="space-y-2">
              <div className="font-medium">Session Summary</div>
              <div className="overflow-auto">
                <table className="min-w-[980px] border">
                  <thead>
                    <tr className="bg-gray-50">
                      <Th>Label UID</Th>
                      <Th>Mass (kg)</Th>
                      <Th>Volume (L)</Th>
                      <Th>Density (kg/L)</Th>
                      <Th>Method</Th>
                      <Th>Device</Th>
                      <Th>Sample Ctn</Th>
                      <Th>Container Nos</Th>
                      <Th>Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionLabels.map((r)=>{
                      const isEd=editingLabel===r.label_uid;
                      return (
                        <tr key={r.label_uid} className="border-t">
                          <Td>{r.label_uid}</Td>

                          <Td>
                            {isEd?(
                              <input
                                className="border rounded p-1 w-28"
                                value={editingLabelDraft.sample_qty_mass_kg??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,sample_qty_mass_kg:e.target.value}))}
                              />
                            ):(
                              fmt3(r.sample_qty_mass_kg??r.sample_qty)
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <input
                                className="border rounded p-1 w-28"
                                value={editingLabelDraft.sample_qty_vol_l??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,sample_qty_vol_l:e.target.value}))}
                              />
                            ):(
                              fmt3(r.sample_qty_vol_l)
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <input
                                className="border rounded p-1 w-24"
                                value={editingLabelDraft.density_kg_per_l??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,density_kg_per_l:e.target.value}))}
                              />
                            ):(
                              fmt3(r.density_kg_per_l)
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <select
                                className="border rounded p-1"
                                value={editingLabelDraft.sample_method||"TRANSFER_PUMP"}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,sample_method:e.target.value}))}
                              >
                                {METHODS.map((m)=>(<option key={m.value} value={m.value}>{m.label}</option>))}
                              </select>
                            ):(
                              r.sample_method||"—"
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <input
                                className="border rounded p-1 w-36"
                                value={editingLabelDraft.device_id??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,device_id:e.target.value}))}
                              />
                            ):(
                              r.device_id||"—"
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <input
                                className="border rounded p-1 w-20"
                                value={editingLabelDraft.sample_containers??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,sample_containers:e.target.value}))}
                              />
                            ):(
                              r.sample_containers
                            )}
                          </Td>

                          <Td className="min-w-[220px]">
                            {isEd?(
                              <input
                                className="border rounded p-1 w-52"
                                value={editingLabelDraft.container_nos??""}
                                onChange={(e)=>setEditingLabelDraft((s)=>({...s,container_nos:e.target.value}))}
                                placeholder="1,2,3"
                              />
                            ):(
                              (r.container_nos||[]).join(", ")||"-"
                            )}
                          </Td>

                          <Td>
                            {!isEd?(
                              <div className="flex items-center gap-2">
                                <button className="px-2 py-1 border rounded inline-flex items-center" onClick={()=>beginEditLabel(r)} title="Edit">
                                  <Pencil className="w-4 h-4 mr-1"/>Edit
                                </button>
                                <button className="px-2 py-1 border rounded text-rose-700 inline-flex items-center" onClick={()=>destroyLabel(r.label_uid)} title="Delete">
                                  <Trash2 className="w-4 h-4 mr-1"/>Delete
                                </button>
                              </div>
                            ):(
                              <div className="flex items-center gap-2">
                                <button className="px-2 py-1 border rounded bg-emerald-600 text-white inline-flex items-center" onClick={()=>saveEditLabel(r)} title="Save">
                                  <Save className="w-4 h-4 mr-1"/>Save
                                </button>
                                <button className="px-2 py-1 border rounded inline-flex items-center" onClick={()=>{
                                  setEditingLabel(null);
                                  setEditingLabelDraft({});
                                }} title="Cancel">
                                  <X className="w-4 h-4 mr-1"/>Cancel
                                </button>
                              </div>
                            )}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="text-xs text-slate-500">You can edit or delete sampled rows here <b>before</b> completing the session.</div>
            </section>
          )}

          {/* Label selection (Mass ⇄ Volume) */}
          {session&&pickLabels.length>0&&(
            <section className="space-y-3">
              <div className="font-medium flex items-center gap-2">
                <FlaskConical className="w-4 h-4"/>
                Select Labels / Containers to Sample (Mass ⇄ Volume)
              </div>
              <div className="overflow-auto">
                <table className="min-w-full border">
                  <thead>
                    <tr className="bg-gray-50">
                      <Th>Label UID</Th>
                      <Th>Loc</Th>
                      <Th>Qty (kg)</Th>
                      <Th>Ctn</Th>
                      <Th>Exp</Th>
                      <Th>Retest</Th>
                      <Th>Basis</Th>
                      <Th>Mass (kg)</Th>
                      <Th>Volume (L)</Th>
                      <Th>Density (kg/L)</Th>
                      <Th>Method</Th>
                      <Th>Device ID</Th>
                      <Th>Sample Ctn</Th>
                      <Th>Container Nos (comma)</Th>
                      <Th></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {pickLabels.map((r)=>{
                      const e=labelEdits[r.label_uid]||{};
                      const set=(patch)=>setLabelEdits((s)=>({...s,[r.label_uid]:{...(s[r.label_uid]||{}),...patch}}));

                      const computeMassFromVolLocal=(volStr)=>{
                        const v=Number(volStr||0);
                        const d=Number(e.density_kg_per_l||0);
                        return v>0&&d>0?+(v*d).toFixed(3):"";
                      };
                      const computeVolFromMassLocal=(massStr)=>{
                        const m=Number(massStr||0);
                        const d=Number(e.density_kg_per_l||0);
                        return m>0&&d>0?+(m/d).toFixed(3):"";
                      };

                      const recalcFromMass=(massStr)=>{
                        set({sample_qty_mass_kg:massStr,sample_qty_vol_l:computeVolFromMassLocal(massStr)});
                      };
                      const recalcFromVol=(volStr)=>{
                        set({sample_qty_vol_l:volStr,sample_qty_mass_kg:computeMassFromVolLocal(volStr)});
                      };
                      const recalcFromDensity=(densStr)=>{
                        if(e.basis==="MASS")recalcFromMass(e.sample_qty_mass_kg);
                        else recalcFromVol(e.sample_qty_vol_l);
                        set({density_kg_per_l:densStr});
                      };

                      return (
                        <tr key={r.id} className="border-t">
                          <Td>{r.label_uid}</Td>
                          <Td>{r.location_code}</Td>
                          <Td>{fmt3(r.qty)}</Td>
                          <Td>{r.containers}</Td>
                          <Td>{r.exp_date||"-"}</Td>
                          <Td>{r.next_inspection_date||"-"}</Td>

                          <Td>
                            <select className="border rounded p-1" value={e.basis||"MASS"} onChange={(ev)=>set({basis:ev.target.value})}>
                              <option value="MASS">MASS</option>
                              <option value="VOLUME">VOLUME</option>
                            </select>
                          </Td>

                          <Td>
                            <input className="border rounded p-1 w-28" value={e.sample_qty_mass_kg??""} onChange={(ev)=>recalcFromMass(ev.target.value)} placeholder="kg"/>
                          </Td>
                          <Td>
                            <input className="border rounded p-1 w-28" value={e.sample_qty_vol_l??""} onChange={(ev)=>recalcFromVol(ev.target.value)} placeholder="L"/>
                          </Td>
                          <Td>
                            <input className="border rounded p-1 w-24" value={e.density_kg_per_l??""} onChange={(ev)=>recalcFromDensity(ev.target.value)} placeholder="kg/L"/>
                            {densities[selectedPick?.material_code]&&!e.density_kg_per_l&&(
                              <div className="text-xs text-slate-500">Suggested: {fmt3(densities[selectedPick.material_code])}</div>
                            )}
                          </Td>

                          <Td>
                            <select className="border rounded p-1" value={e.sample_method||"TRANSFER_PUMP"} onChange={(ev)=>set({sample_method:ev.target.value})}>
                              {METHODS.map((m)=>(<option key={m.value} value={m.value}>{m.label}</option>))}
                            </select>
                          </Td>

                          <Td>
                            <input className="border rounded p-1 w-36" value={e.device_id??""} onChange={(ev)=>set({device_id:ev.target.value})} placeholder="Device/ID (optional)"/>
                          </Td>

                          <Td>
                            <div className="flex gap-2 items-center">
                              <input className="border rounded p-1 w-20" value={e.sample_containers??""} onChange={(ev)=>set({sample_containers:ev.target.value})} placeholder="e.g. 1"/>
                              <button type="button" className="px-2 py-1 border rounded" onClick={()=>{
                                const cnt=parseInt(e.sample_containers||0,10);
                                const auto=autoContainerNos(clamp(cnt,0,Number(r.containers||0)));
                                set({container_nos:auto});
                              }} title="Auto-fill container numbers 1..N">Auto</button>
                            </div>
                          </Td>
                          <Td>
                            <input
                              className="border rounded p-1 w-48"
                              value={(e.container_nos??[]).join(",")}
                              onChange={(ev)=>{
                                const arr=ev.target.value.split(",").map((x)=>x.trim()).filter(Boolean).map(Number);
                                set({container_nos:arr});
                              }}
                              placeholder={r.container_nos?.length?r.container_nos.join(","):"optional"}
                            />
                          </Td>
                          <Td>
                            <button className="px-2 py-1 rounded bg-emerald-600 text-white" onClick={()=>addLabelToSession(r)} title="Add to sampling session">Add</button>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <Scale className="w-3 h-3"/>
                Tip: Enter either kg or L (and density). The other value converts automatically. You can print labels without pressing “Add”.
              </div>
            </section>
          )}

          {/* Balance */}
          {session&&(
            <section className="space-y-2">
              <div className="font-medium">Select Weighing Balance</div>
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  className="border rounded p-2 min-w-[380px]"
                  value={selectedBalance?String(selectedBalance._uid??selectedBalance.id??selectedBalance._code??selectedBalance.balance_id??""):""}
                  onChange={(e)=>{
                    const id=e.target.value;
                    const b=balances.find((x)=>String(x._uid??x.id??x._code??x.balance_id??"")===id);
                    setSelectedBalance(b||null);
                    setBalanceStatus(null);
                  }}
                >
                  <option value="">-- choose (filtered by area) --</option>
                  {balances.map((b)=>(
                    <option key={String(b._uid??b.id??b._code??b.balance_id)} value={String(b._uid??b.id??b._code??b.balance_id)}>
                      {b.balance_id||b._code||"(no code)"} · {b.description} · {b.model} · cap {fmt3(b.capacity)} {b.uom}
                    </option>
                  ))}
                </select>
                {balances.length===0&&(<span className="text-sm text-slate-500 ml-2">No balances found for this area.</span>)}
                <button className="px-3 py-2 rounded bg-indigo-600 text-white disabled:opacity-50" disabled={!selectedBalance} onClick={validateAndSaveBalance}>
                  Validate &amp; Save
                </button>
                {balanceStatus&&<span>{balanceStatus}</span>}
              </div>
            </section>
          )}

          {/* Weighing */}
          {session&&(
            <section className="space-y-3">
              <div className="font-medium">Weighing Process</div>
              <div className="flex gap-6 items-center">
                <label className="flex items-center gap-2">
                  <input type="radio" name="weighMode" checked={weighMode==="standard"} onChange={()=>setWeighMode("standard")}/>
                  <span>Standard Weighing</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="weighMode" checked={weighMode==="gross"} onChange={()=>setWeighMode("gross")}/>
                  <span>Gross Weighing</span>
                </label>
                <span className="text-sm text-slate-500">(If you’re sampling packs/each and don’t need the balance, skip this; labels & report will still work.)</span>
              </div>

              <div className="flex flex-wrap gap-2 items-end">
                <input className="border rounded p-2 w-32" placeholder="Gross" value={weightInput.gross} onChange={(e)=>setWeightInput((s)=>({...s,gross:e.target.value}))}/>
                <input className="border rounded p-2 w-32" placeholder={weighMode==="gross"?"Tare (or Net)":"Tare"} value={weightInput.tare} onChange={(e)=>setWeightInput((s)=>({...s,tare:e.target.value}))}/>
                {weighMode==="gross"&&(
                  <input className="border rounded p-2 w-32" placeholder="Net (or Tare)" value={weightInput.net} onChange={(e)=>setWeightInput((s)=>({...s,net:e.target.value}))}/>
                )}
                <input className="border rounded p-2 w-64" placeholder="Remarks" value={weightInput.remarks} onChange={(e)=>setWeightInput((s)=>({...s,remarks:e.target.value}))}/>
                <button className="px-3 py-2 rounded bg-emerald-700 text-white" onClick={addWeight}>Add Weight</button>
              </div>

              <div className="overflow-auto">
                <table className="min-w-[720px] border">
                  <thead>
                    <tr className="bg-gray-50">
                      <Th>Time</Th>
                      <Th>Gross</Th>
                      <Th>Tare</Th>
                      <Th>Net</Th>
                      <Th>Remarks</Th>
                      <Th>Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {weights.map((w)=>{
                      const isEd=editingWeightId===w.id;
                      return (
                        <tr key={w.id} className="border-t">
                          <Td>{new Date(w.weighing_time).toLocaleString()}</Td>

                          <Td>
                            {isEd?(
                              <input className="border rounded p-1 w-24" value={editingWeightDraft.gross??""} onChange={(e)=>setEditingWeightDraft((s)=>({...s,gross:e.target.value}))}/>
                            ):(
                              fmt3(w.gross)
                            )}
                          </Td>

                          <Td>
                            {isEd?(
                              <input className="border rounded p-1 w-24" value={editingWeightDraft.tare??""} onChange={(e)=>setEditingWeightDraft((s)=>({...s,tare:e.target.value}))}/>
                            ):(
                              fmt3(w.tare)
                            )}
                          </Td>

                          <Td>{fmt3(w.net)}</Td>

                          <Td>
                            {isEd?(
                              <input className="border rounded p-1 w-40" value={editingWeightDraft.remarks??""} onChange={(e)=>setEditingWeightDraft((s)=>({...s,remarks:e.target.value}))}/>
                            ):(
                              w.remarks||"-"
                            )}
                          </Td>

                          <Td>
                            {!isEd?(
                              <div className="flex items-center gap-2">
                                <button className="px-2 py-1 border rounded inline-flex items-center" onClick={()=>beginEditWeight(w)} title="Edit">
                                  <Pencil className="w-4 h-4 mr-1"/>Edit
                                </button>
                                <button className="px-2 py-1 border rounded text-rose-700 inline-flex items-center" onClick={()=>destroyWeight(w.id)} title="Delete">
                                  <Trash2 className="w-4 h-4 mr-1"/>Delete
                                </button>
                              </div>
                            ):(
                              <div className="flex items-center gap-2">
                                <button className="px-2 py-1 border rounded bg-emerald-600 text-white inline-flex items-center" onClick={()=>saveEditWeight(w.id)} title="Save">
                                  <Save className="w-4 h-4 mr-1"/>Save
                                </button>
                                <button className="px-2 py-1 border rounded inline-flex items-center" onClick={()=>{
                                  setEditingWeightId(null);
                                  setEditingWeightDraft({});
                                }} title="Cancel">
                                  <X className="w-4 h-4 mr-1"/>Cancel
                                </button>
                              </div>
                            )}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Packs / Label printing */}
          {session&&(
            <section className="space-y-3">
              <div className="font-medium">Packing Material Sampling / No. of Packs Label</div>

              <div className="flex flex-wrap gap-3 items-end">
                <select className="border rounded p-2" value={packs.labelType} onChange={(e)=>setPacks((s)=>({...s,labelType:e.target.value}))}>
                  <option value="CHEM">Sampled for Chemical Analysis</option>
                  <option value="PKG">Packaging Material Sampled for Analysis</option>
                </select>

                <input className="border rounded p-2 w-40" placeholder="No. of Packs (each)" value={packs.count} onChange={(e)=>setPacks((s)=>({...s,count:e.target.value}))}/>
                <input className="border rounded p-2 w-56" placeholder="Mfg. Name" value={labelExtra.mfgName} onChange={(e)=>setLabelExtra((s)=>({...s,mfgName:e.target.value}))}/>
                <input className="border rounded p-2 w-40" placeholder="GRN No." value={labelExtra.grnNo} onChange={(e)=>setLabelExtra((s)=>({...s,grnNo:e.target.value}))}/>
                <input className="border rounded p-2 w-40" placeholder="A.R. No." value={labelExtra.arNo} onChange={(e)=>setLabelExtra((s)=>({...s,arNo:e.target.value}))}/>
                <input className="border rounded p-2 w-40" type="date" placeholder="Mfg Date" value={labelExtra.mfgDate} onChange={(e)=>setLabelExtra((s)=>({...s,mfgDate:e.target.value}))}/>
                <input className="border rounded p-2 w-40" type="date" placeholder="Exp Date" value={labelExtra.expDate} onChange={(e)=>setLabelExtra((s)=>({...s,expDate:e.target.value}))}/>
                <input className="border rounded p-2 w-56" placeholder="Sampled By" value={labelExtra.sampledBy} onChange={(e)=>setLabelExtra((s)=>({...s,sampledBy:e.target.value}))}/>
                <input className="border rounded p-2 w-40" type="date" value={labelExtra.date} onChange={(e)=>setLabelExtra((s)=>({...s,date:e.target.value}))}/>

                <button type="button" className="px-3 py-2 rounded bg-indigo-700 text-white inline-flex items-center" onClick={()=>printLabelPDF()} title="Print 100×90 Label (PDF)">
                  <Printer className="w-4 h-4 mr-1"/>Print 100×90 Label (PDF)
                </button>

                <button type="button" className="px-3 py-2 rounded bg-blue-700 text-white inline-flex items-center" onClick={()=>printLabelsHTML()} title="Print 100×90 Label (HTML)">
                  <Printer className="w-4 h-4 mr-1"/>Print Labels (HTML)
                </button>
              </div>

              <LabelCardPreview
                logo={logo}
                packs={packs}
                labelExtra={labelExtra}
                selectedPick={selectedPick}
                userEmail={userEmail}
                sampledMassKg={selectedMassBasis}
                sampledVolL={computedSelectedVolL}
              />
            </section>
          )}

          {/* Loss */}
          {session&&(
            <section className="space-y-2">
              <div className="font-medium">Rejected / Loss during Sampling</div>
              <div className="flex flex-wrap items-end gap-2">
                <input className="border rounded p-2 w-40" placeholder="Rejected / Loss Qty (kg)" value={loss.qty} onChange={(e)=>setLoss((s)=>({...s,qty:e.target.value}))}/>
                <input className="border rounded p-2 w-96" placeholder="Reason" value={loss.reason} onChange={(e)=>setLoss((s)=>({...s,reason:e.target.value}))}/>
                <button className="px-3 py-2 rounded bg-amber-700 text-white" onClick={submitLoss}>Apply Loss</button>
                {applyMsg&&<span className="text-sm">{applyMsg}</span>}
              </div>
              <div className="text-xs text-slate-500">Applied loss is deducted from Material Received Quantity (kg).</div>
            </section>
          )}

          {/* Complete / Reallocate / Report */}
          {session&&(
            <section className="flex flex-wrap gap-2 items-center">
              <button className="px-4 py-2 rounded bg-green-700 text-white inline-flex items-center" onClick={completeSession} title="Mark this sampling session COMPLETED" disabled={!session}>
                <CheckCircle2 className="w-4 h-4 mr-1"/>Complete Sampling
              </button>

              <button className="px-4 py-2 rounded bg-sky-700 text-white inline-flex items-center" onClick={()=>reallocEvenIfInProgress(session.sampling_uid,session.status)} title="Reallocate remaining material back to source locations" disabled={!session}>
                <PackageOpen className="w-4 h-4 mr-1"/>Reallocate to Source Locations
              </button>

              <button type="button" className="px-4 py-2 rounded bg-indigo-700 text-white inline-flex items-center" onClick={()=>printReportPDF()} title="Export A4 Report">
                <FileDown className="w-4 h-4 mr-1"/>Export A4 Report
              </button>

              <button type="button" className="px-4 py-2 rounded bg-indigo-600 text-white inline-flex items-center" onClick={()=>printLabelPDF()} title="Print 100×90 Label">
                <Printer className="w-4 h-4 mr-1"/>Label
              </button>

              <button type="button" className="px-4 py-2 rounded bg-blue-700 text-white inline-flex items-center" onClick={()=>printLabelsHTML()} title="Print 100×90 Label (HTML)">
                <Printer className="w-4 h-4 mr-1"/>Label (HTML)
              </button>

              <StatusChip
                phase={reallocState.phase}
                left={worklistRow?.remaining_to_relocate_kg??reallocState.leftQty}
                move={dashboard?.last_move_qty}
                fromLoc={dashboard?.from_location}
                toLoc={dashboard?.to_location}
                when={dashboard?.last_move_at}
              />
              {reallocMsg&&<span className="text-sm">{reallocMsg}</span>}

              {loading&&(
                <div className="mt-2 flex items-center gap-2 text-blue-600">
                  <Loader2 className="animate-spin h-6 w-6"/>
                  Generating…
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* PREVIEW ALL — per-row horizontal scroll (no need to reach bottom scrollbar) */}
      {activeTab==="preview"&&(
        <section className="space-y-3">
          <div className="font-medium flex items-center gap-2">
            <FileText className="w-4 h-4"/>Recent Sampling Sessions
          </div>

          <div className="max-h-[70vh] overflow-auto space-y-3">
            {(allSessions||[]).map((r)=>{
              const relocated=computeRelocatedKg(r,pickQtyByUid);
              const relocId=r.relocation_job_id||r.realloc_job_id||r.relocation_id||r.reloc_id||"—";
              const left=fmt3(r.qty_to_reallocate??0);
              return (
                <div key={r.sampling_uid} className="border rounded-xl bg-white overflow-hidden shadow-sm">
                  <div className="px-4 py-2 bg-slate-50 border-b flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm">{r.serial_code||"—"}</span>
                      <SessionStatusChip status={r.status}/>
                      <RelocStatusChip row={r}/>
                    </div>
                    <div className="flex items-center gap-2">
                      <button className="px-2 py-1 border rounded" onClick={async()=>{
                        setSession(r);
                        await refreshSessionAndDash(r.sampling_uid);
                        setActiveTab("manage");
                      }}>Open</button>

                      <button className="px-2 py-1 border rounded" onClick={async()=>{
                        try{
                          const {error}=await rpcComplete(r.sampling_uid);
                          if(error)throw error;
                        }catch(e){
                          const msg=String(e?.message||"");
                          if(msg.includes("Could not find the function")||msg.includes("function")||msg.includes("rpc")){
                            const {error:uerr}=await supabase
                              .from("qc_sampling_session")
                              .update({status:"COMPLETED",completed_at:new Date().toISOString(),completed_by:userEmail??null})
                              .eq("sampling_uid",r.sampling_uid);
                            if(uerr){
                              alert(`Complete failed: ${uerr.message}`);
                              return;
                            }
                          }else{
                            alert(msg||"Complete failed");
                            return;
                          }
                        }
                        await hardRefresh();
                        showToast("success","Sampling session completed.");
                      }}>Complete</button>

                      <button className="px-2 py-1 border rounded" onClick={async()=>{
                        if(r.status!=="COMPLETED"){
                          const ok=confirm("This session is still IN_PROGRESS. Continue to reallocate anyway?");
                          if(!ok)return;
                        }
                        await apiReallocateToSource(r.sampling_uid);
                        setReallocState({phase:"queued",startQty:r.qty_to_reallocate,leftQty:r.qty_to_reallocate,lastUpdated:Date.now()});
                      }}>Reallocate</button>

                      <button className="px-2 py-1 border rounded" onClick={()=>printLabelPDF(r)}>Label</button>
                      <button className="px-2 py-1 border rounded" onClick={()=>printLabelsHTML(r)}>Label (HTML)</button>
                      <button className="px-2 py-1 border rounded" onClick={()=>printReportPDF(r)}>Report</button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <div className="min-w-[1500px] px-4 py-3">
                      <div className="flex flex-nowrap gap-3">
                        <PreviewKV k="Area" v={r.area_uid||"—"}/>
                        <PreviewKV k="Material" v={r.material_code||"—"}/>
                        <PreviewKV k="Batch" v={r.item_batch_no||"—"}/>
                        <PreviewKV k="Selected Mass (kg)" v={fmt3(r.selected_mass_kg??r.selected_qty??0)}/>
                        <PreviewKV k="Selected Vol (L)" v={fmt3(r.selected_vol_l??0)}/>
                        <PreviewKV k="Relocated (kg)" v={relocated==null?"—":fmt3(relocated)}/>
                        <PreviewKV k="Realloc Left (kg)" v={left}/>
                        <PreviewKV k="Reloc ID" v={relocId} mono/>
                        <PreviewKV k="Created By" v={r.created_by||"—"}/>
                        <PreviewKV k="Created At" v={r.created_at?new Date(r.created_at).toLocaleString():"—"}/>
                        <PreviewKV k="Completed By" v={r.completed_by||r.completed_by_email||"—"}/>
                        <PreviewKV k="Completed At" v={r.completed_at?new Date(r.completed_at).toLocaleString():"—"}/>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {(allSessions||[]).length===0&&(
              <div className="text-sm text-slate-600 border rounded-xl p-4 bg-white">
                No sessions found yet.
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------- Inline Instruction Modal (GMP-friendly) ---------- */
function InstructionModal({open,onClose}){
  if(!open)return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}/>
      <div className="absolute left-1/2 top-1/2 w-[min(980px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-xl border overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5"/>
            <div>
              <div className="font-semibold">Sampling Instructions</div>
              <div className="text-white/80 text-sm">Step-by-step, GMP-style execution for public and pro users</div>
            </div>
          </div>
          <button className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center" onClick={onClose}>
            <X className="w-4 h-4 mr-1"/>Close
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-auto">
          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="font-semibold">Purpose</div>
            <div className="text-sm text-slate-700 mt-1">
              This screen guides you through controlled sampling: selecting the correct AEC, capturing sample quantity (mass/volume),
              recording containers, optionally capturing weighments, printing labels, and producing a traceable report.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 1 — Select the AEC</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Choose the correct <b>AEC Serial</b> for the assigned area.</li>
                <li>Click <b>Start</b> to open (or resume) the sampling session.</li>
                <li><b>Required Qty</b> is the quantity assigned for sampling (example: 0.500 kg) — not the full received quantity.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 2 — Verify required sampling quantity</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Confirm <b>Required Qty</b> matches the area assignment / sampling plan.</li>
                <li>If you see an unexpected value (e.g., equal to received qty), press <b>Refresh</b> and ensure the assignment is created correctly.</li>
                <li>Proceed only when the required sampling quantity looks correct.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 3 — Select label(s) and containers</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Choose <b>MASS</b> (kg) or <b>VOLUME</b> (L). If density is available, the screen converts automatically.</li>
                <li>Enter <b>Sample Ctn</b> and optionally click <b>Auto</b> to generate container numbers.</li>
                <li>Click <b>Add</b> to record each sampled label entry.</li>
              </ul>
              <div className="mt-3 text-xs text-slate-600">
                GMP note: Expired labels are blocked; retest-due labels prompt confirmation to proceed.
              </div>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 4 — Balance & weighing (if applicable)</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Select the correct balance for the area and click <b>Validate &amp; Save</b> (daily verification check).</li>
                <li>Record weighments (Gross/Tare/Net) to capture actual sample usage.</li>
                <li>Use <b>Edit</b> or <b>Delete</b> if a weight line was entered incorrectly.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 5 — Print labels</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Use <b>Print 100×90 Label</b> (PDF or HTML) to generate container-wise labels.</li>
                <li>If you recorded weights, labels can be generated per weight line as well.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 6 — Loss / rejected quantity (if any)</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Enter rejected/loss quantity and a clear reason.</li>
                <li>This is reflected in material remaining and the final report for traceability.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4 md:col-span-2">
              <div className="font-semibold">Step 7 — Complete, reallocate, and export report</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Click <b>Complete Sampling</b> to finalize the session.</li>
                <li>Click <b>Reallocate to Source Locations</b> to return remaining material back (if applicable).</li>
                <li>Export the A4 report for audit-ready documentation.</li>
              </ul>
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                Tip: In <b>Preview All</b>, each session row has its own horizontal scroll area so you can review details without scrolling to the bottom.
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button className="px-4 py-2 rounded border" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- small presentational bits ---------- */
function LabelCardPreview({logo,packs,labelExtra,selectedPick,userEmail,sampledMassKg,sampledVolL}){
  const isChem=packs.labelType==="CHEM";
  const title=isChem?"Sampled for Chemical Analysis":"Packaging Material Sampled for Analysis";
  const qtyText=sampledVolL>0?`${fmt3(sampledMassKg)} kg (${fmt3(sampledVolL)} L)`:`${fmt3(sampledMassKg)} kg`;

  return (
    <div className="border rounded p-4 max-w-3xl bg-white">
      <div className="flex items-center justify-between mb-2">
        <img src={logo} alt="Company Logo" className="h-8"/>
        <div className="font-semibold">{title}</div>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        <KV k={isChem?"Name of Raw Material":"Name of Packaging Material"} v={selectedPick?.material_code||"—"}/>
        <KV k={isChem?"Name of Mfg.":"Name of Mfgr."} v={labelExtra.mfgName||"—"}/>
        <KV k="Item Batch No." v={selectedPick?.item_batch_no||"—"}/>
        <KV k={isChem?"Quantity Received":"Qty. Received"} v={`${fmt3(selectedPick?.total_qty)} kg`}/>
        <KV k="Sampled Qty." v={qtyText}/>
        <KV k="GRN No." v={labelExtra.grnNo||"—"}/>
        <KV k="A.R. No." v={labelExtra.arNo||"—"}/>
        {isChem&&<KV k="Mfg. Date" v={labelExtra.mfgDate||"—"}/>}
        <KV k="Exp. Date" v={labelExtra.expDate||"—"}/>
        <KV k="Sampled By" v={labelExtra.sampledBy||userEmail||"—"}/>
        <KV k="Date" v={labelExtra.date||todayISO()}/>
        {!isChem&&<KV k="Sampled Boxes / Containers" v={packs.count||"—"}/>}
      </div>
    </div>
  );
}

function StatusChip({phase,left,move,fromLoc,toLoc,when}){
  const hopTxt=move||fromLoc||toLoc||when?` • last ${fmt3(move)} from ${fromLoc??"—"} → ${toLoc??"—"} @ ${when?new Date(when).toLocaleString():"—"}`:"";

  if(phase==="idle")return null;
  if(phase==="queued")return (
    <span className="inline-flex items-center gap-1 px-2 py-1 rounded border text-sky-700 border-sky-300 bg-sky-50">
      <CircleDot className="w-4 h-4 animate-pulse"/>Queued
    </span>
  );
  if(phase==="moving")return (
    <span
      className="inline-flex items-center gap-1 px-2 py-1 rounded border text-amber-700 border-amber-300 bg-amber-50"
      title={hopTxt?`Last move: ${fmt3(move)} ${fromLoc??"—"} → ${toLoc??"—"} at ${when?new Date(when).toLocaleString():"—"}`:""}
    >
      <Loader2 className="w-4 h-4 animate-spin"/>
      Moving… {typeof left==="number"?`${fmt3(left)} left`:""}
      {hopTxt}
    </span>
  );
  if(phase==="done")return (
    <span
      className="inline-flex items-center gap-1 px-2 py-1 rounded border text-emerald-700 border-emerald-300 bg-emerald-50"
      title={hopTxt?`Last move: ${fmt3(move)} ${fromLoc??"—"} → ${toLoc??"—"} at ${when?new Date(when).toLocaleString():"—"}`:""}
    >
      <Check className="w-4 h-4"/>Done{hopTxt}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 rounded border text-rose-700 border-rose-300 bg-rose-50">
      <XCircle className="w-4 h-4"/>Error
    </span>
  );
}

function Info({label,value,mono}){
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className={mono?"font-mono":""}>{value??"—"}</div>
    </div>
  );
}

function PreviewKV({k,v,mono}){
  return (
    <div className="w-[220px] flex-none pr-2 overflow-hidden">
      <div className="text-xs text-slate-500 leading-snug">{k}</div>
      <div
        className={`${mono?"font-mono":"font-medium"} text-sm leading-snug min-w-0 truncate`}
        title={sstr(v)}
      >
        {v??"—"}
      </div>
    </div>
  );
}

const Th=({children})=>(<th className="text-left text-sm font-semibold p-2 border-b">{children}</th>);
const Td=({children,className})=>(<td className={`p-2 align-top ${className||""}`}>{children}</td>);
const KV=({k,v})=>(
  <div className="flex">
    <div className="w-48 text-gray-500">{k}:</div>
    <div className="flex-1 font-medium">{v}</div>
  </div>
);