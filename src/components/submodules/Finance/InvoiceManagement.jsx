// src/components/submodules/Procurement/InvoiceManagement.jsx
// PO Draft Builder (stored in invoices + invoice_lines)
// Purpose:
// 1) Build a PO Draft from BOM products + direct materials (preview + inline edits)
// 2) Save PO Draft (creates/updates an "invoice" record, but UI calls it PO Draft)
// 3) Convert PO Draft → Purchase Order via RPC create_po_from_invoice
//
// NOTE: Database naming stays as-is (invoices/invoice_lines) to match your schema.
// UI naming is standardized to avoid confusion: "PO Draft" (INV no) → "PO" (PO no).

import React,{useEffect,useMemo,useRef,useState}from"react";
import{useNavigate}from"react-router-dom";
import toast from"react-hot-toast";
import{
  ClipboardCheck,
  Mail,
  Plus,
  Save,
  Trash2,
  ShieldAlert,
  Link as LinkIcon,
  CheckCircle2,
  UserPlus,
  Edit2,
  X,
  Search,
  RefreshCw,
  EyeOff,
  UserCircle2,
  Building2,
  Boxes,
  PackageOpen,
  Filter,
  ChevronRight,
  Landmark,
  ChevronDown,
  ChevronUp,
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import Button from"../../ui/button";
import{Card}from"../../ui/card";
import Input from"../../ui/input";
import Label from"../../ui/label";
import{Skeleton}from"../../ui/skeleton";
import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* ---------- constants & small utils ---------- */
const COMPANY_CODE="MFI";
const FY_CODE="25";
const FIXED_INV="INV"; // DB doc series used for PO Draft numbers
const CURRENCIES=["INR","USD","EUR","GBP","AED","JPY"];

const money3=(n)=>
  Number(n||0).toLocaleString(undefined,{
    minimumFractionDigits:3,
    maximumFractionDigits:3,
  });

const money6=(n)=>
  Number(n||0).toLocaleString(undefined,{
    minimumFractionDigits:6,
    maximumFractionDigits:6,
  });

const pad5=(n)=>String(n).padStart(5,"0");
const parseSeq=(docNo)=>{
  if(!docNo||typeof docNo!=="string") return null;
  const parts=docNo.split("/");
  if(parts.length!==4) return null;
  const seq=parseInt(parts[3],10);
  return Number.isFinite(seq)?seq:null;
};
const formatDraftNo=(company,fy,seq)=>`${company}/${fy}/${FIXED_INV}/${pad5(seq)}`;

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid=(s)=>typeof s==="string"&&UUID_RE.test(s);

/* tiny chips */
const Chip=({color="blue",children,className=""})=>{
  const palette={
    blue:"border-blue-200 text-blue-700 shadow-[0_0_0_1px_rgba(59,130,246,0.05)]",
    gray:"border-gray-200 text-gray-700 shadow-[0_0_0_1px_rgba(0,0,0,0.03)]",
    green:"border-emerald-200 text-emerald-700 shadow-[0_0_0_1px_rgba(16,185,129,0.08)]",
    amber:"border-amber-200 text-amber-700 shadow-[0_0_0_1px_rgba(245,158,11,0.10)]",
    red:"border-rose-200 text-rose-700 shadow-[0_0_0_1px_rgba(244,63,94,0.10)]",
    indigo:"border-indigo-200 text-indigo-700 shadow-[0_0_0_1px_rgba(99,102,241,0.08)]",
    violet:"border-violet-200 text-violet-700 shadow-[0_0_0_1px_rgba(139,92,246,0.08)]",
  }[color];
  return(
    <span className={`inline-flex items-center gap-1 rounded-full border bg-white px-2 py-[2px] text-[11px] font-medium ${palette} ${className}`}>
      {children}
    </span>
  );
};

/* Mobile Responsive Table Wrapper */
const ResponsiveTable=({children,className=""})=>(
  <div className={`w-full overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 ${className}`}>
    <div className="min-w-[640px] md:min-w-0 md:w-full">
      {children}
    </div>
  </div>
);

/* Mobile Collapsible Section */
const CollapsibleSection=({title,icon:Icon,children,defaultOpen=true})=>{
  const[isOpen,setIsOpen]=useState(defaultOpen);
  return(
    <div className="border rounded-lg overflow-hidden">
      <button
        onClick={()=>setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        type="button"
      >
        <div className="flex items-center gap-2">
          {Icon?<Icon className="w-4 h-4 text-blue-600"/>:null}
          <span className="font-medium text-sm">{title}</span>
        </div>
        {isOpen?<ChevronUp className="w-4 h-4"/>:<ChevronDown className="w-4 h-4"/>}
      </button>
      {isOpen?<div className="p-3">{children}</div>:null}
    </div>
  );
};

/* =======================================================
   Component
======================================================= */
export default function InvoiceManagement(){
  const nav=useNavigate();

  // After RPC conversion
  const[poCreated,setPoCreated]=useState(null); // {po_id,po_no}

  useEffect(()=>{
    // eslint-disable-next-line no-console
    console.info("[Procurement] PO Draft Builder mounted");
  },[]);

  /* Current user (for created_by + name in header) */
  const[me,setMe]=useState({id:null,fullName:""});

  const getUserContext=async()=>{
    const{data:u}=await supabase.auth.getUser();
    const uid=u?.user?.id||null;
    const md=u?.user?.user_metadata||{};
    const first=(md.first_name||md.firstName||"").trim();
    const last=(md.last_name||md.lastName||"").trim();
    const email=u?.user?.email||"";
    if(uid){
      try{
        await supabase
          .from("profiles")
          .upsert({id:uid,first_name:first,last_name:last,email},{onConflict:"id"});
      }catch(e){
        if(e?.name!=="AbortError"){
          // eslint-disable-next-line no-console
          console.warn("[auth] profile upsert failed",e);
        }
      }
    }
    const fullName=first||last?`${first} ${last}`.trim():email||uid||"";
    return{uid,fullName};
  };

  /* Masters */
  const[vendors,setVendors]=useState([]);
  const[products,setProducts]=useState([]);
  const[materials,setMaterials]=useState([]);
  const[matVendorMap,setMatVendorMap]=useState(new Map()); // material_id -> Set(vendor_id)

  /* Editor visibility & mode */
  const[editorOpen,setEditorOpen]=useState(false); // hidden by default
  const openNewDraft=()=>{
    resetEditor();
    setPoCreated(null);
    setEditorOpen(true);
  };
  const closeEditor=()=>{
    setEditorOpen(false);
  };

  /* Editor selections */
  const[vendorId,setVendorId]=useState("");
  const[selected,setSelected]=useState([]); // [{product_id,sku,qty}]
  const[manualLines,setManualLines]=useState([]); // [{material_id,unit,rate,qty}]

  /* Preview & state (INR-native) */
  const[previewRows,setPreviewRows]=useState([]); // [{material_id,material_code,material_name,unit,total_qty,rate,total_cost,include}]
  const[draftNo,setDraftNo]=useState(""); // UI label: PO Draft No (stored in invoices.invoice_no)
  const[lastKnown,setLastKnown]=useState("MFI/25/INV/00000");
  const[savedDraftId,setSavedDraftId]=useState(null); // invoices.id
  const[loading,setLoading]=useState(false);

  /* Guards for single-flight actions */
  const[saving,setSaving]=useState(false);
  const[creatingPO,setCreatingPO]=useState(false);

  /* Currency/FX display */
  const[currency,setCurrency]=useState("INR");
  const[asOf,setAsOf]=useState(()=>new Date().toISOString().slice(0,10));
  const[fxRate,setFxRate]=useState(1);
  const[fxLoading,setFxLoading]=useState(false);

  /* New vendor (modal) */
  const[showNewVendor,setShowNewVendor]=useState(false);
  const[newVendor,setNewVendor]=useState({name:"",email:"",phone:"",code:""});

  /* Vendor gating for header */
  const[allowedVendorIds,setAllowedVendorIds]=useState(new Set());
  const[showAllVendors,setShowAllVendors]=useState(false);
  const[loadingAllowed,setLoadingAllowed]=useState(false);

  /* Per-row editor state */
  const[editingRowId,setEditingRowId]=useState(null);
  const[rowVendorId,setRowVendorId]=useState("");
  const[rowShowAll,setRowShowAll]=useState(false);

  /* Find / Edit panel state + filters */
  const[showFinder,setShowFinder]=useState(true);
  const[listLoading,setListLoading]=useState(false);
  const[draftSearch,setDraftSearch]=useState("");
  const[draftStatus,setDraftStatus]=useState(""); // Verified/Draft/Cancelled
  const[draftVendorFilter,setDraftVendorFilter]=useState(""); // vendor name
  const[draftList,setDraftList]=useState([]); // [{id,draft_no,vendor_name,total,status,created_by_name,created_at}]

  /* Quick Edit palette */
  const[quickOpen,setQuickOpen]=useState(false);
  const[quickVendor,setQuickVendor]=useState("");
  const[quickDraft,setQuickDraft]=useState("");

  /* ---------- bootstrap ---------- */
  useEffect(()=>{
    (async()=>{
      try{
        const{uid,fullName}=await getUserContext();
        setMe({id:uid,fullName});
        await Promise.all([loadMasters(),loadDraftList()]);
      }catch(e){
        // eslint-disable-next-line no-console
        console.warn("user/profile bootstrap failed",e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  /* ---------- Load masters ---------- */
  const loadMasters=async()=>{
    setLoading(true);
    try{
      const[v,p,m,mv]=await Promise.all([
        supabase.from("vendors").select("id,name,email,phone,status,code").order("name"),
        supabase.from("products").select("id,sku,name,status").order("sku"),
        supabase.from("materials").select("id,code,name,unit,rate,status").order("code"),
        supabase.from("material_vendors").select("material_id,vendor_id"),
      ]);
      if(v.error) throw v.error;
      if(p.error) throw p.error;
      if(m.error) throw m.error;
      if(mv.error) throw mv.error;

      setVendors(v.data||[]);
      setProducts(p.data||[]);
      setMaterials(m.data||[]);

      const map=new Map();
      (mv.data||[]).forEach((r)=>{
        if(!map.has(r.material_id)) map.set(r.material_id,new Set());
        map.get(r.material_id).add(r.vendor_id);
      });
      setMatVendorMap(map);
    }catch(e){
      // eslint-disable-next-line no-console
      console.error(e);
      toast.error("Failed to load masters");
    }finally{
      setLoading(false);
    }
  };

  /* ---------- FX handling ---------- */
  const refreshFx=async()=>{
    if(currency==="INR"){
      setFxRate(1);
      return;
    }
    setFxLoading(true);
    try{
      const{data,error}=await supabase.rpc("get_fx_rate",{p_currency:currency,p_on:asOf});
      if(error) throw error;
      const rate=
        typeof data==="number"
          ? data
          : Number(Array.isArray(data)?(data?.[0]?.get_fx_rate??data?.[0]):data?.get_fx_rate);
      if(!rate||!isFinite(rate)) throw new Error("No FX rate available");
      setFxRate(rate);
      toast.success(`FX ${currency}→INR = ${rate.toFixed(6)}`);
    }catch(e){
      setFxRate(1);
      toast.error(`FX load failed: ${e?.message||e}`);
    }finally{
      setFxLoading(false);
    }
  };
  useEffect(()=>{
    refreshFx();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[currency,asOf]);

  const inDisplay=(amountInInr)=>currency==="INR"?amountInInr:Number(amountInInr||0)/Number(fxRate||1);

  /* ---------- Find / Edit: load list (with creator names) ---------- */
  const loadDraftList=async()=>{
    setListLoading(true);
    try{
      let q=supabase
        .from("invoices")
        .select("id,invoice_no,total,status,created_at,created_by,vendor_id,vendor:vendors(name),vendor_snapshot")
        .order("created_at",{ascending:false});

      if(draftSearch?.trim()) q=q.ilike("invoice_no",`%${draftSearch.trim()}%`);
      if(draftStatus) q=q.eq("status",draftStatus);

      if(draftVendorFilter?.trim()){
        const name=draftVendorFilter.trim().toLowerCase();
        const match=vendors.find((v)=>(v.name||"").toLowerCase()===name);
        if(match) q=q.eq("vendor_id",match.id);
      }

      const{data,error}=await q;
      if(error) throw error;

      const rows=data||[];
      const uids=[...new Set(rows.map((r)=>r.created_by).filter(Boolean))];

      const namesById=new Map();
      if(uids.length>0){
        const{data:profs,error:pe}=await supabase
          .from("profiles")
          .select("id,first_name,last_name,email")
          .in("id",uids);
        if(pe){
          // eslint-disable-next-line no-console
          console.warn("profiles select failed",pe);
        }
        (profs||[]).forEach((p)=>{
          const fn=(p.first_name||"").trim();
          const ln=(p.last_name||"").trim();
          const nm=fn||ln?`${fn} ${ln}`.trim():p.email||p.id;
          namesById.set(p.id,nm);
        });
      }

      const hydrated=rows.map((r)=>{
        const dNo=r.invoice_no||`DRAFT-${String(r.id).slice(0,8).toUpperCase()}`;
        const vendorName=r.vendor?.name||r.vendor_snapshot?.name||"(unknown vendor)";
        return{
          id:r.id,
          draft_no:dNo,
          total:r.total??0,
          status:r.status||"Verified",
          created_by_name:namesById.get(r.created_by)||"—",
          vendor_name:vendorName,
          created_at:r.created_at,
        };
      });

      setDraftList(hydrated);
    }catch(e){
      // eslint-disable-next-line no-console
      console.error("loadDraftList",e);
      toast.error("Failed to load PO drafts");
    }finally{
      setListLoading(false);
    }
  };

  /* ---------- Product & manual lines ---------- */
  const addProduct=()=>setSelected((s)=>[...s,{product_id:"",sku:"",qty:1}]);
  const removeProduct=(idx)=>setSelected((s)=>s.filter((_,i)=>i!==idx));
  const updateProduct=(idx,patch)=>setSelected((s)=>s.map((r,i)=>(i===idx?{...r,...patch}:r)));
  const onPickProduct=(idx,prodId)=>{
    const p=products.find((x)=>x.id===prodId);
    if(!p){
      updateProduct(idx,{product_id:"",sku:""});
      return;
    }
    updateProduct(idx,{product_id:p.id,sku:p.sku});
  };

  const addManualLine=()=>setManualLines((s)=>[...s,{material_id:"",unit:"",rate:0,qty:1}]);
  const removeManualLine=(idx)=>setManualLines((s)=>s.filter((_,i)=>i!==idx));
  const updateManualLine=(idx,patch)=>setManualLines((s)=>s.map((r,i)=>(i===idx?{...r,...patch}:r)));
  const onPickManualMaterial=(idx,matId)=>{
    const m=materials.find((x)=>x.id===matId);
    if(!m){
      updateManualLine(idx,{material_id:"",unit:"",rate:0});
      return;
    }
    updateManualLine(idx,{
      material_id:m.id,
      unit:m.unit||"",
      rate:Number(m.rate||0),
    });
  };

  /* ---------- Reserve PO Draft number (UI helper) ---------- */
  const reserveDraftNumber=async()=>{
    try{
      const base=draftNo||lastKnown||`${COMPANY_CODE}/${FY_CODE}/${FIXED_INV}/00000`;
      const lastSeq=parseSeq(base);
      const nextSeq=Number.isFinite(lastSeq)?lastSeq+1:1;
      const next=formatDraftNo(COMPANY_CODE,FY_CODE,nextSeq);
      setDraftNo(next);
      setLastKnown(next);
      toast.success(`Reserved PO Draft No: ${next}`);
    }catch(e){
      // eslint-disable-next-line no-console
      console.error(e);
      toast.error("Failed to reserve draft number");
    }
  };

  /* ---------- Build preview (INR-native) ---------- */
  const generatePreview=async({silent}={silent:false})=>{
    const run=async()=>{
      if(selected.length===0&&manualLines.length===0){
        throw new Error("Add products or manual materials");
      }

      const picks=selected.filter((r)=>r.product_id&&Number(r.qty)>0);
      let bomRows=[];
      if(picks.length>0){
        const productIds=picks.map((r)=>r.product_id);
        const{data:rows,error}=await supabase
          .from("product_bom")
          .select(`product_id,material_id,qty,unit,overage_pct,
                   materials:materials!product_bom_material_fk(code,name,unit,rate),
                   product:products!product_bom_product_fk(sku,name)`)
          .in("product_id",productIds);
        if(error) throw error;

        const matMap=new Map(materials.map((m)=>[m.id,m]));
        for(const pick of picks){
          const these=(rows||[]).filter((x)=>x.product_id===pick.product_id);
          for(const r of these){
            const mat=r.materials||matMap.get(r.material_id)||{};
            const baseQty=Number(r.qty||0);
            const over=Number(r.overage_pct||0);
            const scaled=baseQty*Number(pick.qty||0);
            const reqQty=over?scaled*(1+over/100):scaled;
            bomRows.push({
              material_id:r.material_id,
              material_code:mat.code||"",
              material_name:mat.name||"",
              unit:r.unit||mat.unit||"",
              total_qty:reqQty,
              rate:Number(mat.rate||0),
            });
          }
        }
      }

      const manualExpanded=manualLines
        .filter((x)=>x.material_id&&Number(x.qty)>0)
        .map((x)=>{
          const m=materials.find((mm)=>mm.id===x.material_id);
          return{
            material_id:x.material_id,
            material_code:m?.code||"",
            material_name:m?.name||"",
            unit:x.unit||m?.unit||"",
            total_qty:Number(x.qty||0),
            rate:Number(x.rate||0),
          };
        });

      const byId=new Map();
      for(const row of [...bomRows,...manualExpanded]){
        const ex=byId.get(row.material_id);
        if(!ex) byId.set(row.material_id,{...row});
        else{
          const qty=Number(ex.total_qty||0)+Number(row.total_qty||0);
          const rate=Number(ex.rate||0)||Number(row.rate||0);
          byId.set(row.material_id,{...ex,total_qty:qty,rate});
        }
      }

      const final=[...byId.values()].map((r)=>({
        ...r,
        total_cost:Number(r.rate||0)*Number(r.total_qty||0),
        include:true,
      }));

      if(final.length===0) throw new Error("Nothing to preview");
      setPreviewRows(final);
      return true;
    };

    if(silent){
      try{
        await run();
      }catch{
        /* quiet */
      }
    }else{
      await toast.promise(run(),{
        loading:"Building preview…",
        success:"Preview ready",
        error:(e)=>e?.message||"Failed to build preview",
      });
    }
  };

  /* Auto preview */
  const autoTimer=useRef(null);
  useEffect(()=>{
    if(autoTimer.current) clearTimeout(autoTimer.current);
    if(
      selected.some((r)=>r.product_id&&Number(r.qty)>0)||
      manualLines.some((x)=>x.material_id&&Number(x.qty)>0)
    ){
      autoTimer.current=setTimeout(()=>generatePreview({silent:true}),300);
    }else{
      setPreviewRows([]);
    }
    return()=>autoTimer.current&&clearTimeout(autoTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selected,manualLines]);

  /* Inline edit helpers in preview (INR) */
  const updatePreviewQty=(id,val)=>
    setPreviewRows((rows)=>
      rows.map((r)=>
        r.material_id===id
          ? {...r,total_qty:Number(val||0),total_cost:Number(val||0)*Number(r.rate||0)}
          : r
      )
    );

  const updatePreviewRate=(id,val)=>
    setPreviewRows((rows)=>
      rows.map((r)=>
        r.material_id===id
          ? {...r,rate:Number(val||0),total_cost:Number(val||0)*Number(r.total_qty||0)}
          : r
      )
    );

  const setInclude=(material_id,checked)=>
    setPreviewRows((rows)=>rows.map((r)=>r.material_id===material_id?{...r,include:checked}:r));

  const includedRows=useMemo(()=>previewRows.filter((r)=>r.include),[previewRows]);

  const previewSubtotal=useMemo(
    ()=>includedRows.reduce((s,r)=>s+Number(r.total_cost||0),0),
    [includedRows]
  );

  const displaySubtotal=useMemo(
    ()=>inDisplay(previewSubtotal),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [previewSubtotal,currency,fxRate]
  );

  /* Alignment helpers */
  const isAlignedMaterialVendor=(matId,vId)=>{
    const set=matVendorMap.get(matId);
    return !!(set&&set.has(vId));
  };

  const missingAlignment=useMemo(()=>{
    if(!vendorId) return [];
    return includedRows.filter((r)=>!isAlignedMaterialVendor(r.material_id,vendorId));
  },[includedRows,vendorId,matVendorMap]);

  const refreshAlignments=async()=>
    toast.promise(
      (async()=>{
        const{data,error}=await supabase.from("material_vendors").select("material_id,vendor_id");
        if(error) throw error;
        const map=new Map();
        (data||[]).forEach((r)=>{
          if(!map.has(r.material_id)) map.set(r.material_id,new Set());
          map.get(r.material_id).add(r.vendor_id);
        });
        setMatVendorMap(map);
      })(),
      {
        loading:"Refreshing alignments…",
        success:"Alignments refreshed",
        error:"Failed to refresh alignments",
      }
    );

  /* Allowed vendors for current selection */
  const hasScope=useMemo(
    ()=>selected.some((r)=>r.product_id&&Number(r.qty)>0)||
      manualLines.some((x)=>x.material_id&&Number(x.qty)>0)||
      includedRows.length>0,
    [selected,manualLines,includedRows]
  );

  const getSelectedMaterialIds=async()=>{
    const manualIds=manualLines
      .filter((x)=>x.material_id&&Number(x.qty)>0)
      .map((x)=>x.material_id);

    const fromPreview=includedRows.map((r)=>r.material_id);

    const picks=selected.filter((r)=>r.product_id&&Number(r.qty)>0);
    if(picks.length===0) return [...new Set([...manualIds,...fromPreview])];

    const prodIds=picks.map((r)=>r.product_id);
    const{data,error}=await supabase.from("product_bom").select("material_id,product_id").in("product_id",prodIds);
    if(error){
      // eslint-disable-next-line no-console
      console.error(error);
      return [...new Set([...manualIds,...fromPreview])];
    }
    const bomIds=(data||[]).map((r)=>r.material_id);
    return [...new Set([...manualIds,...fromPreview,...bomIds])];
  };

  useEffect(()=>{
    (async()=>{
      try{
        setLoadingAllowed(true);
        const matIds=await getSelectedMaterialIds();
        if(matIds.length===0){
          setAllowedVendorIds(new Set());
          if(vendorId) setVendorId("");
          setLoadingAllowed(false);
          return;
        }
        const{data,error}=await supabase
          .from("material_vendors")
          .select("material_id,vendor_id")
          .in("material_id",matIds);
        if(error) throw error;

        const counts=new Map();
        for(const r of data||[]){
          counts.set(r.vendor_id,(counts.get(r.vendor_id)||0)+1);
        }
        const allow=new Set(
          [...counts.entries()]
            .filter(([,c])=>c>=matIds.length)
            .map(([vid])=>vid)
        );
        setAllowedVendorIds(allow);
        if(vendorId&&!allow.has(vendorId)) setVendorId("");
        if(allow.size===0&&hasScope) setShowAllVendors(true);
      }catch(e){
        // eslint-disable-next-line no-console
        console.error(e);
        toast.error("Failed to compute aligned vendors");
      }finally{
        setLoadingAllowed(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selected,manualLines,materials,hasScope,includedRows.length]);

  /* Per-row editor open/save */
  const openRowEditor=(row)=>{
    setEditingRowId(row.material_id);
    const alignedSet=matVendorMap.get(row.material_id)||new Set();
    const alignedCount=alignedSet.size||0;
    setRowShowAll(alignedCount===0);
    if(vendorId&&alignedSet.has(vendorId)) setRowVendorId(vendorId);
    else if(alignedCount===1) setRowVendorId([...alignedSet][0]);
    else setRowVendorId("");
  };

  const saveRowAlignment=async({setAsDraftVendor=false}={})=>{
    if(!editingRowId){
      toast.error("Open a row to edit alignment");
      return;
    }
    if(!rowVendorId){
      toast.error("Choose a vendor");
      return;
    }

    return toast.promise(
      (async()=>{
        const payload={material_id:editingRowId,vendor_id:rowVendorId};
        const{error}=await supabase
          .from("material_vendors")
          .upsert([payload],{onConflict:"material_id,vendor_id"});
        if(error) throw error;
        if(setAsDraftVendor) setVendorId(rowVendorId);
        await refreshAlignments();
        setEditingRowId(null);
      })(),
      {
        loading:"Saving…",
        success:setAsDraftVendor?"Aligned & set as PO Draft vendor":"Alignment saved",
        error:"Failed to save alignment",
      }
    );
  };

  /* Ensure header vendor aligned to included rows */
  const ensureAlignedForSave=async()=>{
    if(!vendorId) throw new Error("Select vendor");
    const need=includedRows.filter((r)=>!isAlignedMaterialVendor(r.material_id,vendorId));
    if(need.length===0) return false;
    const inserts=need.map((r)=>({material_id:r.material_id,vendor_id:vendorId}));
    const{error}=await supabase
      .from("material_vendors")
      .upsert(inserts,{onConflict:"material_id,vendor_id",returning:"minimal"});
    if(error) throw new Error("Auto-align failed: "+(error.message||error));
    await refreshAlignments();
    return true;
  };

  /* ---------- Save PO Draft (header + lines) — INR-native ---------- */
  const saveDraft=async()=>{
    if(saving) return savedDraftId||null;
    setSaving(true);

    const run=async()=>{
      if(!vendorId) throw new Error("Select vendor");
      if(includedRows.length===0) throw new Error("Include at least one material");
      if(missingAlignment.length>0) await ensureAlignedForSave();

      // Allocate or reuse Draft No (stored in invoices.invoice_no)
      let dNo=draftNo;
      if(!dNo){
        const{data,error}=await supabase.rpc("allocate_invoice_no",{
          in_company_code:COMPANY_CODE,
          in_fy_code:FY_CODE,
        });
        if(error) throw error;
        dNo=data;
        setDraftNo(data);
      }

      const{data:uNow}=await supabase.auth.getUser();
      const uidNow=uNow?.user?.id||me.id||null;

      // vendor snapshot
      const vend=await supabase
        .from("vendors")
        .select("id,name,email,phone")
        .eq("id",vendorId)
        .maybeSingle();
      if(vend.error) throw vend.error;
      if(!vend.data) throw new Error("Vendor not found");
      const snapshot={id:vend.data.id,name:vend.data.name,email:vend.data.email,phone:vend.data.phone};

      let draftId=null;

      if(savedDraftId){
        const{data:curRow,error:curErr}=await supabase
          .from("invoices")
          .select("created_by")
          .eq("id",savedDraftId)
          .single();
        if(curErr) throw curErr;
        draftId=savedDraftId;

        const hdrPayload={
          invoice_no:dNo,
          company_code:COMPANY_CODE,
          fy_code:FY_CODE,
          vendor_id:vendorId,
          vendor_snapshot:snapshot,
          status:"Verified",
          ...(curRow?.created_by?{}:{created_by:uidNow}),
        };
        const hdr=await supabase.from("invoices").update(hdrPayload).eq("id",draftId);
        if(hdr.error) throw hdr.error;
      }else{
        const ins=await supabase
          .from("invoices")
          .insert(
            [{
              invoice_no:dNo,
              company_code:COMPANY_CODE,
              fy_code:FY_CODE,
              vendor_id:vendorId,
              vendor_snapshot:snapshot,
              status:"Verified",
              tax:0,
              total:0,
              created_by:uidNow,
            }],
            {returning:"minimal"}
          );
        if(ins.error) throw ins.error;

        const got=await supabase.from("invoices").select("id").eq("invoice_no",dNo).single();
        if(got.error) throw got.error;
        draftId=got.data.id;
      }

      // lines: delete then insert
      const del=await supabase.from("invoice_lines").delete().eq("invoice_id",draftId);
      if(del.error) throw del.error;

      const lines=includedRows.map((r,idx)=>({
        invoice_id:draftId,
        line_no:idx+1,
        material_id:r.material_id,
        description:r.material_name,
        unit:r.unit,
        qty:r.total_qty,
        rate:r.rate,
        amount:r.total_cost,
      }));
      if(lines.length>0){
        const insl=await supabase.from("invoice_lines").insert(lines);
        if(insl.error) throw insl.error;
      }

      const upd=await supabase
        .from("invoices")
        .update({tax:0,total:previewSubtotal})
        .eq("id",draftId);
      if(upd.error) throw upd.error;

      setSavedDraftId(draftId);
      await loadDraftList();
      return{draftId,dNo};
    };

    const p=run();
    toast.promise(
      p,
      {
        loading:"Saving PO Draft…",
        success:(r)=>`PO Draft ${r?.dNo||draftNo||"(allocated)"} saved`,
        error:(e)=>e?.message||"Failed to save PO Draft",
      },
      {id:"save-po-draft"}
    );

    try{
      const res=await p;
      return res?.draftId||null;
    }finally{
      setSaving(false);
    }
  };

  /* ---------- Edit/Delete/Quick Edit ---------- */
  const editDraft=async(draftId)=>
    toast.promise(
      (async()=>{
        if(!isUuid(draftId)) throw new Error("Invalid draft id");

        const{data:hdr,error:he}=await supabase
          .from("invoices")
          .select("id,invoice_no,vendor_id,vendor_snapshot,status,total,created_at")
          .eq("id",draftId)
          .single();
        if(he) throw he;

        const{data:lines,error:le}=await supabase
          .from("invoice_lines")
          .select("material_id,description,unit,qty,rate,amount,material:materials(code,name)")
          .eq("invoice_id",draftId)
          .order("line_no",{ascending:true});
        if(le) throw le;

        const rows=(lines||[]).map((r)=>({
          material_id:r.material_id,
          material_code:r.material?.code||"",
          material_name:r.description||r.material?.name||"",
          unit:r.unit||"",
          total_qty:Number(r.qty||0),
          rate:Number(r.rate||0),
          total_cost:Number(r.amount||0),
          include:true,
        }));

        setVendorId(hdr.vendor_id||"");
        setDraftNo(hdr.invoice_no||"");
        setSavedDraftId(hdr.id);
        setSelected([]);
        setManualLines([]);
        setPreviewRows(rows);
        setShowAllVendors(true);
        setPoCreated(null);
        setEditorOpen(true);
        return hdr.invoice_no;
      })(),
      {
        loading:"Loading PO Draft…",
        success:(no)=>`Loaded PO Draft ${no}`,
        error:(e)=>e?.message||"Failed to load",
      }
    );

  const deleteDraft=async(draftId,dNo)=>{
    const go=window.confirm(`Delete PO Draft ${dNo||draftId}?`);
    if(!go) return;
    await toast.promise(
      (async()=>{
        if(!isUuid(draftId)) throw new Error("Invalid draft id");
        await supabase.from("invoice_lines").delete().eq("invoice_id",draftId);
        const{error}=await supabase.from("invoices").delete().eq("id",draftId);
        if(error) throw new Error(error.message||"Delete failed");
        if(savedDraftId===draftId){
          resetEditor();
          setEditorOpen(false);
        }
        await loadDraftList();
      })(),
      {
        loading:"Deleting…",
        success:"PO Draft deleted",
        error:(e)=>e?.message||"Delete failed",
      }
    );
  };

  const resetEditor=()=>{
    setVendorId("");
    setDraftNo("");
    setSavedDraftId(null);
    setSelected([]);
    setManualLines([]);
    setPreviewRows([]);
    setEditingRowId(null);
    setRowVendorId("");
    setShowAllVendors(false);
  };

  /* RPC: Create PO from saved PO Draft */
  const createPOFromDraft=async(draftId)=>
    toast.promise(
      (async()=>{
        if(!isUuid(draftId)) throw new Error("Invalid draft id");
        const{data,error,status}=await supabase.rpc(
          "create_po_from_invoice",
          {inv_id:draftId,in_company_code:COMPANY_CODE,in_fy_code:FY_CODE}
        );
        if(error){
          // eslint-disable-next-line no-console
          console.error("RPC create_po_from_invoice failed",{status,code:error.code,message:error.message,details:error.details,hint:error.hint});
          throw new Error(error.details||error.message||"RPC failed");
        }
        const rec=Array.isArray(data)?data[0]:data;
        if(!rec?.po_id) throw new Error("PO creation failed: no po_id");
        return{po_id:rec.po_id,po_no:rec.po_no||"PO created"};
      })(),
      {
        loading:"Creating Purchase Order…",
        success:(r)=>`PO ${r.po_no} created`,
        error:(e)=>e?.message||"Failed to create PO",
      }
    );

  const saveAndCreatePO=async()=>{
    if(creatingPO) return;
    setCreatingPO(true);
    try{
      const idToUse=savedDraftId||(await saveDraft());
      if(!idToUse) return;
      const rec=await createPOFromDraft(idToUse);
      setPoCreated(rec);
    }catch(e){
      toast.error(e?.message||"Failed to create PO");
    }finally{
      setCreatingPO(false);
    }
  };

  /* Email vendor (stub) */
  const emailVendor=async()=>{
    if(!vendorId||includedRows.length===0) return toast.error("Select vendor & generate preview");
    try{
      await ensureAlignedForSave();
    }catch(e){
      return toast.error(e?.message||"Alignment failed");
    }
    toast.success("PO Draft prepared. (Email wiring pending)");
  };

  /* UI badge for alignment */
  const RowStatusChip=({row})=>{
    if(!vendorId) return<Chip color="gray">Select vendor</Chip>;
    const aligned=isAlignedMaterialVendor(row.material_id,vendorId);
    if(aligned){
      return(
        <Chip color="green">
          <CheckCircle2 className="w-3 h-3"/> Aligned
        </Chip>
      );
    }
    return(
      <Chip color="amber">
        <ShieldAlert className="w-3 h-3"/> Not aligned
      </Chip>
    );
  };

  /* ---------- Quick Edit palette actions ---------- */
  const quickGo=async()=>{
    const byDraft=
      quickDraft&&draftList.find((r)=>r.draft_no.toLowerCase()===quickDraft.toLowerCase());
    if(byDraft){
      setQuickOpen(false);
      await editDraft(byDraft.id);
      return;
    }
    if(quickVendor){
      const name=quickVendor.toLowerCase();
      const matches=draftList.filter((r)=>(r.vendor_name||"").toLowerCase()===name);
      const row=matches[0]||draftList.find((r)=>(r.vendor_name||"").toLowerCase().includes(name));
      if(row){
        setQuickOpen(false);
        await editDraft(row.id);
        return;
      }
    }
    toast.error("Pick a vendor or PO Draft No from the list");
  };

  const pageVendorNames=useMemo(
    ()=>[...new Set(draftList.map((r)=>r.vendor_name).filter(Boolean))],
    [draftList]
  );
  const pageDraftNos=useMemo(
    ()=>draftList.map((r)=>r.draft_no),
    [draftList]
  );

  /* ---------- Create Vendor (modal) ---------- */
  const createVendor=async()=>{
    try{
      const payload={
        name:newVendor.name?.trim(),
        code:newVendor.code?.trim()||null,
        email:newVendor.email?.trim()||null,
        phone:newVendor.phone?.trim()||null,
        status:"Active",
      };
      if(!payload.name){
        toast.error("Vendor name is required");
        return;
      }

      const ins=await supabase.from("vendors").insert([payload],{returning:"minimal"});
      if(ins.error) throw ins.error;

      let got;
      if(payload.code){
        got=await supabase.from("vendors").select("id").eq("code",payload.code).order("id",{ascending:false}).limit(1).single();
      }else if(payload.email){
        got=await supabase.from("vendors").select("id").eq("email",payload.email).order("id",{ascending:false}).limit(1).single();
      }else{
        got=await supabase.from("vendors").select("id").eq("name",payload.name).order("id",{ascending:false}).limit(1).single();
      }
      if(got.error) throw got.error;
      const newId=got.data.id;

      setVendorId(newId);
      setShowNewVendor(false);
      await loadMasters();

      if(includedRows.length>0){
        const inserts=includedRows.map((r)=>({material_id:r.material_id,vendor_id:newId}));
        const{error}=await supabase.from("material_vendors").upsert(inserts,{onConflict:"material_id,vendor_id"});
        if(error){
          // eslint-disable-next-line no-console
          console.warn("auto-align failed",error);
        }
      }

      toast.success("Vendor created");
    }catch(e){
      // eslint-disable-next-line no-console
      console.error("createVendor failed:",e?.message||e);
      toast.error(e?.message||"Failed to create vendor");
    }
  };

  /* =======================================================
     UI
  ======================================================= */
  return(
    <div className="w-full px-0 sm:px-3 md:px-4 lg:px-6 py-0 sm:py-3 md:py-4 space-y-0.5 sm:space-y-3 md:space-y-4 max-w-full">

      {/* Branded header */}
      <div className="rounded-xl sm:rounded-2xl overflow-hidden shadow-sm border border-blue-900/10">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-3 sm:px-4 md:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 sm:w-6 sm:h-6 flex-shrink-0"/>
              <div>
                <h1 className="text-base sm:text-lg md:text-xl font-semibold">
                  PO Draft Builder
                </h1>
                <div className="text-xs sm:text-sm opacity-90 hidden sm:block">
                  Build draft → Save → Convert to Purchase Order
                </div>
              </div>
            </div>

            {/* Mobile quick chips */}
            <div className="sm:hidden flex items-center gap-2 mt-1">
              <Chip color="indigo" className="text-xs">
                <UserCircle2 className="w-3 h-3"/>
                {me.fullName?.split(" ")[0]||"—"}
              </Chip>
              <Chip color="blue" className="text-xs">
                {draftNo?`Draft: ${draftNo}`:"Draft: —"}
              </Chip>
              {savedDraftId?<Chip color="green" className="text-xs">Saved</Chip>:null}
            </div>

            {/* Desktop chips */}
            <div className="hidden sm:flex ml-auto items-center gap-3 text-xs sm:text-sm">
              <Chip color="indigo">
                <UserCircle2 className="w-3.5 h-3.5"/>
                {me.fullName||"—"}
              </Chip>
              <Chip color="blue">{draftNo?`PO Draft: ${draftNo}`:"PO Draft: —"}</Chip>
              {savedDraftId?<Chip color="green">Saved</Chip>:null}
            </div>
          </div>

          <div className="sm:hidden text-xs opacity-90 mt-2">
            Build draft → Save → Convert to Purchase Order
          </div>
        </div>

        {/* Learning button: show once draft saved (and PO not yet created) */}
        {savedDraftId&&!poCreated?.po_id?(
          <div className="px-3 sm:px-4 md:px-6 py-2 border-b bg-white flex justify-end">
            <CompleteLearningStepButton flowKey="procurement" stepId="invoice-management"/>
          </div>
        ):null}

        {/* PO created banner */}
        {poCreated?.po_id?(
          <div className="px-3 sm:px-4 md:px-6 py-3 border-b bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-sm">
                <div className="font-semibold text-slate-900">Purchase Order created</div>
                <div className="text-xs opacity-70">
                  PO No: <span className="font-mono">{poCreated.po_no}</span>
                  {draftNo?<> · From Draft: <span className="font-mono">{draftNo}</span></>:null}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-end">
                <CompleteLearningStepButton flowKey="procurement" stepId="invoice-management"/>
                <Button onClick={()=>nav(`/procurement/purchase-order/${poCreated.po_id}`)} className="gap-1">
                  Open PO <ChevronRight className="w-4 h-4"/>
                </Button>
              </div>
            </div>
          </div>
        ):null}

        {/* ---------- Find / Edit ---------- */}
        <Card className="p-3 sm:p-4 border-0 rounded-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600"/>
              <div className="font-semibold text-blue-900 text-sm sm:text-base">
                Find / Edit PO Drafts
              </div>
              <Chip color="gray" className="hidden sm:inline-flex">List</Chip>
            </div>

            {/* Mobile actions */}
            <div className="flex flex-wrap items-center gap-2 sm:hidden">
              <Button size="sm" variant="outline" onClick={()=>setQuickOpen(true)} className="gap-1 text-xs flex-1" title="Quick Edit">
                <Edit2 className="w-3 h-3"/> Quick Edit
              </Button>
              <Button size="sm" onClick={openNewDraft} className="gap-1 text-xs flex-1">
                <Plus className="w-3 h-3"/> New Draft
              </Button>
              {editorOpen?(
                <Button size="sm" variant="outline" onClick={closeEditor} className="gap-1 text-xs flex-1">
                  <EyeOff className="w-3 h-3"/> Close
                </Button>
              ):null}
            </div>

            {/* Desktop actions */}
            <div className="hidden sm:flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={()=>setQuickOpen(true)} className="gap-1" title="Quick Edit">
                <Edit2 className="w-3 h-3 text-blue-600"/> Quick Edit
              </Button>
              <Button size="sm" onClick={openNewDraft} className="gap-1">
                <Plus className="w-3 h-3"/> New PO Draft
              </Button>
              {editorOpen?(
                <Button size="sm" variant="outline" onClick={closeEditor} className="gap-1">
                  <EyeOff className="w-3 h-3 text-blue-600"/> Close Editor
                </Button>
              ):null}
            </div>
          </div>

          {/* Mobile filters */}
          <div className="mt-3 space-y-2 sm:hidden">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
              <Input
                className="pl-9 text-sm"
                placeholder="Search PO Draft No (e.g. MFI/25/INV/00060)…"
                value={draftSearch}
                onChange={(e)=>setDraftSearch(e.target.value)}
                onKeyDown={(e)=>e.key==="Enter"&&loadDraftList()}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-700"/>
                <select
                  className="border rounded pl-9 pr-2 py-2 w-full bg-white text-sm"
                  value={draftStatus}
                  onChange={(e)=>setDraftStatus(e.target.value)}
                >
                  <option value="">All Status</option>
                  <option value="Verified">Verified</option>
                  <option value="Draft">Draft</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-700"/>
                <select
                  className="border rounded pl-9 pr-2 py-2 w-full bg-white text-sm"
                  value={draftVendorFilter}
                  onChange={(e)=>setDraftVendorFilter(e.target.value)}
                >
                  <option value="">All Vendors</option>
                  {vendors.map((v)=>(
                    <option key={v.id} value={v.name}>{v.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={()=>setShowFinder((s)=>!s)} className="gap-1 text-xs flex-1">
                <EyeOff className="w-4 h-4"/>{showFinder?"Hide":"Show"} List
              </Button>
              <Button variant="outline" size="sm" onClick={loadDraftList} disabled={listLoading} className="gap-1 text-xs flex-1">
                <RefreshCw className="w-4 h-4"/> Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={()=>{
                  setDraftSearch("");
                  setDraftStatus("");
                  setDraftVendorFilter("");
                  loadDraftList();
                }}
                className="gap-1 text-xs flex-1"
              >
                Clear
              </Button>
            </div>
          </div>

          {/* Desktop filters */}
          <div className="hidden sm:block mt-3">
            <div className="grid md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                <Input
                  className="pl-9"
                  placeholder="Search PO Draft No…"
                  value={draftSearch}
                  onChange={(e)=>setDraftSearch(e.target.value)}
                  onKeyDown={(e)=>e.key==="Enter"&&loadDraftList()}
                />
              </div>

              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-700"/>
                <input
                  list="statusList"
                  className="border rounded px-9 py-2 w-full bg-white"
                  placeholder="Status (datalist)…"
                  value={draftStatus}
                  onChange={(e)=>setDraftStatus(e.target.value)}
                />
                <datalist id="statusList">
                  {["Verified","Draft","Cancelled"].map((s)=>(<option key={s} value={s}/>))}
                </datalist>
              </div>

              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-700"/>
                <input
                  list="vendorListAll"
                  className="border rounded px-9 py-2 w-full bg-white"
                  placeholder="Filter by vendor…"
                  value={draftVendorFilter}
                  onChange={(e)=>setDraftVendorFilter(e.target.value)}
                />
                <datalist id="vendorListAll">
                  {vendors.map((v)=>(<option key={v.id} value={v.name}/>))}
                </datalist>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Button variant="outline" onClick={()=>setShowFinder((s)=>!s)} className="gap-1">
                <EyeOff className="w-4 h-4 text-blue-600"/>{showFinder?"Hide":"Show"}
              </Button>
              <Button variant="outline" onClick={loadDraftList} disabled={listLoading} className="gap-1">
                <RefreshCw className="w-4 h-4 text-blue-600"/> Refresh
              </Button>
              <Button
                variant="outline"
                onClick={()=>{
                  setDraftSearch("");
                  setDraftStatus("");
                  setDraftVendorFilter("");
                  loadDraftList();
                }}
                className="gap-1"
              >
                <RefreshCw className="w-4 h-4 text-emerald-700"/> Clear Filters
              </Button>
            </div>
          </div>

          {/* Draft list */}
          {showFinder?(
            <div className="mt-3">
              {/* Mobile cards */}
              <div className="sm:hidden space-y-3">
                {listLoading?(
                  Array.from({length:3}).map((_,i)=>(
                    <Card key={`s-${i}`} className="p-3">
                      <Skeleton className="h-5 w-44 mb-2"/>
                      <Skeleton className="h-4 w-40 mb-2"/>
                      <Skeleton className="h-4 w-28"/>
                    </Card>
                  ))
                ):draftList.length===0?(
                  <div className="p-4 text-center opacity-60 text-sm">No PO drafts found</div>
                ):(
                  draftList.map((r)=>(
                    <Card key={r.id} className="p-3 space-y-2">
                      <div className="flex justify-between items-start">
                        <div className="font-mono font-medium">{r.draft_no}</div>
                        <Chip color="blue">{r.status||"Verified"}</Chip>
                      </div>
                      <div className="text-sm">{r.vendor_name}</div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="opacity-70">By: {r.created_by_name}</span>
                        <span className="font-mono font-medium">₹{money3(r.total)}</span>
                      </div>
                      <div className="text-xs opacity-70">{new Date(r.created_at).toLocaleDateString()}</div>
                      <div className="flex gap-2 pt-2">
                        <Button size="sm" variant="outline" onClick={()=>editDraft(r.id)} className="gap-1 text-xs flex-1">
                          <Edit2 className="w-3 h-3"/> Edit
                        </Button>
                        <Button size="sm" variant="outline" onClick={()=>deleteDraft(r.id,r.draft_no)} className="gap-1 text-xs flex-1">
                          <Trash2 className="w-3 h-3 text-rose-600"/> Delete
                        </Button>
                      </div>
                    </Card>
                  ))
                )}
              </div>

              {/* Desktop table */}
              <ResponsiveTable className="hidden sm:block">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50/80">
                    <tr>
                      <th className="text-left p-2">PO Draft No</th>
                      <th className="text-left p-2">Vendor</th>
                      <th className="text-right p-2 w-28">Total (INR)</th>
                      <th className="text-left p-2 w-28">Status</th>
                      <th className="text-left p-2 w-48">Created by</th>
                      <th className="text-left p-2 w-44">When</th>
                      <th className="text-left p-2 w-44">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listLoading&&Array.from({length:5}).map((_,i)=>(
                      <tr key={`s-${i}`}>
                        <td className="p-2"><Skeleton className="h-4 w-40"/></td>
                        <td className="p-2"><Skeleton className="h-4 w-44"/></td>
                        <td className="p-2 text-right"><Skeleton className="h-4 w-20 ml-auto"/></td>
                        <td className="p-2"><Skeleton className="h-5 w-20 rounded-full"/></td>
                        <td className="p-2"><Skeleton className="h-4 w-32"/></td>
                        <td className="p-2"><Skeleton className="h-4 w-36"/></td>
                        <td className="p-2"><Skeleton className="h-8 w-28"/></td>
                      </tr>
                    ))}
                    {!listLoading&&draftList.length===0?(
                      <tr>
                        <td colSpan={7} className="p-6 text-center opacity-60">
                          No PO drafts found
                        </td>
                      </tr>
                    ):null}
                    {!listLoading&&draftList.map((r)=>(
                      <tr key={r.id} className="border-t">
                        <td className="p-2 font-mono">{r.draft_no}</td>
                        <td className="p-2">{r.vendor_name}</td>
                        <td className="p-2 text-right font-mono">{money3(r.total)}</td>
                        <td className="p-2"><Chip color="blue">{r.status||"Verified"}</Chip></td>
                        <td className="p-2">{r.created_by_name}</td>
                        <td className="p-2">{new Date(r.created_at).toLocaleString()}</td>
                        <td className="p-2">
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" onClick={()=>editDraft(r.id)} className="gap-1 inline-flex">
                              <Edit2 className="w-3 h-3 text-blue-600"/> Edit
                            </Button>
                            <Button size="sm" variant="outline" onClick={()=>deleteDraft(r.id,r.draft_no)} className="gap-1 inline-flex">
                              <Trash2 className="w-3 h-3 text-rose-600"/> Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            </div>
          ):null}
        </Card>
      </div>

      {/* ---------- Editor (hidden until New/Edit) ---------- */}
      {editorOpen?(
        <Card className="p-3 sm:p-4 space-y-3 sm:space-y-4">
          {/* Mobile: collapsible sections */}
          <div className="sm:hidden space-y-3">
            <CollapsibleSection title="Vendor & Settings" icon={Building2} defaultOpen={true}>
              {loading?(
                <Skeleton className="h-20 w-full"/>
              ):(
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs mb-1 block">Vendor</Label>
                    {!hasScope?(
                      <div className="px-3 py-2 border rounded text-xs opacity-70">
                        Select products/materials first
                      </div>
                    ):(
                      <>
                        <select
                          className="border rounded px-3 py-2 w-full bg-white text-sm mb-2"
                          value={vendorId}
                          onChange={(e)=>setVendorId(e.target.value)}
                        >
                          <option value="">Select vendor</option>
                          {(allowedVendorIds.size>0&&!showAllVendors
                            ? vendors.filter((v)=>allowedVendorIds.has(v.id))
                            : vendors
                          ).map((v)=>(
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>

                        <div className="flex flex-wrap gap-2">
                          {allowedVendorIds.size>0?(
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={()=>setShowAllVendors((s)=>!s)}
                              disabled={loadingAllowed}
                              className="text-xs flex-1"
                            >
                              {showAllVendors?"Aligned only":"All vendors"}
                            </Button>
                          ):null}
                          <Button variant="outline" size="sm" onClick={refreshAlignments} className="text-xs" title="Refresh alignments">
                            <RefreshCw className="w-3 h-3"/>
                          </Button>
                          <Button variant="outline" size="sm" onClick={()=>setShowNewVendor(true)} className="text-xs" title="Create vendor">
                            <UserPlus className="w-3 h-3"/>
                          </Button>
                        </div>
                      </>
                    )}

                    {!!vendorId?(
                      <div className="mt-2 text-xs">
                        {missingAlignment.length===0?(
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle2 className="w-3 h-3"/> All aligned
                          </span>
                        ):(
                          <span className="flex items-center gap-1 text-amber-600">
                            <ShieldAlert className="w-3 h-3"/> {missingAlignment.length} missing
                          </span>
                        )}
                      </div>
                    ):null}
                  </div>

                  <div>
                    <Label className="text-xs mb-1 block">Currency & Date</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <select className="border rounded px-2 py-2 bg-white text-sm" value={currency} onChange={(e)=>setCurrency(e.target.value)}>
                        {CURRENCIES.map((c)=>(<option key={c} value={c}>{c}</option>))}
                      </select>
                      <div className="flex gap-1">
                        <Input type="date" value={asOf} onChange={(e)=>setAsOf(e.target.value)} className="text-sm"/>
                        <Button variant="outline" size="sm" onClick={refreshFx} disabled={fxLoading} className="px-2" title="Refresh FX">
                          <RefreshCw className={`w-3 h-3 ${fxLoading?"animate-spin":""}`}/>
                        </Button>
                      </div>
                    </div>
                    <div className="text-[11px] mt-1 opacity-70">
                      {currency==="INR"?"Showing INR values":"1 "+currency+" = "+money6(fxRate)+" INR"}
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs mb-1 block">Company / FY</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input readOnly value={COMPANY_CODE} className="text-sm"/>
                      <Input readOnly value={FY_CODE} className="text-sm"/>
                    </div>
                  </div>
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Products (BOM-based)" icon={PackageOpen} defaultOpen={true}>
              <div className="space-y-2">
                <Button variant="outline" onClick={addProduct} size="sm" className="w-full gap-1">
                  <Plus className="w-4 h-4"/> Add Product
                </Button>

                {selected.length===0?(
                  <div className="text-xs text-center opacity-60 py-2">No products</div>
                ):(
                  selected.map((r,idx)=>(
                    <Card key={idx} className="p-2 space-y-2">
                      <select
                        className="border rounded px-2 py-1 w-full bg-white text-xs"
                        value={r.product_id||""}
                        onChange={(e)=>onPickProduct(idx,e.target.value)}
                      >
                        <option value="">Select product</option>
                        {products.map((p)=>(
                          <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={0}
                          step="0.001"
                          value={r.qty||0}
                          onChange={(e)=>updateProduct(idx,{qty:Number(e.target.value)})}
                          className="text-right text-sm flex-1"
                          placeholder="Qty"
                        />
                        <Button size="icon" variant="ghost" onClick={()=>removeProduct(idx)} className="flex-shrink-0" title="Remove">
                          <Trash2 className="w-4 h-4 text-rose-600"/>
                        </Button>
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Manual Materials" icon={PackageOpen} defaultOpen={true}>
              <div className="space-y-2">
                <Button variant="outline" onClick={addManualLine} size="sm" className="w-full gap-1">
                  <Plus className="w-4 h-4"/> Add Material
                </Button>

                {manualLines.length===0?(
                  <div className="text-xs text-center opacity-60 py-2">No manual lines</div>
                ):(
                  manualLines.map((r,idx)=>{
                    const amount=Number(r.qty||0)*Number(r.rate||0);
                    return(
                      <Card key={idx} className="p-2 space-y-2">
                        <select
                          className="border rounded px-2 py-1 w-full bg-white text-xs"
                          value={r.material_id||""}
                          onChange={(e)=>onPickManualMaterial(idx,e.target.value)}
                        >
                          <option value="">Select material</option>
                          {materials.map((m)=>(
                            <option key={m.id} value={m.id}>{m.code} · {m.name}</option>
                          ))}
                        </select>

                        <div className="grid grid-cols-2 gap-2">
                          <Input value={r.unit||""} onChange={(e)=>updateManualLine(idx,{unit:e.target.value})} className="text-sm" placeholder="Unit"/>
                          <Input type="number" min={0} step="0.001" value={r.qty||0} onChange={(e)=>updateManualLine(idx,{qty:Number(e.target.value)})} className="text-right text-sm" placeholder="Qty"/>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="relative">
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={r.rate||0}
                              onChange={(e)=>updateManualLine(idx,{rate:Number(e.target.value)})}
                              className="text-right text-sm"
                              placeholder="Rate (INR)"
                            />
                            {currency!=="INR"?(
                              <span className="absolute -bottom-4 right-0 text-[10px] opacity-70">
                                ≈ {currency} {money3(inDisplay(r.rate))}
                              </span>
                            ):null}
                          </div>
                          <div className="relative">
                            <div className="text-right font-mono text-sm py-2 px-2 border rounded bg-gray-50">
                              {money3(amount)}
                            </div>
                            {currency!=="INR"?(
                              <span className="absolute -bottom-4 right-0 text-[10px] opacity-70">
                                ≈ {currency} {money3(inDisplay(amount))}
                              </span>
                            ):null}
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <Button size="icon" variant="ghost" onClick={()=>removeManualLine(idx)} title="Remove">
                            <Trash2 className="w-4 h-4 text-rose-600"/>
                          </Button>
                        </div>

                        {!!vendorId&&r.material_id?(
                          <div className="mt-1 text-xs">
                            {isAlignedMaterialVendor(r.material_id,vendorId)
                              ? <Chip color="green" className="text-[10px]">Aligned</Chip>
                              : <Chip color="amber" className="text-[10px]">Not aligned</Chip>}
                          </div>
                        ):null}
                      </Card>
                    );
                  })
                )}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Preview & Actions" icon={ClipboardCheck} defaultOpen={true}>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <Button onClick={()=>generatePreview({silent:false})} size="sm" className="gap-1 text-xs">
                  <Save className="w-3 h-3"/> Preview
                </Button>
                <Button variant="outline" onClick={reserveDraftNumber} size="sm" className="gap-1 text-xs">
                  <Save className="w-3 h-3"/> Reserve Draft No
                </Button>

                <Button
                  onClick={saveDraft}
                  disabled={saving||!vendorId||previewRows.length===0}
                  size="sm"
                  className="gap-1 text-xs col-span-2"
                >
                  <Save className="w-3 h-3"/> {saving?"Saving…":"Save PO Draft"}
                </Button>

                <Button
                  onClick={saveAndCreatePO}
                  disabled={saving||creatingPO||!vendorId||previewRows.length===0}
                  size="sm"
                  className="gap-1 text-xs bg-blue-600 hover:bg-blue-700 col-span-2"
                >
                  <ClipboardCheck className="w-3 h-3"/> {creatingPO?"Creating PO…":"Create Purchase Order"}
                </Button>

                <Button variant="outline" onClick={emailVendor} size="sm" className="gap-1 text-xs col-span-2">
                  <Mail className="w-3 h-3"/> Send PO Draft to Vendor
                </Button>
              </div>

              {previewRows.length===0?(
                <div className="text-xs text-center opacity-60 py-3">No preview</div>
              ):(
                <div className="space-y-3">
                  {previewRows.map((r)=>{
                    const amtDisplay=inDisplay(r.total_cost);
                    return(
                      <Card key={r.material_id} className="p-2 space-y-2">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={!!r.include}
                            onChange={(e)=>setInclude(r.material_id,e.target.checked)}
                            className="mt-1"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-mono text-xs">{r.material_code}</div>
                            <div className="text-xs truncate">{r.material_name}</div>
                          </div>
                          <RowStatusChip row={r}/>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div><span className="opacity-70">Unit:</span> {r.unit}</div>
                          <div>
                            <span className="opacity-70">Qty:</span>
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={r.total_qty}
                              onChange={(e)=>updatePreviewQty(r.material_id,e.target.value)}
                              className="text-right text-xs mt-1"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="opacity-70">Rate (INR):</span>
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={r.rate}
                              onChange={(e)=>updatePreviewRate(r.material_id,e.target.value)}
                              className="text-right text-xs mt-1"
                            />
                          </div>
                          <div>
                            <span className="opacity-70">Amount (INR):</span>
                            <div className="font-mono text-right mt-1">{money3(r.total_cost)}</div>
                          </div>
                        </div>

                        {currency!=="INR"?(
                          <div className="text-[10px] opacity-70">
                            ≈ {currency} {money3(amtDisplay)}
                          </div>
                        ):null}

                        <div className="pt-1">
                          {editingRowId===r.material_id?(
                            <div className="space-y-2">
                              <select
                                className="border rounded px-2 py-1 w-full bg-white text-xs"
                                value={rowVendorId}
                                onChange={(e)=>setRowVendorId(e.target.value)}
                              >
                                <option value="">Select vendor</option>
                                {(!rowShowAll
                                  ? vendors.filter((v)=> (matVendorMap.get(r.material_id)||new Set()).has(v.id))
                                  : vendors
                                ).map((v)=>(
                                  <option key={v.id} value={v.id}>{v.name}</option>
                                ))}
                              </select>
                              <div className="flex gap-1">
                                <Button
                                  size="sm"
                                  disabled={!rowVendorId}
                                  onClick={()=>saveRowAlignment({setAsDraftVendor:false})}
                                  className="gap-1 text-xs flex-1"
                                >
                                  <Save className="w-3 h-3"/> Save
                                </Button>
                                <Button size="sm" variant="outline" onClick={()=>setEditingRowId(null)} className="gap-1 text-xs">
                                  <X className="w-3 h-3"/>
                                </Button>
                              </div>
                            </div>
                          ):(
                            <Button size="sm" variant="outline" onClick={()=>openRowEditor(r)} className="gap-1 text-xs w-full">
                              <Edit2 className="w-3 h-3"/> Edit Alignment
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}

                  <div className="flex justify-between items-center p-2 bg-gray-50 rounded text-sm font-bold">
                    <span>Subtotal (INR)</span>
                    <span>
                      {money3(previewSubtotal)}
                      {currency!=="INR"?(
                        <span className="text-[10px] opacity-70 ml-1">
                          (≈ {currency} {money3(displaySubtotal)})
                        </span>
                      ):null}
                    </span>
                  </div>
                </div>
              )}
            </CollapsibleSection>
          </div>

          {/* Desktop layout */}
          <div className="hidden sm:block space-y-4">
            {loading?(
              <div className="grid md:grid-cols-3 gap-4">
                <Skeleton className="h-10 w-full"/>
                <Skeleton className="h-10 w-full"/>
                <Skeleton className="h-10 w-full"/>
              </div>
            ):(
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600"/> Vendor
                  </Label>

                  {!hasScope?(
                    <div className="px-3 py-2 border rounded text-sm opacity-70">
                      Select products/materials to proceed
                    </div>
                  ):(
                    <div className="flex items-end gap-2">
                      <div className="relative w-full">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                        <select
                          className="border rounded px-9 py-2 w-full bg-white"
                          value={vendorId}
                          onChange={(e)=>setVendorId(e.target.value)}
                        >
                          <option value="">Select vendor</option>
                          {(allowedVendorIds.size>0&&!showAllVendors
                            ? vendors.filter((v)=>allowedVendorIds.has(v.id))
                            : vendors
                          ).map((v)=>(
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>
                      </div>

                      {allowedVendorIds.size>0?(
                        <Button
                          variant="outline"
                          onClick={()=>setShowAllVendors((s)=>!s)}
                          disabled={loadingAllowed}
                          className="whitespace-nowrap"
                        >
                          {showAllVendors?"Show aligned only":"Show all vendors"}
                        </Button>
                      ):null}

                      <Button variant="outline" onClick={refreshAlignments} title="Reload alignments" className="px-3">
                        <RefreshCw className="w-4 h-4 text-blue-600"/>
                      </Button>

                      <Button variant="outline" title="New Vendor" onClick={()=>setShowNewVendor(true)} className="px-3">
                        <UserPlus className="w-4 h-4 text-blue-600"/>
                      </Button>
                    </div>
                  )}

                  {!!vendorId?(
                    <div className="mt-2 text-xs flex items-center gap-2">
                      {missingAlignment.length===0?(
                        <span className="flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 className="w-4 h-4"/> Aligned for all included materials
                        </span>
                      ):(
                        <span className="flex items-center gap-1 text-amber-600">
                          <ShieldAlert className="w-4 h-4"/> Missing for {missingAlignment.length} material(s)
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async()=>{
                          try{
                            await ensureAlignedForSave();
                          }catch(e){
                            toast.error(e?.message||"Auto-align failed");
                          }
                        }}
                        className="gap-1"
                      >
                        <LinkIcon className="w-3 h-3 text-blue-600"/> Auto-align now
                      </Button>
                    </div>
                  ):null}
                </div>

                <div className="space-y-2">
                  <div>
                    <Label className="flex items-center gap-2">
                      <Boxes className="w-4 h-4 text-blue-600"/> Company / FY
                    </Label>
                    <div className="flex gap-2">
                      <Input readOnly value={COMPANY_CODE}/>
                      <Input readOnly value={FY_CODE}/>
                    </div>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-violet-600"/> Display Currency & As-Of
                    </Label>
                    <div className="flex gap-2">
                      <select className="border rounded px-2 py-2 bg-white" value={currency} onChange={(e)=>setCurrency(e.target.value)}>
                        {CURRENCIES.map((c)=>(<option key={c} value={c}>{c}</option>))}
                      </select>
                      <Input type="date" value={asOf} onChange={(e)=>setAsOf(e.target.value)}/>
                      <Button variant="outline" onClick={refreshFx} disabled={fxLoading} className="gap-1" title="Refresh FX">
                        <RefreshCw className={`w-4 h-4 ${fxLoading?"animate-spin":""} text-violet-700`}/> FX
                      </Button>
                    </div>
                    <div className="text-[11px] mt-1 opacity-70">
                      {currency==="INR"?"Showing INR values (no conversion).":`1 ${currency} = ${money6(fxRate)} INR`}
                    </div>
                  </div>

                  <div className="pt-1">
                    <Label className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-blue-600"/> PO Draft No
                    </Label>
                    <div className="flex gap-2">
                      <Input readOnly value={draftNo||""} placeholder="(allocated on save)"/>
                      <Button variant="outline" onClick={reserveDraftNumber} className="gap-1">
                        <Save className="w-4 h-4 text-indigo-700"/> Reserve
                      </Button>
                    </div>
                    <div className="text-[11px] mt-1 opacity-70">
                      This number identifies the PO Draft. The Purchase Order will have its own PO number after conversion.
                    </div>
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <Button variant="outline" onClick={()=>generatePreview({silent:false})} className="gap-1">
                    <Save className="w-4 h-4 text-blue-600"/> Generate Preview
                  </Button>
                  <Button variant="outline" onClick={saveDraft} disabled={saving||!vendorId||previewRows.length===0} className="gap-1">
                    <Save className="w-4 h-4 text-blue-600"/> {saving?"Saving…":"Save PO Draft"}
                  </Button>
                  <Button onClick={saveAndCreatePO} disabled={saving||creatingPO||!vendorId||previewRows.length===0} className="gap-1 bg-blue-600 hover:bg-blue-700">
                    <ClipboardCheck className="w-4 h-4"/> {creatingPO?"Creating PO…":"Create Purchase Order"}
                  </Button>
                </div>
              </div>
            )}

            {/* Products (BOM) */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold flex items-center gap-2">
                  <PackageOpen className="w-4 h-4 text-blue-600"/> Products (BOM-based)
                </h2>
                <Button variant="outline" onClick={addProduct} className="gap-1">
                  <Plus className="w-4 h-4 text-blue-600"/> Add Product
                </Button>
              </div>

              <ResponsiveTable>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50/80">
                    <tr>
                      <th className="text-left p-2">Product</th>
                      <th className="text-right p-2 w-28">Qty</th>
                      <th className="p-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.length===0?(
                      <tr>
                        <td colSpan={3} className="p-6 text-center opacity-60">No products</td>
                      </tr>
                    ):null}
                    {selected.map((r,idx)=>(
                      <tr key={idx} className="border-t">
                        <td className="p-2">
                          <div className="relative min-w-[260px]">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                            <select
                              className="border rounded px-8 py-1 w-full bg-white"
                              value={r.product_id||""}
                              onChange={(e)=>onPickProduct(idx,e.target.value)}
                            >
                              <option value="">Select product</option>
                              {products.map((p)=>(
                                <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="p-2 w-28 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={r.qty||0}
                            onChange={(e)=>updateProduct(idx,{qty:Number(e.target.value)})}
                            className="text-right"
                          />
                        </td>
                        <td className="p-2 text-right">
                          <Button size="icon" variant="ghost" onClick={()=>removeProduct(idx)} title="Delete">
                            <Trash2 className="w-4 h-4 text-rose-600"/>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            </div>

            {/* Manual materials */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold flex items-center gap-2">
                  <PackageOpen className="w-4 h-4 text-blue-600"/> Manual Materials (Direct)
                </h2>
                <Button variant="outline" onClick={addManualLine} className="gap-1">
                  <Plus className="w-4 h-4 text-blue-600"/> Add Material
                </Button>
              </div>

              <ResponsiveTable>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50/80">
                    <tr>
                      <th className="text-left p-2">Material</th>
                      <th className="text-left p-2 w-24">Unit</th>
                      <th className="text-right p-2 w-28">Qty</th>
                      <th className="text-right p-2 w-32">Rate (INR)</th>
                      <th className="text-right p-2 w-32">Amount (INR)</th>
                      <th className="p-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {manualLines.length===0?(
                      <tr>
                        <td colSpan={6} className="p-6 text-center opacity-60">No manual lines</td>
                      </tr>
                    ):null}
                    {manualLines.map((r,idx)=>{
                      const amount=Number(r.qty||0)*Number(r.rate||0);
                      return(
                        <tr key={idx} className="border-t">
                          <td className="p-2">
                            <div className="relative min-w-[260px]">
                              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                              <select
                                className="border rounded px-8 py-1 w-full bg-white"
                                value={r.material_id||""}
                                onChange={(e)=>onPickManualMaterial(idx,e.target.value)}
                              >
                                <option value="">Select material</option>
                                {materials.map((m)=>(
                                  <option key={m.id} value={m.id}>{m.code} · {m.name}</option>
                                ))}
                              </select>
                            </div>

                            {!!vendorId&&r.material_id?(
                              <div className="mt-1 text-xs flex items-center gap-1">
                                {isAlignedMaterialVendor(r.material_id,vendorId)
                                  ? <Chip color="green">Aligned to vendor</Chip>
                                  : <Chip color="amber"><ShieldAlert className="w-3 h-3"/> Not aligned</Chip>}
                              </div>
                            ):null}
                          </td>

                          <td className="p-2 w-24">
                            <Input value={r.unit||""} onChange={(e)=>updateManualLine(idx,{unit:e.target.value})}/>
                          </td>

                          <td className="p-2 w-28 text-right">
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={r.qty||0}
                              onChange={(e)=>updateManualLine(idx,{qty:Number(e.target.value)})}
                              className="text-right"
                            />
                          </td>

                          <td className="p-2 w-32 text-right">
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              value={r.rate||0}
                              onChange={(e)=>updateManualLine(idx,{rate:Number(e.target.value)})}
                              className="text-right"
                            />
                            {currency!=="INR"?(
                              <div className="text-[11px] opacity-70 mt-1">
                                ≈ {currency} {money3(inDisplay(r.rate))}
                              </div>
                            ):null}
                          </td>

                          <td className="p-2 w-32 text-right font-mono">
                            {money3(amount)}
                            {currency!=="INR"?(
                              <div className="text-[11px] opacity-70">
                                ≈ {currency} {money3(inDisplay(amount))}
                              </div>
                            ):null}
                          </td>

                          <td className="p-2 text-right">
                            <Button size="icon" variant="ghost" onClick={()=>removeManualLine(idx)} title="Delete">
                              <Trash2 className="w-4 h-4 text-rose-600"/>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ResponsiveTable>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={()=>generatePreview({silent:false})} className="gap-1">
                <Save className="w-4 h-4"/> Generate Preview
              </Button>
              <Button variant="outline" onClick={saveDraft} disabled={saving||!vendorId||previewRows.length===0} className="gap-1">
                <Save className="w-4 h-4 text-blue-600"/> {saving?"Saving…":"Save PO Draft"}
              </Button>
              <Button onClick={saveAndCreatePO} disabled={saving||creatingPO||!vendorId||previewRows.length===0} className="gap-1 bg-blue-600 hover:bg-blue-700">
                <ClipboardCheck className="w-4 h-4"/> {creatingPO?"Creating PO…":"Create Purchase Order"}
              </Button>
              <Button variant="outline" onClick={emailVendor} className="gap-1">
                <Mail className="w-4 h-4 text-blue-600"/> Send PO Draft to Vendor
              </Button>
              <Button variant="outline" onClick={reserveDraftNumber} className="gap-1">
                <Save className="w-4 h-4 text-indigo-700"/> Reserve Draft No
              </Button>
            </div>

            {/* Preview table */}
            <ResponsiveTable>
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50/80">
                  <tr>
                    <th className="p-2 w-10">Use</th>
                    <th className="text-left p-2">Material</th>
                    <th className="text-left p-2">Description</th>
                    <th className="text-left p-2 w-20">Unit</th>
                    <th className="text-right p-2 w-28">Qty</th>
                    <th className="text-right p-2 w-32">Rate (INR)</th>
                    <th className="text-right p-2 w-32">Amount (INR)</th>
                    <th className="text-left p-2 w-[360px]">Alignment</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.length===0?(
                    <tr>
                      <td colSpan={8} className="p-6 text-center opacity-60">No preview</td>
                    </tr>
                  ):null}

                  {previewRows.map((r)=>{
                    const amtDisplay=inDisplay(r.total_cost);
                    return(
                      <tr key={r.material_id} className="border-t align-top">
                        <td className="p-2 text-center">
                          <input type="checkbox" checked={!!r.include} onChange={(e)=>setInclude(r.material_id,e.target.checked)}/>
                        </td>
                        <td className="p-2 font-mono">{r.material_code}</td>
                        <td className="p-2">{r.material_name}</td>
                        <td className="p-2">{r.unit}</td>
                        <td className="p-2 w-28 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={r.total_qty}
                            onChange={(e)=>updatePreviewQty(r.material_id,e.target.value)}
                            className="text-right"
                          />
                        </td>
                        <td className="p-2 w-32 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={r.rate}
                            onChange={(e)=>updatePreviewRate(r.material_id,e.target.value)}
                            className="text-right"
                          />
                          {currency!=="INR"?(
                            <div className="text-[11px] opacity-70 mt-1">
                              ≈ {currency} {money3(inDisplay(r.rate))}
                            </div>
                          ):null}
                        </td>
                        <td className="p-2 text-right font-mono">
                          {money3(r.total_cost)}
                          {currency!=="INR"?(
                            <div className="text-[11px] opacity-70">
                              ≈ {currency} {money3(amtDisplay)}
                            </div>
                          ):null}
                        </td>
                        <td className="p-2">
                          {editingRowId===r.material_id?(
                            <div className="space-y-2">
                              <div className="flex items-end gap-2">
                                <div className="flex-1">
                                  <Label className="text-xs">Vendor for {r.material_code}</Label>
                                  <select
                                    className="border rounded px-2 py-1 w-full bg-white"
                                    value={rowVendorId}
                                    onChange={(e)=>setRowVendorId(e.target.value)}
                                  >
                                    <option value="">— Select vendor —</option>
                                    {(!rowShowAll
                                      ? vendors.filter((v)=>(matVendorMap.get(r.material_id)||new Set()).has(v.id))
                                      : vendors
                                    ).map((v)=>(
                                      <option key={v.id} value={v.id}>{v.name}</option>
                                    ))}
                                  </select>
                                  <div className="text-[11px] opacity-70 mt-1">
                                    {(matVendorMap.get(r.material_id)||new Set()).size||0} aligned vendor(s) ·{" "}
                                    <button
                                      className="underline"
                                      onClick={()=>setRowShowAll((s)=>!s)}
                                      type="button"
                                    >
                                      {rowShowAll?"show aligned only":"show all vendors"}
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <Button size="sm" disabled={!rowVendorId} onClick={()=>saveRowAlignment({setAsDraftVendor:false})} className="gap-1">
                                  <Save className="w-3 h-3"/> Save
                                </Button>
                                <Button size="sm" variant="outline" disabled={!rowVendorId} onClick={()=>saveRowAlignment({setAsDraftVendor:true})} className="gap-1">
                                  <Save className="w-3 h-3 text-blue-600"/> Save &amp; Set Draft Vendor
                                </Button>
                                <Button size="sm" variant="ghost" onClick={()=>setEditingRowId(null)} className="gap-1">
                                  <X className="w-3 h-3"/> Cancel
                                </Button>
                              </div>
                            </div>
                          ):(
                            <div className="flex items-center gap-2">
                              <RowStatusChip row={r}/>
                              <Button size="sm" variant="outline" onClick={()=>openRowEditor(r)} className="gap-1 inline-flex">
                                <Edit2 className="w-3 h-3 text-blue-600"/> Edit
                              </Button>
                              {!vendorId?<Chip color="gray">Select vendor to validate</Chip>:null}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t">
                    <td colSpan={5}></td>
                    <td className="p-2 text-right font-semibold">Subtotal</td>
                    <td className="p-2 text-right font-bold">
                      {money3(previewSubtotal)}{" "}
                      {currency!=="INR"?(
                        <span className="text-[11px] opacity-70 ml-1">
                          (≈ {currency} {money3(displaySubtotal)})
                        </span>
                      ):null}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </ResponsiveTable>
          </div>
        </Card>
      ):null}

      {/* Quick Edit palette */}
      {quickOpen?(
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={()=>setQuickOpen(false)}/>
          <div className="absolute bottom-4 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[320px] bg-white rounded-lg shadow-xl border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Edit2 className="w-4 h-4 text-blue-700"/>
              <div className="font-semibold text-sm">Quick Edit</div>
              <Chip color="gray" className="text-[10px]">Current list</Chip>
              <button className="ml-auto text-sm text-blue-700 inline-flex items-center gap-1" onClick={()=>setQuickOpen(false)} type="button">
                Close <X className="w-3 h-3"/>
              </button>
            </div>
            <div className="space-y-3">
              <div className="relative">
                <Building2 className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-700"/>
                <input
                  list="pageVendors"
                  className="border rounded pl-8 pr-2 py-2 w-full text-sm"
                  placeholder="Pick vendor…"
                  value={quickVendor}
                  onChange={(e)=>setQuickVendor(e.target.value)}
                />
                <datalist id="pageVendors">
                  {pageVendorNames.map((n)=>(<option key={n} value={n}/>))}
                </datalist>
              </div>

              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-700"/>
                <input
                  list="pageDrafts"
                  className="border rounded pl-8 pr-2 py-2 w-full text-sm"
                  placeholder="Or pick PO Draft No…"
                  value={quickDraft}
                  onChange={(e)=>setQuickDraft(e.target.value)}
                />
                <datalist id="pageDrafts">
                  {pageDraftNos.map((n)=>(<option key={n} value={n}/>))}
                </datalist>
              </div>

              <Button className="w-full gap-1 text-sm" onClick={quickGo}>
                Go <ChevronRight className="w-4 h-4"/>
              </Button>

              <div className="text-[10px] opacity-70">
                Tip: Draft numbers and vendors come from the current results list.
              </div>
            </div>
          </div>
        </div>
      ):null}

      {/* New Vendor Modal */}
      {showNewVendor?(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={()=>setShowNewVendor(false)}/>
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-4 sm:p-6">
            <h3 className="font-semibold text-lg mb-4">Create New Vendor</h3>
            <div className="space-y-4">
              <div>
                <Label className="text-sm">Name *</Label>
                <Input value={newVendor.name} onChange={(e)=>setNewVendor({...newVendor,name:e.target.value})} placeholder="Vendor name"/>
              </div>
              <div>
                <Label className="text-sm">Code</Label>
                <Input value={newVendor.code} onChange={(e)=>setNewVendor({...newVendor,code:e.target.value})} placeholder="Vendor code"/>
              </div>
              <div>
                <Label className="text-sm">Email</Label>
                <Input type="email" value={newVendor.email} onChange={(e)=>setNewVendor({...newVendor,email:e.target.value})} placeholder="Email"/>
              </div>
              <div>
                <Label className="text-sm">Phone</Label>
                <Input value={newVendor.phone} onChange={(e)=>setNewVendor({...newVendor,phone:e.target.value})} placeholder="Phone"/>
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <Button onClick={createVendor} className="flex-1">Create</Button>
              <Button variant="outline" onClick={()=>setShowNewVendor(false)} className="flex-1">Cancel</Button>
            </div>
          </div>
        </div>
      ):null}

      {loading?(
        <div className="text-xs opacity-70 flex items-center gap-2">
          <RefreshCw className="w-3 h-3 animate-spin"/> Loading masters…
        </div>
      ):null}
    </div>
  );
}