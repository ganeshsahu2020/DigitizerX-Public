// src/components/submodules/Procurement/PurchaseOrderIndex.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import{useNavigate}from"react-router-dom";
import toast from"react-hot-toast";
import{ClipboardCheck,RefreshCw,Search,ExternalLink}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{Card}from"../../ui/card";
import Button from"../../ui/button";
import Input from"../../ui/input";
import Label from"../../ui/label";
import{Skeleton}from"../../ui/skeleton";

/* ---------- constants ---------- */
const COMPANY_CODE="MFI";
const FY_CODE="25";

const DEFAULT_STATUSES=new Set(["Open","Approved","Verified","Draft"]);
const money3=(n)=>
  Number(n||0).toLocaleString(undefined,{minimumFractionDigits:3,maximumFractionDigits:3});

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid=(s)=>typeof s==="string"&&UUID_RE.test(s);

const PO_NO_RE=/^[A-Z]+\/\d{2}\/PO\/\d{5}$/i; // e.g. MFI/25/PO/00129

/* normalize user input (handles NBSP, zero-width, etc.) */
const normalizeText=(v)=>{
  return String(v??"")
    .replace(/[\u00A0]/g," ")     // NBSP -> space
    .replace(/[\u200B-\u200D]/g,"") // zero-width
    .trim();
};

/* ---------- small UI helpers ---------- */
const WhiteChip=({children})=>(
  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 text-blue-800 px-2 py-[2px] text-[11px] border border-white/70 shadow-sm">
    {children}
  </span>
);

const StatusPill=({status})=>{
  const s=String(status||"—");
  const k=s.toLowerCase();
  const cls=
    k==="approved"?"bg-emerald-50 border-emerald-200 text-emerald-800":
    k==="open"?"bg-sky-50 border-sky-200 text-sky-800":
    k==="verified"?"bg-violet-50 border-violet-200 text-violet-800":
    k==="draft"?"bg-amber-50 border-amber-200 text-amber-800":
    "bg-slate-50 border-slate-200 text-slate-700";
  return(
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${cls}`}>
      {s}
    </span>
  );
};

export default function PurchaseOrderIndex(){
  const nav=useNavigate();

  /* Open existing PO */
  const[poIdOrNo,setPoIdOrNo]=useState("");

  /* ---------- PO LIST (real screen) ---------- */
  const[poLoading,setPoLoading]=useState(false);
  const[poRows,setPoRows]=useState([]);
  const[poQ,setPoQ]=useState("");
  const[poStatuses,setPoStatuses]=useState(DEFAULT_STATUSES);

  const loadPOs=useCallback(async()=>{
    setPoLoading(true);
    try{
      // keep fields minimal and safe
      const res=await supabase
        .from("purchase_orders")
        .select("id,po_no,status,total,created_at")
        .order("created_at",{ascending:false})
        .limit(300);

      if(res.error) throw res.error;
      setPoRows(res.data||[]);
    }catch(e){
      console.error(e);
      toast.error("Failed to load purchase orders");
      setPoRows([]);
    }finally{
      setPoLoading(false);
    }
  },[]);

  useEffect(()=>{
    void loadPOs();
  },[loadPOs]);

  const filteredPOs=useMemo(()=>{
    const q=normalizeText(poQ).toLowerCase();
    const st=poStatuses;
    return(poRows||[])
      .filter((r)=>{
        if(!st||st.size===0) return true;
        return st.has(String(r.status||"").trim());
      })
      .filter((r)=>{
        if(!q) return true;
        return String(r.po_no||"").toLowerCase().includes(q);
      });
  },[poRows,poQ,poStatuses]);

  const togglePoStatus=(s)=>{
    setPoStatuses((prev)=>{
      const next=new Set(prev);
      next.has(s)?next.delete(s):next.add(s);
      return next;
    });
  };

  const openPoId=(id)=>{
    if(!id) return;
    nav(`/dashboard/procurement/purchase-order/${id}`);
  };

  /* ---------- INVOICE → PO creation (existing) ---------- */
  const[loading,setLoading]=useState(false);
  const[invOptions,setInvOptions]=useState([]); // [{id,label}]
  const[q,setQ]=useState("");
  const[hideConverted,setHideConverted]=useState(true);
  const[statuses,setStatuses]=useState(new Set(["Open","Verified"]));

  const[combo,setCombo]=useState("");
  const[invId,setInvId]=useState("");
  const labelsMap=useMemo(
    ()=>invOptions.map((o)=>({id:o.id,label:o.label})),
    [invOptions]
  );

  const[total,setTotal]=useState(0);
  const[afterStatus,setAfterStatus]=useState(0);
  const[afterConverted,setAfterConverted]=useState(0);
  const[afterSearch,setAfterSearch]=useState(0);

  const[creating,setCreating]=useState(false);

  useEffect(()=>{
    void loadInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  useEffect(()=>{
    const t=setTimeout(()=>{void loadInvoices();},200);
    return()=>clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[q,hideConverted,statuses]);

  async function loadInvoices(){
    setLoading(true);
    try{
      const res=await supabase
        .from("invoices")
        .select("id,invoice_no,total,status,created_at,vendor_snapshot,po_id")
        .order("created_at",{ascending:false})
        .limit(1000);

      if(res.error) throw res.error;

      const all=res.data||[];
      setTotal(all.length);

      let rows=all;

      if(statuses.size>0){
        rows=rows.filter((r)=>statuses.has((r.status||"").trim()));
      }
      setAfterStatus(rows.length);

      const qq=(q||"").toLowerCase();
      if(qq){
        rows=rows.filter((r)=>{
          const v=r?.vendor_snapshot?.name||"";
          return(
            (r.invoice_no||"").toLowerCase().includes(qq)||
            v.toLowerCase().includes(qq)
          );
        });
      }
      const rowsAfterSearch=rows;

      if(hideConverted){
        rows=rows.filter((r)=>!r.po_id);
      }
      setAfterConverted(rows.length);
      setAfterSearch(rows.length);

      if(hideConverted&&rows.length===0&&rowsAfterSearch.length>0){
        rows=rowsAfterSearch;
        setHideConverted(false);
        toast("All filtered invoices were already converted, showing them.",{icon:"ℹ️"});
      }

      const opts=rows.map((r)=>({
        id:r.id,
        label:`${r.invoice_no||"—"} · ${r.vendor_snapshot?.name||"—"} · ${money3(r.total||0)} (${r.status||"—"})`,
      }));
      setInvOptions(opts);

      if(combo){
        const m=opts.find((o)=>o.label===combo);
        setInvId(m?m.id:"");
      }else{
        setInvId("");
      }
    }catch(e){
      console.error(e);
      toast.error("Failed to load invoices");
    }finally{
      setLoading(false);
    }
  }

  function toggleStatus(s){
    setStatuses((prev)=>{
      const next=new Set(prev);
      next.has(s)?next.delete(s):next.add(s);
      return next;
    });
  }

  /* ---------- actions ---------- */
  async function openPoByIdOrNo(){
    const raw=normalizeText(poIdOrNo);
    if(!raw) return toast.error("Paste a PO ID or PO number");

    if(isUuid(raw)){
      nav(`/dashboard/procurement/purchase-order/${raw}`);
      return;
    }

    if(PO_NO_RE.test(raw)){
      const poNoNorm=raw.toUpperCase();

      await toast.promise(
        (async()=>{
          // ✅ case-insensitive match + exact navigation path
          const {data,error}=await supabase
            .from("purchase_orders")
            .select("id,po_no")
            .ilike("po_no",poNoNorm)
            .maybeSingle();

          if(error) throw new Error(error.message||"Lookup failed");
          if(!data?.id) throw new Error("PO not found for that number");
          nav(`/dashboard/procurement/purchase-order/${data.id}`);
          return data.po_no||poNoNorm;
        })(),
        {
          loading:"Looking up PO…",
          success:(x)=>`Opening ${x}`,
          error:(e)=>e.message||"Lookup failed",
        }
      );
      return;
    }

    toast.error("Enter a valid UUID or a PO number like MFI/25/PO/00129");
  }

  function onComboChange(val){
    setCombo(val);
    const found=labelsMap.find((o)=>o.label===val);
    setInvId(found?found.id:"");
  }

  function onComboKeyDown(e){
    if(e?.key!=="Enter"||invId) return;
    const val=(combo||"").toLowerCase();
    if(!val) return;
    const first=invOptions.find((o)=>o.label.toLowerCase().includes(val));
    if(first){
      setCombo(first.label);
      setInvId(first.id);
    }
  }

  async function createPOFromInvoice(){
    if(!invId||creating) return;
    setCreating(true);

    const run=async()=>{
      const {data,error,status}=await supabase.rpc("create_po_from_invoice",{
        inv_id:invId,
        in_company_code:COMPANY_CODE,
        in_fy_code:FY_CODE,
      });
      if(error){
        console.error("RPC failed",status,error);
        throw new Error(error.details||error.message||"RPC failed");
      }

      const rec=Array.isArray(data)?data[0]:data||{};
      let newPoId=rec.po_id||rec.id||null;
      const poNo=rec.po_no||null;

      if(!newPoId){
        const probe=await supabase
          .from("invoices")
          .select("po_id")
          .eq("id",invId)
          .maybeSingle();
        if(!probe.error&&probe.data?.po_id) newPoId=probe.data.po_id;
      }

      if(!newPoId) throw new Error("PO creation failed: no id returned");

      // ✅ go to detail
      nav(`/dashboard/procurement/purchase-order/${newPoId}`);

      // refresh PO list so user sees it immediately later
      void loadPOs();

      return poNo;
    };

    const p=run();
    toast.promise(
      p,
      {
        loading:"Creating PO…",
        success:(poNo)=>(poNo?`PO ${poNo} created`:"PO created"),
        error:(e)=>e.message||"Failed to create PO",
      },
      {id:"create-po"}
    );

    try{
      await p;
    }finally{
      setCreating(false);
    }
  }

  /* ---------- UI ---------- */
  const hiddenByStatus=total-afterStatus;
  const hiddenByConverted=afterStatus-afterConverted;
  const hiddenBySearch=afterConverted-afterSearch;

  return(
    <div className="mx-auto max-w-[1100px] px-4 md:px-6 py-4 md:py-6 space-y-4">
      {/* Brand header */}
      <div className="rounded-xl overflow-hidden">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 md:px-6 py-4 flex items-center gap-3">
          <ExternalLink className="w-5 h-5 opacity-90"/>
          <div className="text-lg font-semibold">Purchase Orders</div>
          <div className="ml-auto hidden sm:flex items-center gap-2">
            <WhiteChip>Live PO list</WhiteChip>
            <WhiteChip>Invoice → PO</WhiteChip>
          </div>
        </div>

        <Card className="p-4 md:p-5 rounded-t-none space-y-5">
          {/* ✅ REAL PO LIST */}
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900">Browse purchase orders</div>
                <div className="text-[12px] text-slate-600">
                  This is the real PO list (Open / Approved / Draft / Verified). Click any row to open details.
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={loadPOs} disabled={poLoading}>
                  <RefreshCw className="w-4 h-4 mr-1 text-blue-700"/>
                  Refresh POs
                </Button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-2 md:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                <Input
                  className="pl-9"
                  value={poQ}
                  onChange={(e)=>setPoQ(e.target.value)}
                  placeholder="Search by PO No (e.g. MFI/25/PO/00129)…"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {["Draft","Open","Verified","Approved","Closed","Cancelled"].map((s)=>(
                  <label key={s} className="text-xs inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={poStatuses.has(s)}
                      onChange={()=>togglePoStatus(s)}
                    />
                    {s}
                  </label>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={()=>setPoStatuses(DEFAULT_STATUSES)}
                >
                  Reset
                </Button>
              </div>
            </div>

            {poLoading?(
              <div className="space-y-2">
                <Skeleton className="h-4 w-1/2"/>
                <Skeleton className="h-4 w-2/3"/>
                <Skeleton className="h-32 w-full"/>
              </div>
            ):(
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3 py-2 text-[12px] text-slate-600 border-b border-slate-200 flex items-center justify-between">
                  <span>Showing <b>{filteredPOs.length}</b> POs</span>
                  <span className="text-[11px] text-slate-500">Latest 300</span>
                </div>

                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-[12px]">
                      <tr>
                        <th className="text-left px-3 py-2">PO No</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Total</th>
                        <th className="text-left px-3 py-2">Created</th>
                        <th className="text-right px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPOs.length?filteredPOs.map((r)=>(
                        <tr key={r.id} className="border-t hover:bg-slate-50">
                          <td className="px-3 py-2 font-semibold text-slate-900">{r.po_no||"—"}</td>
                          <td className="px-3 py-2"><StatusPill status={r.status}/></td>
                          <td className="px-3 py-2 text-right tabular-nums">{money3(r.total||0)}</td>
                          <td className="px-3 py-2 text-[12px] text-slate-600">
                            {r.created_at?new Date(r.created_at).toLocaleString():"—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={()=>openPoId(r.id)}
                            >
                              Open
                            </Button>
                          </td>
                        </tr>
                      )):(
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-slate-600">
                            No purchase orders matched your filters/search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="h-px bg-gray-200"/>

          {/* Open existing PO (manual) */}
          <div>
            <div className="text-sm font-semibold text-slate-900">Open a PO directly</div>
            <div className="text-[12px] text-slate-600">Paste PO UUID or PO number.</div>

            <div className="mt-2 grid md:grid-cols-[1fr_auto] gap-2 items-center">
              <div className="relative">
                <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                <Input
                  className="pl-9"
                  value={poIdOrNo}
                  onChange={(e)=>setPoIdOrNo(e.target.value)}
                  onKeyDown={(e)=>{if(e?.key==="Enter") void openPoByIdOrNo();}}
                  placeholder="PO ID (UUID) or PO No (e.g. MFI/25/PO/00129)"
                />
              </div>
              <Button onClick={()=>void openPoByIdOrNo()}>Open</Button>
            </div>
          </div>

          <div className="h-px bg-gray-200"/>

          {/* Invoice → PO (existing flow) */}
          <div className="space-y-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">Create PO from Invoice</div>
              <div className="text-[12px] text-slate-600">
                Pick a verified invoice (optionally hide already-converted invoices).
              </div>
            </div>

            {/* Filters */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-sm flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={hideConverted}
                    onChange={(e)=>setHideConverted(e.target.checked)}
                  />
                  Hide invoices already converted to a PO
                </label>

                <div className="text-sm flex items-center gap-3 flex-wrap">
                  <span className="opacity-70">Statuses:</span>
                  {["Draft","Open","Verified","Approved","Closed","Cancelled"].map((s)=>(
                    <label key={s} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={statuses.has(s)}
                        onChange={()=>toggleStatus(s)}
                      />
                      {s}
                    </label>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={()=>{
                      setStatuses(new Set(["Open","Verified"]));
                      setHideConverted(true);
                      setQ("");
                    }}
                  >
                    Reset
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                  <Input
                    className="pl-9"
                    value={q}
                    onChange={(e)=>setQ(e.target.value)}
                    placeholder="Search by invoice no. or vendor…"
                  />
                </div>
                <Button variant="outline" onClick={loadInvoices} disabled={loading}>
                  <RefreshCw className="w-4 h-4 mr-1 text-blue-700"/>
                  Refresh
                </Button>
              </div>

              <div className="text-xs opacity-70">
                Showing <b>{afterSearch}</b> of <b>{total}</b>
                {hiddenByStatus>0?<> · hidden by status: {hiddenByStatus}</>:null}
                {hiddenByConverted>0?<> · hidden converted: {hiddenByConverted}</>:null}
                {hiddenBySearch>0?<> · hidden by search: {hiddenBySearch}</>:null}
              </div>
            </div>

            {/* Single searchable combobox (datalist) */}
            <div>
              <Label className="text-xs">Search &amp; pick invoice</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-600"/>
                <input
                  list="inv-datalist"
                  className="w-full border rounded px-3 py-2 pl-9"
                  placeholder={loading?"Loading…":"Start typing invoice or vendor…"}
                  value={combo}
                  onChange={(e)=>onComboChange(e.target.value)}
                  onKeyDown={onComboKeyDown}
                  disabled={loading||invOptions.length===0}
                />
              </div>

              <datalist id="inv-datalist">
                {invOptions.map((o)=>(
                  <option key={o.id} value={o.label}/>
                ))}
              </datalist>

              <div className="text-[11px] opacity-60 mt-1">
                Choose a suggestion to bind the invoice. Press Enter to pick the top match.
              </div>

              {loading&&(
                <div className="mt-3 space-y-2">
                  <Skeleton className="h-3 w-1/2"/>
                  <Skeleton className="h-3 w-1/3"/>
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <Button onClick={createPOFromInvoice} disabled={!invId||creating}>
                  <ClipboardCheck className="w-4 h-4 mr-2 text-emerald-700"/>
                  {creating?"Creating…":"Create PO"}
                </Button>
                <span className="text-xs opacity-70">
                  {invId?"Selected.":"No invoice selected."}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}