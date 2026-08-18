// src/components/submodules/dispensing/MaterialPicking.jsx
import React,{useEffect,useMemo,useRef,useState}from 'react';
import toast from 'react-hot-toast';
import {
  RefreshCw,QrCode,MapPin,Save,Search,FileText,Printer,
  ChevronsRight,ClipboardList,Boxes,Loader2,X,Info,BadgeCheck,
  CheckCircle2,UserCheck,Undo2
}from 'lucide-react';

import {supabase}from '../../../utils/supabaseClient';
import {useAuth}from '../../../contexts/AuthContext';
import CompleteLearningStepButton from '../../pro/CompleteLearningStepButton';

/* -------------------- tiny utils -------------------- */
const cls=(...a)=>a.filter(Boolean).join(' ');
const fmtDT=(v)=>{
  if(!v) return '-';
  try{
    const d=new Date(v);
    const p=(n)=>String(n).padStart(2,'0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }catch{return String(v);}
};
const fmtD=(v)=>v?String(v).substring(0,10):'-';
const qty3=(v)=>(Number.isFinite(Number(v))?Number(v).toFixed(3):'-');
const num=(v)=>Number(v||0);
const QTY_EPS=1e-6;
const isAdminLike=(role)=>
  Array.isArray(role)
    ?role.some((r)=>['Super Admin','Admin'].includes(String(r||'').trim()))
    :['Super Admin','Admin'].includes(String(role||'').trim());

/* -------------------- DB objects (v6-aligned) -------------------- */
const PICK_HDR='disp_picking';
const PICK_LINES='disp_picking_labels';
const POLICY='FEFO/FIFO';
const INV_VIEW='vw_inventory_available';
const CARDS_VIEW='vw_palletize_cards';
const RESV_TABLE='inv_reservations';

const MATERIALS_REQ_PICKED_VIEW='vw_disp_materials_req_picked_v6';
const GROUP_REQ_PICKED_VIEW='vw_disp_group_req_picked_v6';
const LABELS_PICKED_VIEW='vw_disp_labels_picked_v6';

/* ✅ New: e-sign events table + flat history view */
const PICK_EVENTS='disp_picking_events';
const PICK_HISTORY_VIEW='vw_dispensing_material_picked_history_flat';

/* -------------------- feature toggles -------------------- */
const SAVE_REPORT_SNAPSHOTS=true;
const APP_NAME='DigitizerX';

/* -------------------- generic helpers -------------------- */
const APOA_COLS=['apoa_no','apoa_code','apoa_ref','apoa','apoa_number','apoa_id','apoa_uid','apoa_name'];
const getApoaFromRow=(row)=>{ if(!row) return ''; for(const k of APOA_COLS){ const v=row[k]; if(v!=null&&String(v).trim()!=='') return String(v).trim(); } return ''; };

async function resolveFullNameByEmail(email){
  if(!email) return '';
  try{
    const {data:{user}}=await supabase.auth.getUser();
    if(!user||!user.email) return email;
    if(user.email.toLowerCase()!==email.toLowerCase()) return email;
    const m=user.user_metadata||{};
    const combined=`${m.first_name||m.given_name||''} ${m.last_name||m.family_name||''}`.trim();
    const best=m.full_name||m.name||combined;
    return best||email;
  }catch(_){
    return email;
  }
}

/* -------------------- EBR helper (via views, fallback to headers) -------------------- */
async function fetchEbrByApoaPo(apoaNo,po){
  if(!apoaNo||!po) return '';

  const {data,error}=await supabase
    .from('vw_disp_ebr_by_apoa_po')
    .select('ebr_no')
    .eq('apoa_no',apoaNo)
    .eq('po_code',po)
    .maybeSingle();

  if(!error&&data?.ebr_no) return String(data.ebr_no).trim();

  const {data:byPo,error:poErr}=await supabase
    .from('vw_disp_ebr_by_po')
    .select('ebr_no')
    .eq('po_code',po)
    .maybeSingle();

  if(!poErr&&byPo?.ebr_no) return String(byPo.ebr_no).trim();

  try{
    const {data:hdrs}=await supabase
      .from(PICK_HDR)
      .select('ebr_no')
      .eq('po_code',po);
    const v=[...new Set((hdrs||[]).map((r)=>r.ebr_no).filter(Boolean))][0];
    if(v) return String(v).trim();
  }catch{}

  return '';
}

/* -------------------- instructions modal -------------------- */
const InstructionsModal=({open,onClose,canAdmin})=>{
  if(!open) return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Dispensing Material Picking</div>
            <div className="text-sm text-white/90">FEFO/FIFO-guided picking with GMP e-sign and traceable label handling</div>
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
              This screen is used after completed Line Clearance to pick dispensing materials against the selected
              DAEC, APOA, and PO. It records picked labels, quantities, batch details, verifier identity, and GMP e-sign.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected flow</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select DAEC, APOA, and PO.</li>
                <li>Confirm or review EBR number.</li>
                <li>Select the pending material and item batch.</li>
                <li>Pick only from the suggested FEFO/FIFO location.</li>
                <li>Select label UID and the exact containers picked.</li>
                <li>Record verifier identity where applicable.</li>
                <li>Complete GMP e-sign and save the pick.</li>
                <li>Finish the PO once all materials are fully picked.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Create-focused behavior</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Standard and Pro users are guided toward creating valid pick records only.</li>
                <li>Preview and History remain available for traceability and review.</li>
                <li>The active picking session locks to the current DAEC/APOA/PO until completion.</li>
                <li>Label re-use within the same DAEC/APOA/PO is blocked.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Control expectations</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Picked quantity is stored as the full physical handled quantity.</li>
                <li>Over-picking is visible and remains traceable rather than silently trimmed.</li>
                <li>Suggested location must match the chosen pick location.</li>
                <li>Expiry and retest data are preserved into reports.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Access note</div>
              <div>
                {canAdmin
                  ?'Your role includes admin privileges. This page remains primarily create-focused, with history and preview available for review.'
                  :'Your role is operating in standard create-focused mode. Use this screen to record picks, not to manage historical corrections.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------- component -------------------- */
export default function MaterialPicking(){
  const auth=useAuth()||{};
  const {session,role}=auth;
  const email=session?.user?.email||'-';
  const canAdmin=isAdminLike(role);

  const [helpOpen,setHelpOpen]=useState(false);

  const nameCacheRef=useRef(new Map());
  const [myName,setMyName]=useState('');
  const getNameCached=async(em)=>{
    if(!em) return '';
    const key=em.toLowerCase();
    if(nameCacheRef.current.has(key)) return nameCacheRef.current.get(key);
    const n=await resolveFullNameByEmail(em);
    nameCacheRef.current.set(key,n);
    return n;
  };
  useEffect(()=>{(async()=>setMyName(await getNameCached(email)))();},[email]);

  const [tab,setTab]=useState('manage');

  /* ---------- lookups (area) ---------- */
  const [lookupRows,setLookupRows]=useState([]);
  useEffect(()=>{
    supabase.from('vw_equipment_lookup').select('area_uid,area_name').order('area_name',{ascending:true})
      .then(({data,error})=>error?toast.error(error.message):setLookupRows(data||[]));
  },[]);
  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||'-';

  /* ---------- DAEC list ---------- */
  const [aecOptions,setAecOptions]=useState([]);
  const [selectedSerial,setSelectedSerial]=useState('');
  const [selectedAreaUid,setSelectedAreaUid]=useState(null);
  useEffect(()=>{(async()=>{
    try{
      const {data,error}=await supabase
        .from('disp_line_clearance')
        .select('serial_code,area_uid,status,verified_at')
        .eq('status','COMPLETED').order('verified_at',{ascending:false}).limit(600);
      if(error) throw error;
      const {data:links}=await supabase
        .from('disp_lc_doc_link')
        .select('serial_code,ref_type,ref_no')
        .eq('ref_type','APOA')
        .in('serial_code',(data||[]).map((x)=>x.serial_code));
      const valid=new Set((links||[]).map((x)=>x.serial_code));
      setAecOptions((data||[]).filter((r)=>valid.has(r.serial_code)));
    }catch(e){
      toast.error(e.message||'Failed to load DAEC list');
      setAecOptions([]);
    }
  })();},[]);
  useEffect(()=>{
    if(!selectedSerial){setSelectedAreaUid(null);return;}
    const row=aecOptions.find((r)=>r.serial_code===selectedSerial);
    setSelectedAreaUid(row?.area_uid||null);
  },[selectedSerial,aecOptions]);

  /* ---------- APOA for the DAEC ---------- */
  const [apoaList,setApoaList]=useState([]);
  const [selectedApoa,setSelectedApoa]=useState('');
  useEffect(()=>{
    setApoaList([]);
    setSelectedApoa('');
    if(!selectedSerial) return;
    (async()=>{
      try{
        const {data:linked}=await supabase
          .from('disp_lc_doc_link')
          .select('ref_type,ref_no')
          .eq('serial_code',selectedSerial).eq('ref_type','APOA');
        let apoaSet=new Set((linked||[]).map((x)=>x.ref_no));
        if(apoaSet.size===0){
          const {data:hdrs}=await supabase.from('disp_area_po_assignment').select('*').limit(1000);
          for(const h of (hdrs||[])){
            const apoa=getApoaFromRow(h);
            if(apoa) apoaSet.add(apoa);
          }
        }
        setApoaList(Array.from(apoaSet).sort((a,b)=>String(a).localeCompare(String(b))));
      }catch(e){
        toast.error(e.message||'Failed to load APOA list');
        setApoaList([]);
      }
    })();
  },[selectedSerial]);

  /* ---------- PO selector ---------- */
  const [poOptions,setPoOptions]=useState([]);
  const [selectedPo,setSelectedPo]=useState('');
  const [completedPoKeys,setCompletedPoKeys]=useState(new Set());
  const poKey=(serial,apoa,po)=>`${serial}|${apoa}|${po}`;

  useEffect(()=>{
    setPoOptions([]);
    setSelectedPo('');
    if(!selectedApoa) return;
    (async()=>{
      const {data,error}=await supabase.rpc('fn_disp_apoa_materials',{p_apoa:selectedApoa,p_po:null});
      if(error){toast.error(error.message);return;}
      const pos=Array.from(new Set((data||[]).map((r)=>r.po_code).filter(Boolean))).sort((a,b)=>String(a).localeCompare(String(b)));
      setPoOptions(pos);
      if(pos.length===1) setSelectedPo(pos[0]);
    })();
  },[selectedApoa]);

  useEffect(()=>{
    setCompletedPoKeys(new Set());
    if(!selectedSerial||!selectedApoa) return;
    (async()=>{
      const {data,error}=await supabase
        .from('disp_picking_po_status')
        .select('serial_code,apoa_no,po_code')
        .eq('serial_code',selectedSerial)
        .eq('apoa_no',selectedApoa);
      if(error){toast.error(error.message);return;}
      setCompletedPoKeys(new Set((data||[]).map((r)=>poKey(r.serial_code,r.apoa_no,r.po_code))));
    })();
  },[selectedSerial,selectedApoa]);

  /* ---------- EBR entry (UI + prefill by PO) ---------- */
  const [ebrNo,setEbrNo]=useState('');

  useEffect(()=>{
    setEbrNo('');
    if(!selectedApoa||!selectedPo) return;
    (async()=>{
      const val=await fetchEbrByApoaPo(selectedApoa,selectedPo);
      if(val) setEbrNo(val);
    })();
  },[selectedApoa,selectedPo]);

  /* ---------- Materials (Required + Picked) ---------- */
  const [materials,setMaterials]=useState([]);
  const [selectedMaterial,setSelectedMaterial]=useState('');

  async function loadMaterialsForApoaPo(apoaNo,poCode){
    setMaterials([]);
    if(!apoaNo||!poCode) return;
    try{
      const {data:req,error:reqErr}=await supabase.rpc('fn_disp_apoa_materials',{p_apoa:apoaNo,p_po:poCode});
      if(reqErr) throw reqErr;
      const reqList=(req||[]).map((r)=>({
        material_code:r.material_code,
        material_name:r.material_name||'',
        uom:r.uom||'',
        required_qty:num(r.req_qty),
        picked_qty:0
      }));
      const {data:pickRows,error:pickErr}=await supabase
        .from(MATERIALS_REQ_PICKED_VIEW)
        .select('material_code,picked_qty')
        .eq('apoa_no',apoaNo).eq('po_code',poCode);
      if(pickErr) throw pickErr;
      const pickedMap=new Map((pickRows||[]).map((r)=>[r.material_code,num(r.picked_qty)]));
      setMaterials(reqList.map((x)=>({...x,picked_qty:pickedMap.get(x.material_code)||0}))
        .sort((a,b)=>a.material_code.localeCompare(b.material_code)));
    }catch(e){
      toast.error(e.message||'Failed to load materials');
    }
  }

  useEffect(()=>{
    setMaterials([]);
    setSelectedMaterial('');
    if(selectedApoa&&selectedPo){
      loadMaterialsForApoaPo(selectedApoa,selectedPo);
    }
  },[selectedApoa,selectedPo]);

  const selectedRow=useMemo(()=>materials.find((m)=>m.material_code===selectedMaterial)||null,[materials,selectedMaterial]);
  const uom=selectedRow?.uom||'KG';
  const remainingForMaterial=Math.max(0,num(selectedRow?.required_qty)-num(selectedRow?.picked_qty));

  /* ---------- Batches & suggested loc ---------- */
  const [batches,setBatches]=useState([]);
  const [selectedBatch,setSelectedBatch]=useState('');
  const [suggestedLoc,setSuggestedLoc]=useState('');
  async function loadBatchesForMaterial(materialCode){
    setBatches([]);
    if(!materialCode) return;
    const {data,error}=await supabase.rpc('fn_disp_batches_for_material',{p_material:materialCode,p_include_zero:true});
    if(error){toast.error(error.message);return;}
    setBatches((data||[]).sort((a,b)=>{
      const ax=a.min_expiry_date?new Date(a.min_expiry_date).getTime():Number.MAX_SAFE_INTEGER;
      const bx=b.min_expiry_date?new Date(b.min_expiry_date).getTime():Number.MAX_SAFE_INTEGER;
      return ax-bx||num(b.total_avail_qty)-num(a.total_avail_qty);
    }));
  }
  useEffect(()=>{
    setSelectedBatch('');
    setSuggestedLoc('');
    loadBatchesForMaterial(selectedMaterial);
  },[selectedMaterial]);
  useEffect(()=>{
    if(!selectedBatch){
      setSuggestedLoc('');
      return;
    }
    const row=batches.find((b)=>b.item_batch_no===selectedBatch);
    setSuggestedLoc(row?.suggested_location||'');
  },[selectedBatch,batches]);

  /* ---------- Reservations -> effective required ---------- */
  const [reservedQty,setReservedQty]=useState(0);
  useEffect(()=>{(async()=>{
    setReservedQty(0);
    const m=selectedRow?.material_code;
    if(!m) return;
    try{
      const {data,error}=await supabase.from(RESV_TABLE).select('reserved_qty').eq('material_code',m).eq('status','ACTIVE');
      if(error) throw error;
      setReservedQty((data||[]).reduce((s,r)=>s+num(r.reserved_qty),0));
    }catch(e){
      toast.error(e.message||'Failed to load reservations');
    }
  })();},[selectedRow?.material_code]);
  const effectiveRequiredQty=reservedQty>0?reservedQty:num(selectedRow?.required_qty);

  /* ---------- Inventory & picking ---------- */
  const [invRows,setInvRows]=useState([]);
  const [cardByUid,setCardByUid]=useState(new Map());
  useEffect(()=>{
    setInvRows([]);
    setCardByUid(new Map());
    if(!selectedRow?.material_code||!selectedBatch) return;
    (async()=>{
      try{
        const {data,error}=await supabase
          .from(INV_VIEW)
          .select('uid,location_code,qty,containers,avail_qty,avail_containers,material_code,material_desc,item_batch_no,status,uom')
          .eq('material_code',selectedRow.material_code).eq('item_batch_no',selectedBatch)
          .eq('status','IN').gt('avail_qty',0).limit(5000);
        if(error) throw error;
        setInvRows(data||[]);
        const uids=(data||[]).map((r)=>r.uid).filter(Boolean);
        if(uids.length){
          const {data:cards,error:e2}=await supabase
            .from(CARDS_VIEW)
            .select('uid,exp_date,next_inspection_date,label_net_qty,label_containers,kind')
            .in('uid',uids);
          if(e2) throw e2;
          const map=new Map();
          for(const c of cards||[]) map.set(c.uid,c);
          setCardByUid(map);
        }
      }catch(e){
        toast.error(e.message||'Failed to load inventory');
      }
    })();
  },[selectedRow?.material_code,selectedBatch]);

  const [scanLoc,setScanLoc]=useState('');
  const [selectedLabelUid,setSelectedLabelUid]=useState('');
  const [pendingMaxCtn,setPendingMaxCtn]=useState(0);
  const [pendingContainers,setPendingContainers]=useState([]);

  const [scanned,setScanned]=useState([]);
  const [totQty,setTotQty]=useState(0);
  const [totCtn,setTotCtn]=useState(0);

  const [verifiedByEmail,setVerifiedByEmail]=useState('');
  const [verifiedByName,setVerifiedByName]=useState('');

  const locOptions=useMemo(()=>{
    const m=new Map();
    for(const r of invRows){
      const k=r.location_code||'-';
      if(!m.has(k)) m.set(k,{location_code:k,total_qty:0,total_containers:0});
      const rec=m.get(k);
      rec.total_qty+=num((r.avail_qty??r.qty));
      rec.total_containers+=num((r.avail_containers??r.containers));
    }
    return Array.from(m.values()).sort((a,b)=>b.total_qty-a.total_qty||String(a.location_code).localeCompare(String(b.location_code)));
  },[invRows]);

  const labelOptions=useMemo(()=>invRows.filter((r)=>scanLoc&&r.location_code===scanLoc).sort((a,b)=>String(a.uid).localeCompare(String(b.uid))),[invRows,scanLoc]);

  useEffect(()=>{
    if(!selectedLabelUid){
      setPendingMaxCtn(0);
      setPendingContainers([]);
      return;
    }
    const r=labelOptions.find((x)=>x.uid===selectedLabelUid);
    const c=cardByUid.get(selectedLabelUid);
    const labelC=num(c?.label_containers??r?.avail_containers??r?.containers??1);
    const liveC=num((r?.avail_containers??r?.containers)??labelC);
    const maxC=Math.max(1,Math.min(liveC||1,labelC||1));
    setPendingMaxCtn(maxC);
    setPendingContainers([]);
  },[selectedLabelUid,labelOptions,cardByUid]);

  const toggleContainer=(i)=>{
    setPendingContainers((prev)=>prev.includes(i)?prev.filter((n)=>n!==i):[...prev,i].sort((a,b)=>a-b));
  };
  const recomputeTotals=(rows)=>{
    setTotQty(rows.reduce((s,r)=>s+num(r._pick_qty),0));
    setTotCtn(rows.reduce((s,r)=>s+num(r._pick_containers),0));
  };

  const addLabelByUid=async()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedRow?.material_code||!selectedBatch) return toast.error('Pick DAEC, APOA, PO, material and batch.');
    if(!scanLoc||scanLoc!==suggestedLoc) return toast.error('Chosen location must match the suggested location (FEFO/FIFO).');
    if(!selectedLabelUid) return toast.error('Pick a label UID.');
    if(!pendingContainers.length) return toast.error('Choose at least one container.');
    if(scanned.some((s)=>s.uid===selectedLabelUid)) return toast('Label already added. Remove and re-add to change containers.');

    try{
      const {data:usedHere}=await supabase
        .from(PICK_LINES)
        .select('id,pick_uid,disp_picking!inner(serial_code,apoa_no,po_code)')
        .eq('label_uid',selectedLabelUid)
        .eq('disp_picking.serial_code',selectedSerial)
        .eq('disp_picking.apoa_no',selectedApoa)
        .eq('disp_picking.po_code',selectedPo);
      if((usedHere||[]).length) return toast.error('This label is already used for the selected DAEC|APOA|PO.');

      const mapRow=invRows.find((r)=>r.uid===selectedLabelUid);
      if(!mapRow) return toast.error('Label not found in selection.');
      const cardRow=cardByUid.get(selectedLabelUid);

      if((mapRow.material_code||'')!==selectedRow.material_code) return toast.error('Label material mismatch.');
      if((mapRow.item_batch_no||'')!==selectedBatch) return toast.error('Label batch mismatch.');
      if(String(mapRow.location_code||'').trim()!==String(scanLoc||'').trim()) return toast.error('Label is not in the chosen location.');
      if((mapRow.status||'').toUpperCase()!=='IN') return toast.error('Label is not IN inventory.');

      const now=new Date();
      if(cardRow?.exp_date&&new Date(cardRow.exp_date)<now) return toast.error('Label expired.');
      if(cardRow?.next_inspection_date&&new Date(cardRow.next_inspection_date)<now) return toast.error('Label past retest date.');
      if(cardRow?.kind&&String(cardRow.kind).toUpperCase()!=='GOOD') return toast.error('Label kind is not GOOD.');

      const labelQty=Math.min(num(cardRow?.label_net_qty??mapRow.avail_qty??mapRow.qty),num(mapRow.avail_qty??mapRow.qty));
      const labelCtn=Math.min(num(cardRow?.label_containers??mapRow.avail_containers??mapRow.containers??1),num(mapRow.avail_containers??mapRow.containers??1));
      const perCtnQty=labelCtn>0?(labelQty/labelCtn):labelQty;

      const pickedCtn=pendingContainers.length;
      const pickedQty=perCtnQty*pickedCtn;

      const row={
        ...mapRow,
        _count_qty_total:labelQty,
        _count_containers_total:labelCtn,
        _per_ctn_qty:perCtnQty,
        _pick_containers:pickedCtn,
        _pick_qty:pickedQty,
        _physical_qty:pickedQty,
        _pick_container_nos:[...pendingContainers],
        label_net_qty:cardRow?.label_net_qty??null,
        label_containers:cardRow?.label_containers??null,
        exp_date:cardRow?.exp_date??null,
        next_inspection_date:cardRow?.next_inspection_date??null
      };

      const next=[...scanned,row];
      setScanned(next);
      recomputeTotals(next);
      toast.success('Label added.');
      setSelectedLabelUid('');
      setPendingContainers([]);
      setPendingMaxCtn(0);
    }catch(e){
      toast.error(e.message||'Add failed');
    }
  };

  const insertLines=async(lines)=>{
    const payload=lines.map((l)=>({
      pick_uid:l.pick_uid,
      label_uid:l.label_uid,
      location_code:l.location_code,
      qty:num(l.qty),
      physical_qty:num(l.physical_qty),
      containers:num(l.containers),
      exp_date:l.exp_date?String(l.exp_date).substring(0,10):null,
      next_inspection_date:l.next_inspection_date?String(l.next_inspection_date).substring(0,10):null
    }));
    const {error}=await supabase.from(PICK_LINES).insert(payload);
    if(error) throw error;
  };

  const [saving,setSaving]=useState(false);
  const [lockedKey,setLockedKey]=useState('');
  const currentKey=`${selectedSerial}|${selectedApoa}|${selectedPo}`;

  /* ---------- New: e-sign modal state ---------- */
  const [esignOpen,setEsignOpen]=useState(false);
  const [esignInitials,setEsignInitials]=useState('');
  const [esignRemark,setEsignRemark]=useState('');

  const validateBeforeEsign=()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedRow?.material_code||!selectedBatch){
      toast.error('Pick DAEC, APOA, PO, material and batch.');
      return false;
    }
    if(!scanLoc||scanLoc!==suggestedLoc){
      toast.error('Chosen location must match suggested location.');
      return false;
    }
    if(!scanned.length){
      toast.error('Pick at least one label.');
      return false;
    }
    return true;
  };

  const handleOpenEsign=()=>{
    if(saving) return;
    if(!validateBeforeEsign()) return;
    setEsignOpen(true);
  };

  const savePicking=async(esignCtx)=>{
    if(saving) return;
    if(!selectedSerial||!selectedApoa||!selectedPo||!selectedRow?.material_code||!selectedBatch) return toast.error('Pick DAEC, APOA, PO, material and batch.');
    if(!scanLoc||scanLoc!==suggestedLoc) return toast.error('Chosen location must match suggested location.');
    if(!scanned.length) return toast.error('Pick at least one label.');

    const over=totQty-remainingForMaterial;
    if(over>QTY_EPS){
      toast((t)=>(<span>Over-picked by {qty3(over)} {uom}. Required is {qty3(remainingForMaterial)} {uom}, but the system will record full picked quantity for traceability.</span>));
    }

    const trimmed=[...scanned];

    try{
      setSaving(true);

      const hdr={
        serial_code:selectedSerial,
        apoa_no:selectedApoa,
        po_code:selectedPo,
        ebr_no:ebrNo||null,
        area_uid:selectedAreaUid,
        material_code:selectedRow.material_code,
        item_batch_no:selectedBatch,
        uom:uom||null,
        policy:POLICY,
        suggested_location:suggestedLoc,
        scanned_location:scanLoc,
        required_qty:effectiveRequiredQty||null,
        required_uom:uom||null,
        total_qty:totQty,
        total_containers:trimmed.reduce((s,r)=>s+num(r._pick_containers),0)
      };

      let ins,e1;
      try{
        const res=await supabase
          .from(PICK_HDR)
          .upsert(hdr,{onConflict:'serial_code,apoa_no,po_code,material_code',ignoreDuplicates:false})
          .select('pick_uid,created_by,created_at')
          .single();
        ins=res.data;
        e1=res.error;
      }catch(err){
        e1=err;
      }
      if(e1){
        const res2=await supabase.from(PICK_HDR).insert(hdr).select('pick_uid,created_by,created_at').single();
        if(res2.error) throw res2.error;
        ins=res2.data;
      }

      const lines=trimmed.map((s)=>({
        pick_uid:ins.pick_uid,
        label_uid:s.uid,
        location_code:scanLoc,
        qty:s._pick_qty,
        physical_qty:s._pick_qty,
        containers:s._pick_containers,
        exp_date:s.exp_date?String(s.exp_date).substring(0,10):null,
        next_inspection_date:s.next_inspection_date?String(s.next_inspection_date).substring(0,10):null
      }));
      await insertLines(lines);

      if(esignCtx&&PICK_EVENTS){
        try{
          const labelUids=[...new Set(trimmed.map((r)=>r.uid).filter(Boolean))];
          await supabase.from(PICK_EVENTS).insert({
            pick_uid:ins.pick_uid,
            serial_code:selectedSerial,
            apoa_no:selectedApoa,
            po_code:selectedPo,
            ebr_no:ebrNo||null,
            area_uid:selectedAreaUid,
            material_code:selectedRow.material_code,
            item_batch_no:selectedBatch,
            policy:POLICY,
            required_qty:effectiveRequiredQty||null,
            picked_qty:totQty,
            location_code:scanLoc,
            label_uids:labelUids,
            event_type:'PICKING_E_SIGN',
            event_ts:new Date().toISOString(),
            signed_by_email:esignCtx.signedByEmail,
            signed_by_name:esignCtx.signedByName,
            initials:esignCtx.initials,
            remark:esignCtx.remark,
            verifier_email:verifiedByEmail||null,
            verifier_name:verifiedByName||null
          });
        }catch(err){
          console.warn('Dispensing picking e-sign log failed',err);
        }
      }

      toast.success('Dispensing picking saved.');
      if(!lockedKey) setLockedKey(currentKey);

      await loadMaterialsForApoaPo(selectedApoa,selectedPo);

      setScanned([]);
      setTotQty(0);
      setTotCtn(0);
      setSelectedLabelUid('');
      setPendingContainers([]);
      setPendingMaxCtn(0);
      setSelectedBatch('');

      const refreshed=await supabase
        .from(MATERIALS_REQ_PICKED_VIEW)
        .select('material_code,picked_qty')
        .eq('apoa_no',selectedApoa).eq('po_code',selectedPo).eq('material_code',selectedRow.material_code).maybeSingle();
      const pickedNow=num(refreshed.data?.picked_qty);
      if(pickedNow+QTY_EPS>=num(selectedRow.required_qty)) setSelectedMaterial('');
    }catch(e){
      toast.error(e.message||'Save failed');
    }finally{
      setSaving(false);
    }
  };

  const handleConfirmEsign=async()=>{
    if(!esignInitials.trim()){
      toast.error('Enter initials for e-signature.');
      return;
    }
    const esignCtx={
      initials:esignInitials.trim(),
      remark:esignRemark.trim()||null,
      signedByEmail:email,
      signedByName:myName||email
    };
    setEsignOpen(false);
    await savePicking(esignCtx);
    setEsignInitials('');
    setEsignRemark('');
  };

  const handleCancelEsign=()=>{
    setEsignOpen(false);
  };

  /* ---------- Preview (summary + picking sheet) ---------- */
  const [q,setQ]=useState('');
  const [loadingPrev,setLoadingPrev]=useState(false);
  const [previewRows,setPreviewRows]=useState([]);
  const [expanded,setExpanded]=useState(new Set());
  const [linesByGroup,setLinesByGroup]=useState(new Map());
  const [matSummaryByGroup,setMatSummaryByGroup]=useState(new Map());
  const [loadingLinesKey,setLoadingLinesKey]=useState('');

  const loadPreview=async()=>{
    setLoadingPrev(true);
    try{
      let qBase=supabase.from(GROUP_REQ_PICKED_VIEW)
        .select('serial_code,apoa_no,po_code,required_sum,picked_sum,is_over_picked');
      if(q&&q.trim().length>1){
        qBase=qBase.or(`serial_code.ilike.%${q}%,apoa_no.ilike.%${q}%,po_code.ilike.%${q}%`);
      }
      const {data,error}=await qBase.order('apoa_no',{ascending:false}).limit(1000);
      if(error) throw error;
      setPreviewRows(data||[]);
    }catch(e){
      toast.error(e.message||'Failed to load summary');
      setPreviewRows([]);
    }finally{
      setLoadingPrev(false);
    }
  };
  useEffect(()=>{loadPreview();},[]);

  const loadGroupLines=async(group)=>{
    const key=`${group.serial_code}|${group.apoa_no}|${group.po_code||''}`;
    setLoadingLinesKey(key);
    try{
      const {data:hdrs,error:hErr}=await supabase
        .from(PICK_HDR)
        .select('pick_uid,material_code,uom,scanned_location,created_by,created_at')
        .eq('serial_code',group.serial_code)
        .eq('apoa_no',group.apoa_no)
        .eq('po_code',group.po_code||null);
      if(hErr) throw hErr;
      const pickUids=(hdrs||[]).map((h)=>h.pick_uid);

      let lines=[];
      if(pickUids.length){
        const {data:rawLines,error:lErr}=await supabase
          .from(PICK_LINES)
          .select('id,pick_uid,label_uid,location_code,containers,exp_date,next_inspection_date')
          .in('pick_uid',pickUids)
          .order('id',{ascending:true});
        if(lErr) throw lErr;
        lines=rawLines||[];
      }

      const labelUids=[...new Set(lines.map((l)=>l.label_uid).filter(Boolean))];
      if(labelUids.length){
        const {data:lp,error:lpErr}=await supabase
          .from(LABELS_PICKED_VIEW)
          .select('label_uid,picked_qty')
          .in('label_uid',labelUids);
        if(lpErr) throw lpErr;
        const pMap=new Map((lp||[]).map((r)=>[r.label_uid,num(r.picked_qty)]));
        lines=lines.map((l)=>({...l,_physical_qty:num(pMap.get(l.label_uid)||0)}));
      }

      setLinesByGroup((prev)=>{const n=new Map(prev); n.set(key,lines); return n;});

      const {data:mats,error:mErr}=await supabase
        .from(MATERIALS_REQ_PICKED_VIEW)
        .select('material_code,required_qty,picked_qty,is_over_picked')
        .eq('apoa_no',group.apoa_no)
        .eq('po_code',group.po_code||'');
      if(mErr) throw mErr;
      const summary=(mats||[]).map((m)=>({
        material_code:m.material_code,
        required:num(m.required_qty),
        handled:num(m.picked_qty),
        isOver:(m.is_over_picked===true)||(num(m.picked_qty)>num(m.required_qty)+QTY_EPS)
      }))
        .sort((a,b)=>a.material_code.localeCompare(b.material_code));
      setMatSummaryByGroup((prev)=>{const n=new Map(prev); n.set(key,summary); return n;});
    }catch(e){
      toast.error(e.message||'Failed to load details');
    }finally{
      setLoadingLinesKey('');
    }
  };

  const toggleExpand=async(group)=>{
    const key=`${group.serial_code}|${group.apoa_no}|${group.po_code||''}`;
    const next=new Set(expanded);
    const willExpand=!next.has(key);
    if(willExpand&&!linesByGroup.has(key)) await loadGroupLines(group);
    if(willExpand) next.add(key); else next.delete(key);
    setExpanded(next);
  };

  /* ---------- Summary PDF (materials table) ---------- */
  const exportSummaryPdf=async(group)=>{
    try{
      const rows=await buildSummaryRows(group);
      const pickedBy=myName||email;
      const stagedAt=new Date();

      if(SAVE_REPORT_SNAPSHOTS&&rows.length){
        try{
          const payload=rows.map((r)=>({
            serial_code:group.serial_code,
            apoa_no:group.apoa_no,
            po_code:group.po_code||null,
            ebr_no:r._ebr_no||null,
            material_code:r.material_code,
            material_name:r.material_name||null,
            item_batch_nos:r.batches||null,
            required_qty:num(r.required_qty),
            picked_qty:num(r.picked_qty),
            min_exp_date:r.min_exp?String(r.min_exp).substring(0,10):null,
            min_retest_date:r.min_retest?String(r.min_retest).substring(0,10):null,
            uom:r.uom||null,
            staged_by:pickedBy,
            staged_at:stagedAt
          }));
          await supabase.from('disp_picking_report').insert(payload);
        }catch(e){}
      }

      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
      const doc=new jsPDF('p','mm','a4');
      const pageW=doc.internal.pageSize.getWidth();

      const ebrView=await fetchEbrByApoaPo(group.apoa_no,group.po_code||null);
      const ebrText=(ebrNo||ebrView||'-');

      doc.setFont('helvetica','bold'); doc.setFontSize(13.5);
      doc.text('Dispensing – Picking Summary',pageW/2,12,{align:'center'});
      doc.setFont('helvetica','normal'); doc.setFontSize(10);

      doc.text(`DAEC: ${group.serial_code}`,10,20);
      doc.text(`APOA: ${group.apoa_no}`,70,20);
      doc.text(`PO: ${group.po_code||'-'}`,130,20);
      doc.text(`EBR: ${ebrText}`,10,26);

      const body=rows.map((r)=>[
        r.material_name||'-',
        r.material_code,
        r.batches||'-',
        qty3(r.required_qty),
        qty3(r.picked_qty),
        fmtD(r.min_exp),
        fmtD(r.min_retest)
      ]);

      autoTable(doc,{
        startY:32,
        head:[['Material Name','Material Code','Item Batch No.','Required','Picked','Expiry Date','Retest Date']],
        body,
        styles:{font:'helvetica',fontSize:9,cellPadding:2,valign:'top'},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:'center'},
        columnStyles:{0:{cellWidth:54},1:{cellWidth:42},2:{cellWidth:32},3:{halign:'right'},4:{halign:'right'},5:{cellWidth:22},6:{cellWidth:22}},
        theme:'grid',
        margin:{left:10,right:10}
      });

      const finalY=doc.lastAutoTable?.finalY||120;
      doc.setFont('helvetica','bold'); doc.setFontSize(10);
      doc.text(`Totals – Required: ${qty3(group.required_sum)}   Picked: ${qty3(group.picked_sum)}`,10,finalY+8);

      const y=finalY+18;
      const boxW=pageW-20,boxH=18;
      doc.setDrawColor(17,17,17); doc.setLineWidth(0.25);
      doc.rect(10,y,boxW,boxH);
      const pickedByTxt=myName||email;
      doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.text('Staging Done By',12,y+6);
      doc.setFont('helvetica','normal'); doc.setFontSize(10);
      doc.text(`Name: ${pickedByTxt}`,12,y+12);
      doc.text(`Time: ${fmtDT(new Date())}`,80,y+12);

      const pages=doc.getNumberOfPages();
      for(let i=1;i<=pages;i++){
        doc.setPage(i); doc.setFontSize(9);
        doc.text(`Page ${i} of ${pages}`,pageW/2,doc.internal.pageSize.getHeight()-8,{align:'center'});
      }

      doc.save(`${group.serial_code}-SUMMARY-${group.apoa_no}.pdf`);
    }catch(e){
      toast.error(e?.message||'Export failed');
    }
  };

  const buildSummaryRows=async(group)=>{
    const {data:req}=await supabase.rpc('fn_disp_apoa_materials',{p_apoa:group.apoa_no,p_po:group.po_code||null});
    const reqList=(req||[]).map((r)=>({
      material_code:r.material_code,
      material_name:r.material_name||'',
      uom:r.uom||'KG',
      required_qty:num(r.req_qty),
      picked_qty:0
    }));

    const {data:pickRows}=await supabase
      .from(MATERIALS_REQ_PICKED_VIEW)
      .select('material_code,picked_qty')
      .eq('apoa_no',group.apoa_no).eq('po_code',group.po_code||'');
    const pickedMap=new Map((pickRows||[]).map((r)=>[r.material_code,num(r.picked_qty)]));

    const {data:hdrs}=await supabase
      .from(PICK_HDR)
      .select('pick_uid,material_code,item_batch_no,ebr_no')
      .eq('serial_code',group.serial_code).eq('apoa_no',group.apoa_no).eq('po_code',group.po_code||null);

    const pickUidsByMat=new Map();
    const batchesByMat=new Map();
    let ebrNoForAll=null;
    for(const h of (hdrs||[])){
      if(h.ebr_no&&!ebrNoForAll) ebrNoForAll=h.ebr_no;
      const m=h.material_code;
      if(!pickUidsByMat.has(m)) pickUidsByMat.set(m,new Set());
      pickUidsByMat.get(m).add(h.pick_uid);
      if(h.item_batch_no){
        if(!batchesByMat.has(m)) batchesByMat.set(m,new Set());
        batchesByMat.get(m).add(h.item_batch_no);
      }
    }

    const allPickUids=[...new Set([].concat(...[...pickUidsByMat.values()].map((s)=>[...s])))];
    let minExpByMat=new Map(),minRetByMat=new Map();
    if(allPickUids.length){
      const {data:lines}=await supabase
        .from(PICK_LINES)
        .select('pick_uid,exp_date,next_inspection_date')
        .in('pick_uid',allPickUids);
      for(const ln of (lines||[])){
        const mat=[...pickUidsByMat.entries()].find(([m,set])=>set.has(ln.pick_uid))?.[0];
        if(!mat) continue;
        const exp=ln.exp_date?new Date(ln.exp_date):null;
        const ret=ln.next_inspection_date?new Date(ln.next_inspection_date):null;
        if(exp&&(!minExpByMat.has(mat)||exp<minExpByMat.get(mat))) minExpByMat.set(mat,exp);
        if(ret&&(!minRetByMat.has(mat)||ret<minRetByMat.get(mat))) minRetByMat.set(mat,ret);
      }
    }

    return reqList.map((r)=>({
      ...r,
      picked_qty:pickedMap.get(r.material_code)||0,
      batches:batchesByMat.has(r.material_code)?[...batchesByMat.get(r.material_code)].sort().join(', '):'',
      min_exp:minExpByMat.get(r.material_code)||null,
      min_retest:minRetByMat.get(r.material_code)||null,
      _ebr_no:ebrNoForAll||null
    }));
  };

  /* ---------- Picking Sheet PDF (nicer) ---------- */
  const exportPickingSheetPdf=async(group)=>{
    try{
      const {data:hdrs}=await supabase
        .from(PICK_HDR)
        .select('pick_uid,material_code,item_batch_no,uom,policy,suggested_location,scanned_location,ebr_no')
        .eq('serial_code',group.serial_code)
        .eq('apoa_no',group.apoa_no)
        .eq('po_code',group.po_code||null);

      const pickUids=[...(new Set((hdrs||[]).map((h)=>h.pick_uid)))];
      const materials=[...(new Set((hdrs||[]).map((h)=>h.material_code)))];
      const batches=[...(new Set((hdrs||[]).map((h)=>h.item_batch_no).filter(Boolean)))];
      const uoms=[...(new Set((hdrs||[]).map((h)=>h.uom).filter(Boolean)))];
      const suggLocs=[...(new Set((hdrs||[]).map((h)=>h.suggested_location).filter(Boolean)))];
      const scanLocs=[...(new Set((hdrs||[]).map((h)=>h.scanned_location).filter(Boolean)))];

      const ebrView=await fetchEbrByApoaPo(group.apoa_no,group.po_code||null);
      const ebrText=(ebrNo||ebrView||'-');

      let lines=[];
      if(pickUids.length){
        const res=await supabase
          .from(PICK_LINES)
          .select('label_uid,location_code,containers,exp_date,next_inspection_date,pick_uid,id')
          .in('pick_uid',pickUids)
          .order('id',{ascending:true});
        lines=res.data||[];
      }

      const labelUids=[...new Set(lines.map((l)=>l.label_uid).filter(Boolean))];

      let cards=new Map();
      if(labelUids.length){
        const {data:lp}=await supabase
          .from(LABELS_PICKED_VIEW)
          .select('label_uid,picked_qty')
          .in('label_uid',labelUids);
        const pMap=new Map((lp||[]).map((r)=>[r.label_uid,num(r.picked_qty)]));
        lines=lines.map((l)=>({...l,_picked_qty:num(pMap.get(l.label_uid)||0)}));

        const {data:cardRows}=await supabase
          .from(CARDS_VIEW)
          .select('uid,label_net_qty,label_containers,exp_date,next_inspection_date')
          .in('uid',labelUids);
        cards=new Map((cardRows||[]).map((c)=>[c.uid,c]));
      }else{
        lines=lines.map((l)=>({...l,_picked_qty:0}));
      }

      const recordedSum=lines.reduce((s,l)=>s+num(cards.get(l.label_uid)?.label_net_qty),0);
      const pickedSum=group.picked_sum||lines.reduce((s,l)=>s+num(l._picked_qty),0);
      const containers=lines.reduce((s,l)=>s+num(l.containers||cards.get(l.label_uid)?.label_containers||0),0);
      const remaining=Math.max(0,num(group.required_sum)-num(pickedSum));

      const tableRows=lines.map((l)=>{
        const c=cards.get(l.label_uid);
        return [
          l.label_uid||'-',
          l.location_code||'-',
          qty3(num(c?.label_net_qty)),
          qty3(num(l._picked_qty)),
          String(num(l.containers||c?.label_containers||0)),
          fmtD(c?.exp_date||l.exp_date),
          fmtD(c?.next_inspection_date||l.next_inspection_date)
        ];
      });

      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
      const doc=new jsPDF('p','mm','a4');
      const pageW=doc.internal.pageSize.getWidth();
      const rightX=pageW-10;

      doc.setFont('helvetica','bold'); doc.setFontSize(12);
      doc.text(APP_NAME,10,12);
      doc.setFont('helvetica','bold'); doc.setFontSize(14);
      doc.text('Dispensing – Picking Sheet',pageW/2,12,{align:'center'});
      doc.setFont('helvetica','normal'); doc.setFontSize(10);
      doc.text(`Effective: ${fmtD(new Date())}`,rightX,10,{align:'right'});
      doc.text(`Policy: ${POLICY}`,rightX,16,{align:'right'});

      let y=24;
      doc.setFont('helvetica','normal'); doc.setFontSize(11);
      const meta=[
        ['DAEC Serial:',group.serial_code],
        ['APOA No.:',group.apoa_no],
        ['PO:',group.po_code||'-'],
        ['EBR No.:',ebrText],
        ['Material:',materials.length>1?'(Multiple)':(materials[0]||'—')],
        ['Batch:',batches.length>1?'(Multiple)':(batches[0]||'—')],
        ['UOM:',uoms.length>1?'(Multiple)':(uoms[0]||'KG')]
      ];
      meta.forEach(([k,v])=>{
        doc.setFont('helvetica','bold'); doc.text(k,10,y);
        doc.setFont('helvetica','normal'); doc.text(String(v||'-'),40,y);
        y+=6;
      });

      doc.setFont('helvetica','bold'); doc.text('Required Qty',10,y); doc.setFont('helvetica','normal');
      doc.text(`${qty3(group.required_sum)} ${uoms[0]||'KG'}`,40,y); y+=6;

      doc.setFont('helvetica','bold'); doc.text('Picked Qty (Handled)',10,y); doc.setFont('helvetica','normal');
      doc.text(`${qty3(pickedSum)} ${uoms[0]||'KG'}  •  Containers: ${containers}`,60,y); y+=6;

      const locText=(scanLocs.length>1?'Multiple':(scanLocs[0]||'—'));
      const suggText=(suggLocs.length>1?'Multiple':(suggLocs[0]||'—'));
      doc.setFont('helvetica','bold'); doc.text('Location',10,y); doc.setFont('helvetica','normal');
      doc.text(`${locText} (suggested: ${suggText})`,40,y); y+=4;

      const startY=y+6;
      autoTable(doc,{
        startY,
        head:[['Label UID','Location','Recorded Qty','Picked Qty','Ctn','Expiry','Retest']],
        body:tableRows,
        styles:{font:'helvetica',fontSize:9,cellPadding:2,valign:'middle'},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:'center'},
        columnStyles:{2:{halign:'right'},3:{halign:'right'},4:{halign:'center'}},
        theme:'grid',
        margin:{left:10,right:10}
      });

      const finalY=doc.lastAutoTable?.finalY||(startY+40);
      doc.setFont('helvetica','bold'); doc.setFontSize(10);
      doc.text(
        `Required: ${qty3(group.required_sum)}   Picked (Handled): ${qty3(pickedSum)}   Recorded: ${qty3(recordedSum)}   Remaining: ${qty3(remaining)}`,
        10,finalY+6
      );

      doc.setFont('helvetica','bold'); doc.setFontSize(11);
      doc.text('Signatures',10,finalY+16);

      const boxW=pageW-20,boxH=18;
      doc.setDrawColor(17,17,17); doc.setLineWidth(0.25);
      doc.rect(10,finalY+20,boxW,boxH);
      doc.text('Staging Done By',12,finalY+26);
      doc.setFont('helvetica','normal'); doc.setFontSize(10);
      const pickedByTxt=myName||email;
      doc.text(`Name: ${pickedByTxt}`,12,finalY+34);
      doc.text(`Time: ${fmtDT(new Date())}`,80,finalY+34);

      doc.save(`${group.serial_code}-PICKING-SHEET-${group.apoa_no}.pdf`);
    }catch(e){
      toast.error(e?.message||'Export failed');
    }
  };

  /* ---------- New: History tab (flat audit view) ---------- */
  const [historyRows,setHistoryRows]=useState([]);
  const [historyLoading,setHistoryLoading]=useState(false);
  const [historyQ,setHistoryQ]=useState('');
  const [historyFilterEvent,setHistoryFilterEvent]=useState('ALL');

  const loadHistory=async()=>{
    setHistoryLoading(true);
    try{
      let qBase=supabase
        .from(PICK_HISTORY_VIEW)
        .select('*')
        .order('event_ts',{ascending:false})
        .limit(500);
      const term=(historyQ||'').trim();
      if(term.length>1){
        const esc=term.replace(/,/g,' ');
        qBase=qBase.or([
          `serial_code.ilike.%${esc}%`,
          `apoa_no.ilike.%${esc}%`,
          `po_code.ilike.%${esc}%`,
          `ebr_no.ilike.%${esc}%`,
          `material_code.ilike.%${esc}%`,
          `item_batch_no.ilike.%${esc}%`,
          `label_uid.ilike.%${esc}%`,
          `label_uids_text.ilike.%${esc}%`,
          `signed_by_name.ilike.%${esc}%`,
          `signed_by_email.ilike.%${esc}%`
        ].join(','));
      }
      if(historyFilterEvent!=='ALL'){
        qBase=qBase.eq('event_type',historyFilterEvent);
      }
      const {data,error}=await qBase;
      if(error) throw error;
      setHistoryRows(data||[]);
    }catch(e){
      toast.error(e.message||'Failed to load picking history');
      setHistoryRows([]);
    }finally{
      setHistoryLoading(false);
    }
  };

  useEffect(()=>{
    if(tab==='history'){
      loadHistory();
    }
  },[tab]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- UI ---------- */
  return (
    <div className="p-4">
      <div className="rounded-2xl overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">Dispensing • Material Picking</h1>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={()=>setHelpOpen(true)}
                className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
              >
                <FileText className="w-4 h-4 mr-1" /> Instructions
              </button>
              <CompleteLearningStepButton
                flowKey="dispensing"
                stepId="material-picking"
                className="bg-white/10 hover:bg-white/20 text-white border-white/20"
              />
              <button onClick={loadPreview} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
                <RefreshCw className="w-4 h-4 mr-1" /> Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)} canAdmin={canAdmin}/>

      <div className="mb-4 flex gap-2 flex-wrap">
        <button className={cls('px-4 py-2 rounded border text-sm',tab==='manage'?'bg-indigo-600 text-white border-indigo-600':'bg-white')} onClick={()=>setTab('manage')}>Manage</button>
        <button className={cls('px-4 py-2 rounded border text-sm',tab==='preview'?'bg-indigo-600 text-white border-indigo-600':'bg-white')} onClick={()=>setTab('preview')}>Preview All</button>
        <button className={cls('px-4 py-2 rounded border text-sm',tab==='history'?'bg-indigo-600 text-white border-indigo-600':'bg-white')} onClick={()=>setTab('history')}>History</button>
      </div>

      {tab==='manage'&&(
        <>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700 mb-4">
            This page is operating in create-focused mode. Select the validated DAEC/APOA/PO, pick from the FEFO/FIFO suggested location, record label containers, verify where applicable, and complete GMP e-sign to save the material picking transaction.
          </div>

          <div className="border rounded-lg p-3 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <ClipboardList className="w-4 h-4" />
              <div className="font-semibold">Select DAEC Serial, APOA &amp; PO</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">DAEC Serial</div>
                <select className="border rounded px-3 py-2 w-full" value={selectedSerial} onChange={(e)=>setSelectedSerial(e.target.value)} disabled={!!lockedKey}>
                  <option value="">— Pick DAEC —</option>
                  {aecOptions.map((o)=>(
                    <option key={o.serial_code} value={o.serial_code}>{o.serial_code} — {areaName(o.area_uid)}</option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">APOA No.</div>
                <select className="border rounded px-3 py-2 w-full" value={selectedApoa} onChange={(e)=>setSelectedApoa(e.target.value)} disabled={!selectedSerial||!!lockedKey}>
                  <option value="">— Pick APOA —</option>
                  {apoaList.map((a)=>(
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">PO Code</div>
                <select className="border rounded px-3 py-2 w-full" value={selectedPo} onChange={(e)=>{
                  const next=e.target.value;
                  const k=poKey(selectedSerial,selectedApoa,next);
                  if(completedPoKeys.has(k)){toast.error('This PO is already completed for the selected DAEC/APOA.');return;}
                  setSelectedPo(next);
                }} disabled={!selectedApoa||!!lockedKey}>
                  <option value="">— Pick PO —</option>
                  {poOptions.map((po)=>{
                    const k=poKey(selectedSerial,selectedApoa,po);
                    const done=completedPoKeys.has(k);
                    return (
                      <option key={po} value={po} disabled={done}>
                        {po}{done?'  ✓ Completed':''}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">EBR No.</div>
                <input className="border rounded px-3 py-2 w-full" placeholder="EBR-XXXX" value={ebrNo} onChange={(e)=>setEbrNo(e.target.value)} />
                <div className="text-[10px] text-gray-500 mt-1">Stored in each pick header when you save.</div>
              </label>

              <div className="text-xs text-gray-600 flex items-end">
                Area: <span className="ml-1 font-medium">{areaName(selectedAreaUid)}</span>
              </div>
            </div>

            {!!selectedApoa&&(
              <div className="mt-3 p-2 border rounded bg-gray-50 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1"><BadgeCheck className="w-4 h-4" /> Keys:</span>
                  <span className="px-2 py-0.5 rounded bg-white border">APOA|<b>{selectedApoa}</b>|</span>
                  <span className="px-2 py-0.5 rounded bg-white border">PO|<b>{selectedPo||'—'}</b>|</span>
                  <span className="inline-flex items-center gap-1 text-gray-600"><Info className="w-4 h-4" /> MATERIAL keys appear after you pick a material.</span>
                </div>
              </div>
            )}

            {!!lockedKey&&(
              <div className="mt-2 p-2 rounded border bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between">
                <div>Session locked to <b>{lockedKey}</b>. Finish when all materials are complete.</div>
                <button className="text-xs px-2 py-1 rounded border border-emerald-600" onClick={async()=>{
                  const {data}=await supabase
                    .from(MATERIALS_REQ_PICKED_VIEW)
                    .select('material_code,required_qty,picked_qty')
                    .eq('apoa_no',selectedApoa).eq('po_code',selectedPo);
                  const anyPending=(data||[]).some((r)=>num(r.picked_qty)+QTY_EPS<num(r.required_qty));
                  if(anyPending) return toast.error('Some materials are still pending.');
                  await supabase.from('disp_picking_po_status').upsert(
                    {serial_code:selectedSerial,apoa_no:selectedApoa,po_code:selectedPo},
                    {onConflict:'serial_code,apoa_no,po_code'}
                  );
                  toast.success('PO fully picked. Session completed.');
                  setLockedKey('');
                  setSelectedSerial('');
                  setSelectedApoa('');
                  setSelectedPo('');
                  setSelectedMaterial('');
                  setSelectedBatch('');
                  setScanned([]);
                  setTotQty(0);
                  setTotCtn(0);
                  await loadPreview();
                }}>Finish PO</button>
              </div>
            )}
          </div>

          {!!selectedApoa&&(
            <div className="border rounded-lg p-3 mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Boxes className="w-4 h-4" />
                <div className="font-semibold">Material &amp; Batch (aligned to PO {selectedPo||'—'})</div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Material</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedMaterial} onChange={(e)=>setSelectedMaterial(e.target.value)} disabled={!selectedPo}>
                    <option value="">— Select Material —</option>
                    {materials.map((m)=>{
                      const done=num(m.picked_qty)+QTY_EPS>=num(m.required_qty);
                      return (
                        <option key={m.material_code} value={m.material_code} disabled={done}>
                          {m.material_code}{m.material_name?` — ${m.material_name}`:''}  ({qty3(m.picked_qty)}/{qty3(m.required_qty)} {m.uom}){done?' ✓':''}
                        </option>
                      );
                    })}
                  </select>
                  {materials.filter((m)=>num(m.picked_qty)+QTY_EPS<num(m.required_qty)).length===0&&selectedPo&&(
                    <div className="text-xs text-emerald-700 mt-1">All materials for this PO are fully picked.</div>
                  )}
                </label>

                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Item Batch No.</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedBatch} onChange={(e)=>setSelectedBatch(e.target.value)} disabled={!selectedMaterial}>
                    <option value="">— Select Batch —</option>
                    {batches.map((b)=>(
                      <option key={b.item_batch_no} value={b.item_batch_no}>{b.item_batch_no}</option>
                    ))}
                  </select>
                </label>

                <div className="text-xs text-gray-700 flex items-end">
                  <div className="bg-gray-50 border rounded p-2 w-full">
                    UOM: <b>{uom||'-'}</b> • Required total: <b>{qty3(num(selectedRow?.required_qty)||0)} {uom||'KG'}</b>
                    {!!selectedMaterial&&(
                      <span className="ml-2 px-2 py-0.5 rounded bg-white border">
                        MATERIAL|<b>{selectedPo||'PO'}</b>|<b>{selectedMaterial}</b>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {!!selectedBatch&&(
                <div className="mt-3 p-3 border rounded bg-gray-50">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    <div>Suggested Location (FEFO/FIFO): <b>{suggestedLoc||'—'}</b></div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!!selectedBatch&&(
            <div className="mb-4 -mt-2 px-2">
              <div className="inline-flex items-center gap-2 text-sm flex-wrap">
                <span className="text-gray-700">Picked By:</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">{myName||email}</span>
                <span className="ml-4 text-gray-700">Verified By:</span>
                {verifiedByEmail?(
                  <>
                    <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 inline-flex items-center gap-1">
                      <UserCheck className="w-4 h-4" /> {verifiedByName||verifiedByEmail}
                    </span>
                    <button className="text-xs inline-flex items-center gap-1 px-2 py-1 border rounded" onClick={()=>{setVerifiedByEmail('');setVerifiedByName('');}}>
                      <Undo2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  </>
                ):(
                  <button className="text-xs inline-flex items-center gap-1 px-2 py-1 border rounded" onClick={async()=>{
                    setVerifiedByEmail(email);
                    setVerifiedByName(myName||(await getNameCached(email))||email);
                  }}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> I’m the verifier
                  </button>
                )}
              </div>
            </div>
          )}

          {!!selectedBatch&&(
            <div className="border rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <QrCode className="w-4 h-4" />
                <div className="font-semibold">Select Location &amp; Labels</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Location</div>
                  <select className="border rounded px-3 py-2 w-full" value={scanLoc} onChange={(e)=>setScanLoc(e.target.value)}>
                    <option value="">— Choose Location —</option>
                    {locOptions.map((loc)=>(
                      <option key={loc.location_code} value={loc.location_code}>
                        {loc.location_code} — {qty3(loc.total_qty)} ({loc.total_containers} ctn)
                      </option>
                    ))}
                  </select>
                  {!!scanLoc&&(
                    <div className="text-xs mt-1">
                      Selected:{' '}
                      <span className={cls('px-1 rounded',scanLoc===suggestedLoc?'bg-emerald-100':'bg-red-100')}>{scanLoc}</span>
                      {scanLoc!==suggestedLoc&&<span className="ml-1 text-rose-600"> (must match suggested)</span>}
                    </div>
                  )}
                </label>

                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Label UID in this Location</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedLabelUid} onChange={(e)=>setSelectedLabelUid(e.target.value)} disabled={!scanLoc}>
                    <option value="">— Choose Label —</option>
                    {labelOptions.map((r)=>{
                      const c=cardByUid.get(r.uid);
                      const availQty=num((r.avail_qty??r.qty));
                      const availCtn=num((r.avail_containers??r.containers)||1);
                      const labelQty=Math.min(num(c?.label_net_qty??availQty),availQty);
                      const labelCtn=Math.min(num(c?.label_containers??availCtn),availCtn);
                      const perCtn=labelCtn?labelQty/labelCtn:labelQty;
                      const exp=c?.exp_date?` • Exp: ${fmtDT(c.exp_date)}`:'';
                      const ret=c?.next_inspection_date?` • Retest: ${fmtDT(c.next_inspection_date)}`:'';
                      return (
                        <option key={r.uid} value={r.uid}>
                          {r.uid} — {qty3(labelQty)} {uom||''} ({labelCtn} ctn @ {qty3(perCtn)} each){exp}{ret}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <div className="flex items-end">
                  <div className="text-sm bg-gray-50 border rounded p-2 w-full">
                    <div>Containers: <b>{totCtn}</b></div>
                    <div>Quantity: <b>{qty3(totQty)} {uom||''}</b></div>
                    {!!selectedRow&&(
                      <div className={cls('text-xs',totQty>remainingForMaterial?'text-rose-700':totQty===remainingForMaterial?'text-emerald-700':'text-slate-600')}>
                        Remaining for this material: {qty3(remainingForMaterial)} {uom||''}. You selected {qty3(totQty)}.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {!!selectedLabelUid&&(
                <div className="mt-3">
                  <div className="text-xs font-semibold mb-1">
                    Choose containers for <span className="font-mono">{selectedLabelUid}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({length:pendingMaxCtn},(_,i)=>i+1).map((n)=>(
                      <button key={n} type="button" onClick={()=>toggleContainer(n)} className={cls('px-3 py-1 rounded border text-sm',pendingContainers.includes(n)?'bg-indigo-600 text-white border-indigo-600':'bg-white')}>
                        {n}
                      </button>
                    ))}
                    <button type="button" className="px-3 py-1 rounded border text-sm" onClick={()=>setPendingContainers(Array.from({length:pendingMaxCtn},(_,i)=>i+1))}>All</button>
                    <button type="button" className="px-3 py-1 rounded border text-sm" onClick={()=>setPendingContainers([])}>None</button>
                    <div className="text-xs text-gray-600 self-center">Picked: {pendingContainers.length} / {pendingMaxCtn}</div>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button className="inline-flex items-center gap-2 px-4 py-2 rounded border" onClick={addLabelByUid} disabled={!selectedLabelUid||!scanLoc}>
                  <QrCode className="w-4 h-4" /> Add Label
                </button>
                <button className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700" onClick={handleOpenEsign} disabled={saving}>
                  <Save className="w-4 h-4" /> {saving?'Saving…':'Save &amp; E-Sign'}
                </button>
              </div>

              <div className="mt-3 overflow-auto">
                <table className="min-w-[900px] w-full border rounded">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="border p-2">Label</th>
                      <th className="border p-2">Location</th>
                      <th className="border p-2">Per Ctn Qty</th>
                      <th className="border p-2">Pick Ctn</th>
                      <th className="border p-2">Picked Qty</th>
                      <th className="border p-2">Expiry</th>
                      <th className="border p-2">Retest</th>
                      <th className="border p-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanned.map((r)=>(
                      <tr key={r.uid}>
                        <td className="border p-2 font-mono">{r.uid}</td>
                        <td className="border p-2">{r.location_code}</td>
                        <td className="border p-2">{qty3(r._per_ctn_qty)} {uom||''}</td>
                        <td className="border p-2">
                          {r._pick_containers}
                          {Array.isArray(r._pick_container_nos)&&r._pick_container_nos.length>0&&(
                            <div className="text-xs text-gray-500">ctn: {r._pick_container_nos.join(', ')}</div>
                          )}
                          <div className="text-xs text-gray-500">of {r._count_containers_total} avail</div>
                        </td>
                        <td className="border p-2">{qty3(r._pick_qty)} {uom||''}</td>
                        <td className="border p-2">{r.exp_date?fmtDT(r.exp_date):'-'}</td>
                        <td className="border p-2">{r.next_inspection_date?fmtDT(r.next_inspection_date):'-'}</td>
                        <td className="border p-2">
                          <button className="inline-flex items-center gap-1 px-2 py-1 rounded border text-sm" onClick={()=>setScanned((prev)=>{const next=prev.filter((x)=>x.uid!==r.uid);recomputeTotals(next);return next;})}>
                            <X className="w-4 h-4" /> Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                    {scanned.length===0&&(
                      <tr>
                        <td colSpan={8} className="text-center p-3 text-gray-500">No labels picked yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab==='preview'&&(
        <div className="space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            Preview is read-only and intended for reviewing picked groups, exported summaries, and picking sheet details.
          </div>

          <div className="flex items-center gap-2">
            <Search className="w-4 h-4" />
            <input className="border rounded px-3 py-2 w-full" placeholder="Search by DAEC Serial / APOA / PO" value={q} onChange={(e)=>setQ(e.target.value)} onKeyDown={(e)=>e.key==='Enter'&&loadPreview()} />
            <button className="border rounded px-3 py-2 text-sm" onClick={loadPreview} disabled={loadingPrev}>{loadingPrev?'Loading…':'Search'}</button>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[1050px] w-full border rounded">
              <thead className="bg-gray-50">
                <tr>
                  <th className="border p-2">DAEC</th>
                  <th className="border p-2">APOA</th>
                  <th className="border p-2">PO</th>
                  <th className="border p-2">Req. Qty (SUM)</th>
                  <th className="border p-2">Picked (SUM)</th>
                  <th className="border p-2 w-64">Actions</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((g)=>{
                  const key=`${g.serial_code}|${g.apoa_no}|${g.po_code||''}`;
                  const isOpen=expanded.has(key);
                  const lines=linesByGroup.get(key)||[];
                  const matSummary=matSummaryByGroup.get(key)||[];
                  const overGroup=(g.is_over_picked===true)||(num(g.picked_sum)>num(g.required_sum)+QTY_EPS);
                  return (
                    <React.Fragment key={key}>
                      <tr>
                        <td className="border p-2 font-mono">{g.serial_code}</td>
                        <td className="border p-2">{g.apoa_no}</td>
                        <td className="border p-2">{g.po_code||'—'}</td>
                        <td className="border p-2">{qty3(g.required_sum)}</td>
                        <td className="border p-2">
                          <div className="flex items-center justify-end gap-2">
                            <span>{qty3(g.picked_sum)}</span>
                            {overGroup&&(
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-rose-50 text-rose-700 border border-rose-200">
                                Over-picked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="border p-2">
                          <div className="flex items-center gap-3 flex-wrap">
                            <button className="inline-flex items-center gap-1 text-indigo-700 hover:underline" onClick={()=>toggleExpand(g)} title={isOpen?'Hide details':'Show details'}>
                              {loadingLinesKey===key?(
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ):(
                                <ChevronsRight className={cls('w-4 h-4 transition-transform',isOpen&&'rotate-90')} />
                              )}
                              <span className="text-xs">{isOpen?'Hide':'Details'}</span>
                            </button>
                            <button className="inline-flex items-center gap-1 text-slate-800 hover:underline" onClick={()=>exportPickingSheetPdf(g)}>
                              <FileText className="w-4 h-4" /> Picking Sheet
                            </button>
                            <button className="inline-flex items-center gap-1 text-slate-800 hover:underline" onClick={()=>exportSummaryPdf(g)}>
                              <FileText className="w-4 h-4" /> Summary
                            </button>
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Printer className="w-4 h-4" /> Print via PDF
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen&&(
                        <tr>
                          <td colSpan={6} className="border-l border-r border-b bg-gray-50 p-0">
                            <div className="p-3 space-y-3">
                              <div>
                                <div className="text-xs font-semibold mb-2">(Required vs Picked)</div>
                                <div className="overflow-auto">
                                  <table className="min-w-[600px] w-full text-sm border rounded bg-white">
                                    <thead>
                                      <tr>
                                        <th className="border p-2 text-left">Material</th>
                                        <th className="border p-2 text-right">Required</th>
                                        <th className="border p-2 text-right">Picked</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {matSummary.length?matSummary.map((m)=>(
                                        <tr key={m.material_code} className={m.isOver?'bg-rose-50':''}>
                                          <td className="border p-2">{m.material_code}</td>
                                          <td className="border p-2 text-right">{qty3(m.required)}</td>
                                          <td className="border p-2 text-right">
                                            <span className="inline-flex items-center gap-2 justify-end">
                                              <span>{qty3(m.handled)}</span>
                                              {m.isOver&&(
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-rose-100 text-rose-800 border border-rose-300">
                                                  Over-picked
                                                </span>
                                              )}
                                            </span>
                                          </td>
                                        </tr>
                                      )):(
                                        <tr>
                                          <td colSpan={3} className="border p-3 text-center text-gray-500">No materials.</td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              <div>
                                <div className="text-xs font-semibold mb-2">Picked Labels (for reference)</div>
                                <div className="overflow-auto">
                                  <table className="min-w-[820px] w-full text-sm border rounded bg-white">
                                    <thead>
                                      <tr>
                                        <th className="border p-2 text-left">Label UID</th>
                                        <th className="border p-2 text-left">Location</th>
                                        <th className="border p-2 text-right">Picked Qty</th>
                                        <th className="border p-2 text-left">Expiry</th>
                                        <th className="border p-2 text-left">Retest</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {lines.length?lines.map((ln)=>(
                                        <tr key={ln.id??`${ln.label_uid}-${ln.location_code}`}>
                                          <td className="border p-2 font-mono text-xs">{ln.label_uid}</td>
                                          <td className="border p-2">{ln.location_code}</td>
                                          <td className="border p-2 text-right">{qty3(ln._physical_qty)}</td>
                                          <td className="border p-2">{fmtD(ln.exp_date)}</td>
                                          <td className="border p-2">{fmtD(ln.next_inspection_date)}</td>
                                        </tr>
                                      )):(
                                        <tr>
                                          <td colSpan={5} className="border p-3 text-center text-gray-500">No lines.</td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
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
                    <td colSpan={6} className="text-center p-4 text-gray-500">No picks yet</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab==='history'&&(
        <div className="space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            History is read-only and intended for QA, review, and downstream BI visibility.
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <div className="flex items-center gap-2 flex-1">
              <Search className="w-4 h-4" />
              <input
                className="border rounded px-3 py-2 w-full"
                placeholder="Search DAEC / APOA / PO / EBR / Material / Label / Signer"
                value={historyQ}
                onChange={(e)=>setHistoryQ(e.target.value)}
                onKeyDown={(e)=>e.key==='Enter'&&loadHistory()}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-600">Event</span>
              <select
                className="border rounded px-2 py-1 text-xs"
                value={historyFilterEvent}
                onChange={(e)=>setHistoryFilterEvent(e.target.value)}
              >
                <option value="ALL">All</option>
                <option value="PICKING_E_SIGN">Picking E-Sign</option>
              </select>
              <button
                className="border rounded px-3 py-1.5 text-xs"
                onClick={loadHistory}
                disabled={historyLoading}
              >
                {historyLoading?'Loading…':'Apply'}
              </button>
            </div>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[1200px] w-full border rounded text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="border p-2 text-left">Date/Time</th>
                  <th className="border p-2 text-left">DAEC</th>
                  <th className="border p-2 text-left">APOA</th>
                  <th className="border p-2 text-left">PO</th>
                  <th className="border p-2 text-left">EBR</th>
                  <th className="border p-2 text-left">Material</th>
                  <th className="border p-2 text-left">Batch</th>
                  <th className="border p-2 text-right">Required</th>
                  <th className="border p-2 text-right">Picked</th>
                  <th className="border p-2 text-left">Location</th>
                  <th className="border p-2 text-left">Label UID(s)</th>
                  <th className="border p-2 text-left">Signed By</th>
                  <th className="border p-2 text-left">Initials</th>
                  <th className="border p-2 text-left">Remark</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((r)=>(
                  <tr key={r.id||`${r.serial_code}-${r.apoa_no}-${r.po_code}-${r.event_ts}`}>
                    <td className="border p-2 whitespace-nowrap">{fmtDT(r.event_ts||r.created_at)}</td>
                    <td className="border p-2 font-mono">{r.serial_code}</td>
                    <td className="border p-2">{r.apoa_no}</td>
                    <td className="border p-2">{r.po_code||'—'}</td>
                    <td className="border p-2">{r.ebr_no||'—'}</td>
                    <td className="border p-2">{r.material_code||'—'}</td>
                    <td className="border p-2">{r.item_batch_no||'—'}</td>
                    <td className="border p-2 text-right">{qty3(r.required_qty)}</td>
                    <td className="border p-2 text-right">{qty3(r.picked_qty)}</td>
                    <td className="border p-2">{r.location_code||'—'}</td>
                    <td className="border p-2">
                      {(()=>{
                        const labelText=r.label_uids_text
                          ?r.label_uids_text
                          :Array.isArray(r.label_uids)
                            ?r.label_uids.join(', ')
                            :(r.label_uid||'');

                        if(!labelText) return '—';

                        return (
                          <details className="group">
                            <summary className="list-none flex items-center gap-1 cursor-pointer">
                              <span className="truncate max-w-[180px]" title={labelText}>
                                {labelText}
                              </span>
                              <span className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 group-open:bg-indigo-50 group-open:border-indigo-300">
                                <span className="mr-0.5">🔍</span>
                                <span>View</span>
                              </span>
                            </summary>
                            <div className="mt-1 p-1.5 rounded bg-slate-50 border border-slate-200 text-[10px] leading-snug break-all">
                              {labelText}
                            </div>
                          </details>
                        );
                      })()}
                    </td>
                    <td className="border p-2">
                      {r.signed_by_name||r.signed_by_email||'—'}
                    </td>
                    <td className="border p-2">{r.initials||'—'}</td>
                    <td className="border p-2 max-w-xs truncate" title={r.remark||''}>{r.remark||'—'}</td>
                  </tr>
                ))}
                {historyRows.length===0&&!historyLoading&&(
                  <tr>
                    <td colSpan={14} className="border p-4 text-center text-gray-500">No e-sign history yet.</td>
                  </tr>
                )}
                {historyLoading&&(
                  <tr>
                    <td colSpan={14} className="border p-4 text-center text-gray-500">Loading…</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="text-[11px] text-gray-500">
            History is sourced from <code>{PICK_HISTORY_VIEW}</code> for QA review and analytics.
          </div>
        </div>
      )}

      {esignOpen&&(
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl max-w-xl w-full mx-4 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <div className="font-semibold text-sm">GMP E-Sign – Dispensing Material Picking</div>
              </div>
              <button onClick={handleCancelEsign} className="p-1 rounded hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border rounded-md p-2 mb-3 bg-gray-50">
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                <div>DAEC: <b>{selectedSerial||'—'}</b></div>
                <div>APOA: <b>{selectedApoa||'—'}</b></div>
                <div>PO: <b>{selectedPo||'—'}</b></div>
                <div>EBR No.: <b>{ebrNo||'—'}</b></div>
                <div>Material: <b>{selectedRow?.material_code||'—'}</b></div>
                <div>Batch: <b>{selectedBatch||'—'}</b></div>
                <div>Required Qty: <b>{qty3(effectiveRequiredQty)} {uom||''}</b></div>
                <div>Picked Qty: <b>{qty3(totQty)} {uom||''}</b></div>
                <div className="col-span-2">
                  Location: <b>{scanLoc||'—'}</b> (Suggested: <b>{suggestedLoc||'—'}</b>)
                </div>
                <div className="col-span-2">
                  Label UID(s): <b>{scanned.length?scanned.map((s)=>s.uid).join(', '):'—'}</b>
                </div>
              </div>
            </div>

            <div className="border rounded-md p-2 mb-3 bg-white">
              <div className="text-[11px] mb-1 text-gray-700 font-semibold">Sign-off</div>
              <div className="grid grid-cols-2 gap-2 text-[11px] mb-2">
                <div>
                  Picked By:<br />
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 inline-block mt-0.5">
                    {myName||email}
                  </span>
                </div>
                <div>
                  Verified By:<br />
                  <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 inline-block mt-0.5">
                    {verifiedByName||verifiedByEmail||'—'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <label className="text-[11px]">
                  Initials / Full Name (as per training)
                  <input
                    className="mt-1 border rounded px-2 py-1 w-full text-xs"
                    placeholder="Type your initials here"
                    value={esignInitials}
                    onChange={(e)=>setEsignInitials(e.target.value)}
                  />
                </label>
                <label className="text-[11px]">
                  Remark (optional)
                  <textarea
                    className="mt-1 border rounded px-2 py-1 w-full text-xs resize-none"
                    rows={2}
                    placeholder="e.g. Picked as per FEFO, labels verified with QA"
                    value={esignRemark}
                    onChange={(e)=>setEsignRemark(e.target.value)}
                  />
                </label>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-gray-500 gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  <span>This e-sign will be stored in the Dispensing Material Picking audit trail.</span>
                </div>
                <div className="flex gap-2">
                  <button className="px-3 py-1 rounded border text-xs" onClick={handleCancelEsign}>Cancel</button>
                  <button
                    className="px-3 py-1 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-700"
                    onClick={handleConfirmEsign}
                  >
                    Sign &amp; Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
