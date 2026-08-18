// src/components/submodules/dispensing/OrderPalletizationPanel.jsx
import React,{useCallback,useEffect,useState}from "react";
import {
  Boxes,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Percent,
  Package,
  Layers,
  ClipboardList,
}from "lucide-react";
import toast from "react-hot-toast";

import {supabase}from "../../../utils/supabaseClient";
import {Card}from "../../ui/card";
import Button from "../../ui/button";

const fmt3=(n)=>Number(n??0).toFixed(3);

const buildSummary=(rows)=>{
  if(!rows||rows.length===0)return null;

  let totalPutaway=0;
  let totalLive=0;
  let totalConsumed=0;

  rows.forEach((r)=>{
    totalPutaway+=Number(r.putaway_qty||0);
    totalLive+=Number(r.live_qty||0);
    totalConsumed+=Number(r.consumed_qty||0);
  });

  const totalConsumedPercent=totalPutaway>0
    ?(totalConsumed/totalPutaway)*100
    :0;

  return{
    labels_count:rows.length,
    total_putaway_qty:totalPutaway,
    total_live_qty:totalLive,
    total_consumed_qty:totalConsumed,
    total_consumed_percent:totalConsumedPercent,
    ebr_no:rows[0]?.ebr_no||null
  };
};

export default function OrderPalletizationPanel({serialCode,apoaNo,poCode}){
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [summary,setSummary]=useState(null);
  const [cards,setCards]=useState([]);

  const load=useCallback(async()=>{
    if(!serialCode||!apoaNo||!poCode){
      setSummary(null);
      setCards([]);
      return;
    }

    setLoading(true);
    setError("");
    try{
      const {data:cardRows,error:cardErr}=await supabase
        .from("vw_palletization_order_cards")
        .select("*")
        .eq("serial_code",serialCode)
        .eq("apoa_no",apoaNo)
        .eq("po_code",poCode)
        .order("label_uid",{ascending:true});

      if(cardErr)throw cardErr;

      const safeRows=cardRows||[];
      setCards(safeRows);
      setSummary(buildSummary(safeRows));
    }catch(e){
      console.error("Order palletization load error",e);
      setError(e?.message||"Failed to load palletization");
      setSummary(null);
      setCards([]);
    }finally{
      setLoading(false);
    }
  },[serialCode,apoaNo,poCode]);

  useEffect(()=>{
    load();
  },[load]);

  const handleRefresh=()=>{
    if(!serialCode||!apoaNo||!poCode){
      toast.error("Serial / APOA / PO not available");
      return;
    }
    load();
  };

  if(!serialCode||!apoaNo||!poCode){
    return(
      <Card className="p-3 mt-3">
        <div className="text-xs text-slate-500 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500"/>
          Palletization overview will appear once Serial / APOA / PO are available.
        </div>
      </Card>
    );
  }

  return(
    <div className="mt-3 space-y-3">
      {/* Header strip */}
      <div className="rounded-xl overflow-hidden border border-slate-200">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-3 py-2 flex items-center gap-2">
          <Boxes className="w-4 h-4"/>
          <div className="text-sm font-semibold">
            Palletization vs Dispensing — Order Overview
          </div>
          <div className="ml-auto flex items-center gap-2 text-[11px]">
            <span className="px-2 py-[2px] rounded-full bg-white/10 border border-white/30">
              Serial: <b>{serialCode}</b>
            </span>
            <span className="px-2 py-[2px] rounded-full bg-white/10 border border-white/30">
              APOA: <b>{apoaNo}</b>
            </span>
            <span className="px-2 py-[2px] rounded-full bg-white/10 border border-white/30">
              PO: <b>{poCode}</b>
            </span>
          </div>
        </div>

        <div className="bg-white px-3 py-2 flex items-center gap-2 border-t">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleRefresh}
            className="flex items-center gap-1 text-xs"
          >
            {loading?<Loader2 className="w-3 h-3 animate-spin"/>:<ClipboardList className="w-3 h-3"/>}
            <span>Refresh</span>
          </Button>

          {summary?.ebr_no&&(
            <span className="ml-auto text-[11px] text-slate-600">
              EBR No:{" "}
              <span className="font-semibold text-slate-800">
                {summary.ebr_no}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Error / loading */}
      {loading&&(
        <Card className="p-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin"/>
            Loading palletization order details…
          </div>
        </Card>
      )}

      {error&&(
        <Card className="p-3 border border-rose-200 bg-rose-50">
          <div className="flex items-center gap-2 text-xs text-rose-700">
            <AlertTriangle className="w-4 h-4"/>
            {error}
          </div>
        </Card>
      )}

      {/* Summary strip */}
      {summary&&!error&&(
        <Card className="p-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-600"/>
              <div>
                <div className="text-[11px] text-slate-500">Labels</div>
                <div className="text-sm font-semibold">
                  {summary.labels_count||0}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600"/>
              <div>
                <div className="text-[11px] text-slate-500">Put-away Qty</div>
                <div className="text-sm font-semibold">
                  {fmt3(summary.total_putaway_qty)}{" "}
                  <span className="text-[11px] text-slate-500">UOM mix</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600"/>
              <div>
                <div className="text-[11px] text-slate-500">Live Qty</div>
                <div className="text-sm font-semibold text-emerald-700">
                  {fmt3(summary.total_live_qty)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Percent className="w-4 h-4 text-amber-600"/>
              <div>
                <div className="text-[11px] text-slate-500">Consumed %</div>
                <div className="text-sm font-semibold text-amber-700">
                  {summary.total_consumed_percent!=null
                    ?summary.total_consumed_percent.toFixed(1)
                    :"0.0"}{" "}
                  %
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Label cards */}
      {cards.length>0&&!error&&(
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
          {cards.map((row)=>(
            <Card
              key={row.label_uid}
              className="p-3 border-slate-200 bg-white flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-slate-500 break-all">
                    {row.label_uid}
                  </div>
                  <div className="text-sm font-semibold text-slate-800">
                    {row.material_name||row.material_code||"Material"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {row.material_code} • Batch:{" "}
                    <span className="font-medium">
                      {row.item_batch_no||"-"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-[11px] mt-1">
                <div>
                  <div className="text-slate-500">Put-away</div>
                  <div className="font-semibold">
                    {fmt3(row.putaway_qty)}{" "}
                    <span className="text-[10px] text-slate-500">
                      {row.uom||""}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Live</div>
                  <div className="font-semibold text-emerald-700">
                    {fmt3(row.live_qty)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Consumed</div>
                  <div className="font-semibold text-amber-700">
                    {fmt3(row.consumed_qty)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">% Consumed</div>
                  <div className="font-semibold">
                    {row.consumed_percent!=null
                      ?row.consumed_percent.toFixed(1)
                      :"0.0"}{" "}
                    %
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loading&&!error&&summary&&!cards.length&&(
        <Card className="p-3">
          <div className="text-xs text-slate-500">
            No palletization labels found for this order.
          </div>
        </Card>
      )}
    </div>
  );
}
