// src/components/submodules/Procurement/PurchaseOrder.jsx
import React,{useEffect,useMemo,useRef,useState,useCallback}from"react";
import{useNavigate,useParams,useSearchParams,useLocation}from"react-router-dom";
import toast from"react-hot-toast";
import{
  ClipboardCheck,
  RefreshCw,
  Save,
  ShieldAlert,
  CheckCircle2,
  ExternalLink,
  ArrowLeft,
  Plus,
  Trash2,
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{Card}from"../../ui/card";
import Button from"../../ui/button";
import Input from"../../ui/input";
import Label from"../../ui/label";
import{Skeleton}from"../../ui/skeleton";
import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

// 👇 IMPORTANT: this must match where your RPC writes
const LINES_TABLE="purchase_order_lines";

const money3=(n)=>
  Number(n||0).toLocaleString(undefined,{
    minimumFractionDigits:3,
    maximumFractionDigits:3,
  });

const WhiteChip=({children})=>(
  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 text-blue-800 px-2 py-[2px] text-[11px] border border-white/70 shadow-sm">
    {children}
  </span>
);

const Chip=({color="blue",children})=>{
  const palette={
    blue:"border-blue-200 text-blue-700 shadow-[0_0_0_1px_rgba(59,130,246,0.05)]",
    gray:"border-gray-200 text-gray-700 shadow-[0_0_0_1px_rgba(0,0,0,0.03)]",
    green:"border-emerald-200 text-emerald-700 shadow-[0_0_0_1px_rgba(16,185,129,0.08)]",
    amber:"border-amber-200 text-amber-700 shadow-[0_0_0_1px_rgba(245,158,11,0.10)]",
  }[color];
  return(
    <span className={`inline-flex items-center gap-1 rounded-full border bg-white px-2 py-[2px] text-[11px] font-medium ${palette}`}>
      {children}
    </span>
  );
};

export default function PurchaseOrder(){
  const nav=useNavigate();
  const params=useParams();
  const[searchParams]=useSearchParams();
  const location=useLocation();

  // Accept :poId or :id or ?po_id / ?id or navigation state
  const poId=
    params.poId||
    params.id||
    searchParams.get("po_id")||
    searchParams.get("id")||
    location.state?.poId||
    location.state?.id||
    null;

  const[loading,setLoading]=useState(true);
  const[saving,setSaving]=useState(false);
  const[notFound,setNotFound]=useState(false);

  const[poNo,setPoNo]=useState("");
  const[status,setStatus]=useState("Open");
  const[vendorSnapshot,setVendorSnapshot]=useState(null);
  const[createdAt,setCreatedAt]=useState(null);

  const[materials,setMaterials]=useState([]);
  const matById=useMemo(()=>new Map(materials.map((m)=>[m.id,m])),[materials]);

  // row: { key, material_id, code, name, unit, qty, rate }
  const[rows,setRows]=useState([]);
  const keyRef=useRef(1);
  const newKey=()=>keyRef.current++;

  // invalid rows (by key)
  const[invalid,setInvalid]=useState(new Set());

  const subtotal=useMemo(
    ()=>rows.reduce((s,r)=>s+Number(r.qty||0)*Number(r.rate||0),0),
    [rows]
  );

  const isLocked=status==="Closed"||status==="Cancelled";
  const hasRealLines=rows.some((r)=>!!r.material_id);

  const load=useCallback(async()=>{
    if(!poId){
      setLoading(false);
      setNotFound(true);
      return;
    }

    setLoading(true);
    setNotFound(false);

    try{
      // Load header + materials in parallel
      const[hdrRes,matRes]=await Promise.all([
        supabase
          .from("purchase_orders")
          .select("id,po_no,status,total,tax,created_at,vendor_snapshot")
          .eq("id",poId)
          .maybeSingle(),
        supabase
          .from("materials")
          .select("id,code,name,unit,rate,status")
          .order("code"),
      ]);

      if(hdrRes.error) throw hdrRes.error;
      if(matRes.error) throw matRes.error;

      const hdr=hdrRes.data||null;
      if(!hdr?.id){
        setNotFound(true);
        setPoNo("");
        setStatus("Open");
        setVendorSnapshot(null);
        setCreatedAt(null);
        setRows([]);
        return;
      }

      const mats=matRes.data||[];
      setMaterials(mats);
      const matMap=new Map(mats.map((m)=>[m.id,m]));

      // Load lines WITHOUT join
      const lineResRaw=await supabase
        .from(LINES_TABLE)
        .select("line_no,material_id,description,unit,qty,rate,amount")
        .eq("po_id",poId)
        .order("line_no",{ascending:true});

      let lineData=[];
      if(lineResRaw.error){
        if(lineResRaw.error.code==="42P01"){
          // eslint-disable-next-line no-console
          console.warn(`[PO] table ${LINES_TABLE} not found; showing no lines`);
          toast.error(`Missing table: ${LINES_TABLE}. Create it to enable lines.`);
        }else{
          throw lineResRaw.error;
        }
      }else{
        lineData=lineResRaw.data||[];
      }

      setPoNo(hdr.po_no||"");
      setStatus(hdr.status||"Open");
      setVendorSnapshot(hdr.vendor_snapshot||null);
      setCreatedAt(hdr.created_at||null);

      // Deterministic mapping (sorted by line_no already)
      const mapped=lineData.map((r)=>{ 
        const m=matMap.get(r.material_id)||{};
        return{
          key:newKey(),
          material_id:r.material_id||"",
          code:m.code||"",
          name:r.description||m.name||"",
          unit:r.unit||m.unit||"",
          qty:Number(r.qty||0),
          rate:Number(r.rate||0),
        };
      });

      setRows(mapped);
      setInvalid(new Set());
    }catch(e){
      // eslint-disable-next-line no-console
      console.error(e);
      toast.error(e?.message||"Failed to load PO");
      setNotFound(true);
    }finally{
      setLoading(false);
    }
  },[poId]);

  useEffect(()=>{
    void load();
  },[load,location.key]);

  const addEmptyLine=()=>
    setRows((list)=>[
      ...list,
      {key:newKey(),material_id:"",code:"",name:"",unit:"",qty:1,rate:0},
    ]);

  const removeLine=(key)=>{
    setRows((list)=>list.filter((r)=>r.key!==key));
    setInvalid((set)=>{
      const next=new Set(set);
      next.delete(key);
      return next;
    });
  };

  const onPickMaterial=(key,matId)=>
    setRows((list)=>
      list.map((r)=>{
        if(r.key!==key) return r;
        if(!matId){
          return{...r,material_id:"",code:"",name:"",unit:"",rate:0};
        }
        const m=matById.get(matId)||{};
        return{
          ...r,
          material_id:matId,
          code:m.code||"",
          name:m.name||"",
          unit:m.unit||"",
          rate:Number(m.rate||0),
        };
      })
    );

  const updateQty=(key,val)=>
    setRows((list)=>list.map((r)=>(r.key===key?{...r,qty:Number(val||0)}:r)));
  const updateRate=(key,val)=>
    setRows((list)=>list.map((r)=>(r.key===key?{...r,rate:Number(val||0)}:r)));
  const updateUnit=(key,val)=>
    setRows((list)=>list.map((r)=>(r.key===key?{...r,unit:val}:r)));

  const validateRow=(r)=>{
    const issues=[];
    if(!r.material_id) issues.push("Material is required");
    if(!r.unit) issues.push("Unit is required");
    if(!(Number(r.qty)>0)) issues.push("Qty must be > 0");
    if(!(Number(r.rate)>=0)) issues.push("Rate must be ≥ 0");
    return{ok:issues.length===0,issues};
  };

  const validateAll=()=>{
    const bad=new Set();
    let firstMsg=null;
    for(const r of rows){
      const v=validateRow(r);
      if(!v.ok){
        bad.add(r.key);
        if(!firstMsg) firstMsg=`Line for “${r.code||r.name||"—"}”: ${v.issues[0]}`;
      }
    }
    setInvalid(bad);
    return{ok:bad.size===0,firstMsg};
  };

  const savePO=async()=>{
    if(saving) return;
    setSaving(true);

    const run=async()=>{
      if(!poId) throw new Error("Missing PO id");
      if(notFound) throw new Error("PO not found or no access");

      const{ok,firstMsg}=validateAll();
      if(!ok) throw new Error(firstMsg||"Fix invalid lines before saving");

      const valid=rows.filter((r)=>!!r.material_id);

      // Delete old (ignore missing table)
      const del=await supabase.from(LINES_TABLE).delete().eq("po_id",poId);
      if(del.error&&del.error.code!=="42P01") throw del.error;

      // Insert new
      if(valid.length>0){
        const payload=valid.map((r,idx)=>({
          po_id:poId,
          line_no:idx+1,
          material_id:r.material_id,
          description:r.name,
          unit:r.unit,
          qty:r.qty,
          rate:r.rate,
          amount:Number(r.qty||0)*Number(r.rate||0),
        }));
        const ins=await supabase.from(LINES_TABLE).insert(payload);
        if(ins.error) throw ins.error;
      }

      // Update header totals + status
      const upd=await supabase
        .from("purchase_orders")
        .update({tax:0,total:subtotal,status})
        .eq("id",poId);
      if(upd.error) throw upd.error;

      return true;
    };

    const p=run();
    toast.promise(
      p,
      {
        loading:"Saving PO…",
        success:()=>`PO ${poNo||""} saved`,
        error:(e)=>e?.message||"Failed to save PO",
      },
      {id:"save-po"}
    );

    try{
      await p;
    }finally{
      setSaving(false);
    }
  };

  const transition=async(next)=>{
    if(next===status) return;
    setStatus(next);
    await savePO();
  };

  const ActionButtons=()=>{
    if(status==="Closed"||status==="Cancelled"){
      return(
        <Button onClick={()=>transition("Open")} disabled={saving||loading} className="gap-1">
          Reopen
        </Button>
      );
    }
    return(
      <>
        <Button
          onClick={savePO}
          disabled={saving||loading||(!hasRealLines&&rows.length>0)}
          className="gap-1"
          title={!hasRealLines&&rows.length>0?"Pick a material on at least one line":"Save"}
        >
          <Save className="w-4 h-4"/>
          {saving?"Saving…":"Save PO"}
        </Button>

        {status==="Open"&&(
          <Button
            variant="outline"
            onClick={()=>transition("Verified")}
            disabled={saving||loading}
            className="gap-1"
          >
            Verify
          </Button>
        )}

        {(status==="Open"||status==="Verified")&&(
          <Button
            variant="outline"
            onClick={()=>transition("Approved")}
            disabled={saving||loading}
            className="gap-1"
          >
            <ClipboardCheck className="w-4 h-4 text-emerald-700"/> Approve
          </Button>
        )}

        {status==="Approved"&&(
          <Button
            variant="outline"
            onClick={()=>transition("Closed")}
            disabled={saving||loading}
            className="gap-1"
          >
            Close
          </Button>
        )}

        {(status==="Open"||status==="Verified"||status==="Approved")&&(
          <Button
            variant="outline"
            onClick={()=>transition("Cancelled")}
            disabled={saving||loading}
            className="gap-1"
          >
            Cancel
          </Button>
        )}
      </>
    );
  };

  const refresh=async()=>{
    void load();
  };

  if(!poId){
    return(
      <Card className="p-4">
        <div className="text-sm">
          No PO selected. Open from the list or create a PO from an invoice.
        </div>
      </Card>
    );
  }

  if(notFound&&!loading){
    return(
      <Card className="p-4">
        <div className="text-sm font-semibold text-slate-900">Purchase Order not found</div>
        <div className="text-sm text-slate-600 mt-1">
          This PO id may be invalid, deleted, or blocked by permissions/RLS.
        </div>
        <div className="mt-3 flex gap-2">
          <Button variant="outline" onClick={()=>nav(-1)} className="gap-1">
            <ArrowLeft className="w-4 h-4 text-blue-700"/> Back
          </Button>
          <Button variant="outline" onClick={refresh} className="gap-1">
            <RefreshCw className="w-4 h-4 text-blue-700"/> Retry
          </Button>
        </div>
      </Card>
    );
  }

  return(
    <div className="mx-auto max-w-[1100px] px-4 md:px-6 py-4 md:py-6 space-y-4">
      <div className="rounded-2xl overflow-hidden shadow-sm border border-blue-900/10">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 md:px-6 py-4 flex items-center gap-3">
          <ExternalLink className="w-5 h-5 opacity-90"/>
          <div>
            <div className="text-lg md:text-xl font-semibold">Purchase Order</div>
            <div className="text-xs md:text-sm opacity-90">Inline editing · validation · schema-safe save</div>
          </div>
          <div className="ml-auto text-xs md:text-sm flex items-center gap-2">
            <WhiteChip>#{poNo||"—"}</WhiteChip>
            <WhiteChip>{createdAt?new Date(createdAt).toLocaleString():"—"}</WhiteChip>
          </div>
        </div>

        {/* Learning usage + completion */}
        <div className="px-4 md:px-6 py-3 bg-white border-b">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
            <div className="text-xs md:text-sm text-slate-700">
              <div className="font-semibold text-slate-900">Learning usage</div>
              <div className="opacity-80">
                Review PO lines, verify totals, then move status Open → Verified → Approved → Closed.
              </div>
            </div>
            <div className="flex justify-end">
              <CompleteLearningStepButton flowKey="procurement" stepId="purchase-order"/>
            </div>
          </div>
        </div>

        <Card className="p-4 md:p-5 rounded-t-none">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={()=>nav(-1)} className="gap-1">
              <ArrowLeft className="w-4 h-4 text-blue-700"/> Back
            </Button>

            <Button
              variant="outline"
              onClick={refresh}
              className="gap-1"
              disabled={loading}
              title="Reload"
            >
              <RefreshCw className={`w-4 h-4 ${loading?"animate-spin":""} text-blue-700`}/>
              Refresh
            </Button>

            <div className="ml-auto flex items-center gap-2">
              {status==="Cancelled"?(
                <Chip color="amber"><ShieldAlert className="w-3 h-3"/> {status}</Chip>
              ):status==="Closed"?(
                <Chip color="blue"><CheckCircle2 className="w-3 h-3"/> {status}</Chip>
              ):(
                <Chip color="green"><CheckCircle2 className="w-3 h-3"/> {status||"Open"}</Chip>
              )}

              <select
                className="border rounded px-2 py-1 bg-white text-sm"
                value={status}
                onChange={(e)=>setStatus(e.target.value)}
                disabled={isLocked}
              >
                {["Open","Verified","Approved","Closed","Cancelled"].map((s)=>(
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <ActionButtons/>
            </div>
          </div>

          <div className="mt-4 grid sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Vendor</Label>
              <div className="px-3 py-2 border rounded bg-white">
                {vendorSnapshot?.name||"—"}
                <div className="text-[11px] opacity-70">
                  {vendorSnapshot?.email||"—"} · {vendorSnapshot?.phone||"—"}
                </div>
              </div>
            </div>
            <div>
              <Label className="text-xs">PO Number</Label>
              <Input readOnly value={poNo||""}/>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-2">
              <Label className="text-sm">Lines</Label>
              <Button
                variant="outline"
                onClick={addEmptyLine}
                className="gap-1"
                disabled={isLocked}
                title={isLocked?"Reopen to add lines":"Add a new line"}
              >
                <Plus className="w-4 h-4 text-blue-700"/> Add Line
              </Button>
            </div>

            <Card className="p-0 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50/80">
                  <tr>
                    <th className="text-left p-2 w-[220px]">Material</th>
                    <th className="text-left p-2">Description</th>
                    <th className="text-left p-2 w-24">Unit</th>
                    <th className="text-right p-2 w-28">Qty</th>
                    <th className="text-right p-2 w-32">Rate (INR)</th>
                    <th className="text-right p-2 w-32">Amount (INR)</th>
                    <th className="p-2 w-12"></th>
                  </tr>
                </thead>

                <tbody>
                  {loading&&(
                    <>
                      {Array.from({length:5}).map((_,i)=>(
                        <tr key={`sk-${i}`}>
                          <td className="p-2"><Skeleton className="h-4 w-52"/></td>
                          <td className="p-2"><Skeleton className="h-4 w-64"/></td>
                          <td className="p-2"><Skeleton className="h-4 w-12"/></td>
                          <td className="p-2 text-right"><Skeleton className="h-4 w-16 ml-auto"/></td>
                          <td className="p-2 text-right"><Skeleton className="h-4 w-20 ml-auto"/></td>
                          <td className="p-2 text-right"><Skeleton className="h-4 w-24 ml-auto"/></td>
                          <td className="p-2"></td>
                        </tr>
                      ))}
                    </>
                  )}

                  {!loading&&rows.length===0&&(
                    <tr>
                      <td colSpan={7} className="p-6 text-center opacity-60">
                        No lines on this PO.
                      </td>
                    </tr>
                  )}

                  {!loading&&rows.map((r)=>{
                    const amount=Number(r.qty||0)*Number(r.rate||0);
                    const bad=invalid.has(r.key);
                    const badCls=bad?"border-rose-300 focus:ring-rose-200":"";
                    return(
                      <tr key={r.key} className="border-t align-top">
                        <td className="p-2">
                          <select
                            className={`border rounded px-2 py-1 w-full bg-white ${badCls}`}
                            value={r.material_id||""}
                            disabled={isLocked}
                            onChange={(e)=>onPickMaterial(r.key,e.target.value)}
                          >
                            <option value="">— Select material —</option>
                            {materials.map((m)=>(
                              <option key={m.id} value={m.id}>
                                {m.code} · {m.name}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="p-2">
                          <Input
                            value={r.name}
                            onChange={(e)=>setRows((list)=>
                              list.map((x)=>x.key===r.key?{...x,name:e.target.value}:x)
                            )}
                            disabled={isLocked}
                            className={badCls}
                          />
                        </td>

                        <td className="p-2 w-24">
                          <Input
                            value={r.unit}
                            onChange={(e)=>updateUnit(r.key,e.target.value)}
                            disabled={isLocked}
                            className={badCls}
                          />
                        </td>

                        <td className="p-2 w-28 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={r.qty}
                            onChange={(e)=>updateQty(r.key,e.target.value)}
                            className={`text-right ${badCls}`}
                            disabled={isLocked}
                          />
                        </td>

                        <td className="p-2 w-32 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={r.rate}
                            onChange={(e)=>updateRate(r.key,e.target.value)}
                            className={`text-right ${badCls}`}
                            disabled={isLocked}
                          />
                        </td>

                        <td className="p-2 w-32 text-right font-mono">
                          {money3(amount)}
                        </td>

                        <td className="p-2 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={()=>removeLine(r.key)}
                            title="Remove"
                            disabled={isLocked}
                          >
                            <Trash2 className="w-4 h-4 text-rose-600"/>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="border-t">
                    <td colSpan={4}></td>
                    <td className="p-2 text-right font-semibold">Subtotal</td>
                    <td className="p-2 text-right font-bold">{money3(subtotal)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </Card>

            <div className="text-[11px] opacity-70">
              Validation: material &amp; unit required, qty &gt; 0, rate ≥ 0.
              Invalid rows are highlighted; save is blocked until they’re fixed.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}