// ✅ File: src/components/submodules/weighingbalance/MonthlyCalibrationMaster.jsx
import React,{useEffect,useState}from "react";
import toast from "react-hot-toast";
import {
  Box,
  Pencil,
  Save,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  CalendarClock,
  Info,
  UserCircle2
}from "lucide-react";
import Select from "react-select";

import {supabase}from "../../../utils/supabaseClient";

/* ----------------------------- helpers ----------------------------- */

const handleDisplayField=(fieldValue)=>{
  if(fieldValue===null||fieldValue===undefined)return"N/A";
  const num=Number(fieldValue);
  if(Number.isNaN(num))return String(fieldValue);
  return num.toFixed(3);
};

const formatDateTime=(d)=>{
  if(!d)return"-";
  try{
    const dt=new Date(d);
    if(Number.isNaN(dt.getTime()))return d;
    return`${dt.toISOString().slice(0,10)} ${dt.toISOString().slice(11,16)}`;
  }catch{
    return d;
  }
};

const formatDate=(d)=>{
  if(!d)return"-";
  try{
    const dt=new Date(d);
    if(Number.isNaN(dt.getTime()))return d;
    return dt.toISOString().slice(0,10);
  }catch{
    return d;
  }
};

// traffic-light badge based on age in days
const calibrationAgeBadge=(rawDays)=>{
  const num=Number(rawDays);
  if(!Number.isFinite(num)){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-500">
        <AlertTriangle size={14} />
        No Records
      </span>
    );
  }

  if(num<30){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 text-green-800">
        <CheckCircle2 size={14} />
        {num} d
      </span>
    );
  }

  if(num<=60){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800">
        <AlertTriangle size={14} />
        {num} d
      </span>
    );
  }

  return(
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-800">
      <AlertTriangle size={14} />
      {num} d
    </span>
  );
};

// compute coverage + age from log table (balance_monthly_calibration_log)
const computeCoverageMap=(logs)=>{
  const map={};
  const now=new Date();

  (logs||[]).forEach((log)=>{
    const id=log.balance_calibration_id;
    if(!id)return;

    const createdAt=log.created_at?new Date(log.created_at):null;

    if(!map[id]){
      map[id]={
        totalLogs:0,
        lastLogDate:null,
        lastVerifiedDate:null,
        lastVerifiedStatus:null
      };
    }

    const entry=map[id];
    entry.totalLogs+=1;

    if(createdAt&&(!entry.lastLogDate||createdAt>entry.lastLogDate)){
      entry.lastLogDate=createdAt;
    }

    if(
      log.verification_status==="verified"&&
      createdAt&&
      (!entry.lastVerifiedDate||createdAt>entry.lastVerifiedDate)
    ){
      entry.lastVerifiedDate=createdAt;
      entry.lastVerifiedStatus=log.verification_status;
    }
  });

  Object.keys(map).forEach((id)=>{
    const e=map[id];
    const base=e.lastVerifiedDate||e.lastLogDate;
    if(base){
      const diffMs=now.getTime()-base.getTime();
      const days=Math.floor(diffMs/(1000*60*60*24));
      e.daysSinceLast=days;
    }else{
      e.daysSinceLast=null;
    }
  });

  return map;
};

// small badge/color for summary cards based on max age across fleet
const fleetAgeSummary=(balancesWithLogs)=>{
  const ages=(balancesWithLogs||[])
    .map((b)=>Number(b.days_since_last_calibration))
    .filter((n)=>Number.isFinite(n));

  if(!ages.length){
    return{
      colorClass:"bg-slate-300",
      label:"No dated records"
    };
  }

  const maxAge=Math.max(...ages);
  if(maxAge<30){
    return{
      colorClass:"bg-green-500",
      label:`Max ${maxAge} d (OK)`
    };
  }
  if(maxAge<=60){
    return{
      colorClass:"bg-amber-500",
      label:`Max ${maxAge} d (Watch)`
    };
  }
  return{
    colorClass:"bg-red-500",
    label:`Max ${maxAge} d (Overdue)`
  };
};

/* --------------------------- component --------------------------- */

const MonthlyCalibrationMaster=()=>{
  const [balances,setBalances]=useState([]);
  const [logs,setLogs]=useState([]);
  const [loading,setLoading]=useState(true);

  const [editingId,setEditingId]=useState(null);
  const [formData,setFormData]=useState({});
  const [selectedBalance,setSelectedBalance]=useState(null);
  const [searchTerm,setSearchTerm]=useState("");
  const [coverageFilter,setCoverageFilter]=useState("ALL"); // ALL | WITH_LOGS | NO_LOGS
  const [activeTab,setActiveTab]=useState("VIEW"); // VIEW | QA | LOG

  const [errorMessage,setErrorMessage]=useState("");

  useEffect(()=>{
    fetchBalances();
  },[]);

  const fetchBalances=async()=>{
    setLoading(true);
    setErrorMessage("");

    try{
      // 1) core spec from view (vw_balance_monthly_calibration)
      const {data,error}=await supabase
        .from("vw_balance_monthly_calibration")
        .select("*")
        .order("balance_id");

      if(error)throw error;

      const baseRows=data||[];
      const ids=baseRows.map((b)=>b.id).filter(Boolean);

      // 2) logs from balance_monthly_calibration_log
      let fetchedLogs=[];
      let coverageMap={};

      if(ids.length){
        const {data:logData,error:logErr}=await supabase
          .from("balance_monthly_calibration_log")
          .select(`
            id,
            balance_calibration_id,
            created_at,
            updated_at,
            verification_status,
            user_id,
            secondary_verifier_id,
            ecc_acceptance,
            linearity_acceptance,
            sd_value,
            rsd_value,
            uncertainty_value,
            repeatability_5,
            repeatability_50,
            repeatability_100
          `)
          .in("balance_calibration_id",ids);

        if(logErr)throw logErr;
        fetchedLogs=logData||[];
        coverageMap=computeCoverageMap(fetchedLogs);
      }

      setLogs(fetchedLogs);

      // 3) merge coverage into base rows
      const merged=baseRows.map((b)=>{
        const cov=coverageMap[b.id]||{};
        return{
          ...b,
          total_logs:cov.totalLogs||0,
          last_log_date:cov.lastLogDate?cov.lastLogDate.toISOString():null,
          last_verified_date:cov.lastVerifiedDate?cov.lastVerifiedDate.toISOString():null,
          days_since_last_calibration:cov.daysSinceLast
        };
      });

      setBalances(merged);
    }catch(err){
      console.error("Error fetching monthly calibration:",err);
      const msg=err?.message||"Error loading data";
      setErrorMessage(msg);
      toast.error("Error loading data");
    }finally{
      setLoading(false);
    }
  };

  const handleEdit=(id)=>{
    setEditingId(id);
    const row=balances.find((b)=>b.id===id);
    if(!row){
      setFormData({});
      return;
    }
    setFormData({
      eccentricity_limit:row.eccentricity_limit||0,
      linearity_limit:row.linearity_limit||0,
      repeatability_limit:row.repeatability_limit||0,
      uncertainty_limit:row.uncertainty_limit||0,
      eccentricity_range_kg:row.eccentricity_range_kg||0,
      linearity_range_kg:row.linearity_range_kg||0,
      repeatability_range_kg:row.repeatability_range_kg||0,
      uncertainty_range_kg:row.uncertainty_range_kg||0
    });
  };

  // 🔹 Configure button: jump to QA tab for this balance & open edit mode
  const handleConfigure=(row)=>{
    setSelectedBalance(row.balance_uid||null);
    setActiveTab("QA");
    handleEdit(row.id);
  };

  const handleInputChange=(field,value)=>{
    setFormData((prev)=>({
      ...prev,
      [field]:parseFloat(value)||0
    }));
  };

  const handleSave=async(id)=>{
    await toast.promise(
      supabase
        .from("balance_monthly_calibration")
        .update(formData)
        .eq("id",id),
      {
        loading:"Saving...",
        success:"Updated successfully",
        error:"Update failed"
      }
    );
    setEditingId(null);
    fetchBalances();
  };

  const filteredBalances=(balances||[])
    .filter((b)=>{
      if(!selectedBalance)return true;
      return b.balance_uid===selectedBalance;
    })
    .filter((b)=>{
      if(coverageFilter==="ALL")return true;
      const hasLogs=Number(b.total_logs||0)>0;
      if(coverageFilter==="WITH_LOGS")return hasLogs;
      if(coverageFilter==="NO_LOGS")return !hasLogs;
      return true;
    })
    .filter((b)=>{
      const q=searchTerm.trim().toLowerCase();
      if(!q)return true;
      const hay=[
        b.balance_id||"",
        b.description||"",
        String(b.capacity||"")
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });

  const totalCount=balances.length;
  const withLogs=(balances||[]).filter((b)=>Number(b.total_logs||0)>0);
  const withLogsCount=withLogs.length;
  const noLogsCount=totalCount-withLogsCount;
  const fleetAge=fleetAgeSummary(withLogs);

  // logs grouped for Log Explorer
  const logsByBalance={};
  (logs||[]).forEach((log)=>{
    const bid=log.balance_calibration_id;
    if(!bid)return;
    if(!logsByBalance[bid])logsByBalance[bid]=[];
    logsByBalance[bid].push(log);
  });

  return(
    <div className="p-4 max-w-7xl mx-auto">
      {/* header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold flex items-center gap-2 text-blue-700">
          <Box className="text-blue-600" />
          Monthly Calibration Master
        </h2>
      </div>

      {/* top summary grid with age badges */}
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <div className="border rounded-md p-3 bg-slate-50">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-1 mb-1">
            <Info size={14} />
            Fleet
          </div>
          <div className="text-lg font-bold text-slate-900">
            {totalCount}
          </div>
          <div className="text-[11px] text-slate-500">
            Total balances with monthly calibration specification.
          </div>
        </div>
        <div className="border rounded-md p-3 bg-green-50">
          <div className="text-xs font-semibold text-green-700 flex items-center gap-1 mb-1">
            <CheckCircle2 size={14} />
            With Records
          </div>
          <div className="text-lg font-bold text-green-900">
            {withLogsCount}
          </div>
          <div className="text-[11px] text-green-700/80">
            Balances having at least one monthly calibration log.
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px]">
            <span className={`h-2 w-2 rounded-full ${fleetAge.colorClass}`} />
            <span>{fleetAge.label}</span>
          </div>
        </div>
        <div className="border rounded-md p-3 bg-amber-50">
          <div className="text-xs font-semibold text-amber-700 flex items-center gap-1 mb-1">
            <AlertTriangle size={14} />
            No Records
          </div>
          <div className="text-lg font-bold text-amber-900">
            {noLogsCount}
          </div>
          <div className="text-[11px] text-amber-700/80">
            Balances with no monthly calibration execution logged.
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px]">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span>Action required</span>
          </div>
        </div>
      </div>

      {/* filters */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          {/* coverage filter */}
          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-700">
              Coverage
            </label>
            <select
              value={coverageFilter}
              onChange={(e)=>setCoverageFilter(e.target.value)}
              className="border rounded px-2 py-1 text-sm min-w-[140px]"
            >
              <option value="ALL">All balances</option>
              <option value="WITH_LOGS">With records</option>
              <option value="NO_LOGS">No records</option>
            </select>
          </div>

          {/* balance select */}
          <div className="w-full md:w-72">
            <label className="block text-xs font-semibold mb-1 flex items-center gap-1 text-slate-700">
              <Search size={14} className="text-blue-600" />
              Search Balance
            </label>
            <Select
              options={balances.map((b)=>({
                value:b.balance_uid,
                label:`${b.balance_id} - ${b.description}`
              }))}
              onChange={(selected)=>setSelectedBalance(selected?.value||null)}
              isClearable
              placeholder="Select a balance to filter..."
              classNamePrefix="dx-select"
            />
          </div>

          {/* text search */}
          <div className="w-full md:w-64">
            <label className="block text-xs font-semibold mb-1 text-slate-700">
              Text Search
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-2 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e)=>setSearchTerm(e.target.value)}
                placeholder="ID / Description / Capacity…"
                className="pl-7 pr-2 py-1.5 border rounded w-full text-sm"
              />
            </div>
          </div>
        </div>

        {/* refresh */}
        <button
          onClick={fetchBalances}
          disabled={loading}
          className="inline-flex items-center gap-2 text-sm bg-blue-600 text-white px-3 py-1.5 rounded disabled:opacity-60"
        >
          {loading?(
            <RefreshCw className="animate-spin" size={16} />
          ):(
            <RefreshCw size={16} />
          )}
          Refresh
        </button>
      </div>

      {/* error */}
      {errorMessage&&(
        <div className="mb-3 text-sm text-red-600">
          {errorMessage}
        </div>
      )}

      {/* tabs: View / QA / Log Explorer */}
      <div className="mb-3 border-b border-slate-200">
        <div className="inline-flex gap-2 text-sm">
          <button
            type="button"
            onClick={()=>setActiveTab("VIEW")}
            className={`px-3 py-1.5 rounded-t ${
              activeTab==="VIEW"
                ?"bg-white border border-b-white border-slate-200 font-semibold text-blue-700"
                :"text-slate-600 hover:text-slate-800"
            }`}
          >
            View Mode
          </button>
          <button
            type="button"
            onClick={()=>setActiveTab("QA")}
            className={`px-3 py-1.5 rounded-t ${
              activeTab==="QA"
                ?"bg-white border border-b-white border-slate-200 font-semibold text-blue-700"
                :"text-slate-600 hover:text-slate-800"
            }`}
          >
            QA Settings
          </button>
          <button
            type="button"
            onClick={()=>setActiveTab("LOG")}
            className={`px-3 py-1.5 rounded-t ${
              activeTab==="LOG"
                ?"bg-white border border-b-white border-slate-200 font-semibold text-blue-700"
                :"text-slate-600 hover:text-slate-800"
            }`}
          >
            Log Explorer
          </button>
        </div>
      </div>

      {/* -------------------------- VIEW TAB -------------------------- */}
      {activeTab==="VIEW"&&(
        <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
          <table className="w-full text-xs">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th className="border p-2">Balance ID</th>
                <th className="border p-2">Description</th>
                <th className="border p-2">Capacity (Kg)</th>
                <th className="border p-2">Total Records</th>
                <th className="border p-2">Last Verified / Log</th>
                <th className="border p-2">Calibration Age</th>
                <th className="border p-2">Coverage</th>
                {/* 🔹 New QA Settings column */}
                <th className="border p-2">QA Settings</th>
              </tr>
            </thead>
            <tbody>
              {loading?(
                <tr>
                  <td colSpan={8} className="p-4 text-center text-gray-400">
                    <RefreshCw className="animate-spin inline mr-2" />
                    Loading balances...
                  </td>
                </tr>
              ):filteredBalances.length===0?(
                <tr>
                  <td colSpan={8} className="p-4 text-center text-gray-400">
                    No balances match the selected filters.
                  </td>
                </tr>
              ):(
                filteredBalances.map((b)=>(
                  <tr key={b.id} className="even:bg-gray-50 text-center">
                    <td className="border p-2 font-medium text-blue-700">
                      {b.balance_id}
                    </td>
                    <td className="border p-2 text-left">
                      {b.description}
                    </td>
                    <td className="border p-2">
                      {b.capacity}
                    </td>
                    <td className="border p-2">
                      {b.total_logs||0}
                    </td>
                    <td className="border p-2">
                      <span className="inline-flex items-center gap-1 justify-center">
                        <CalendarClock size={14} className="text-slate-500" />
                        {formatDate(b.last_verified_date||b.last_log_date)}
                      </span>
                    </td>
                    <td className="border p-2">
                      {calibrationAgeBadge(b.days_since_last_calibration)}
                    </td>
                    <td className="border p-2">
                      {Number(b.total_logs||0)>0?(
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 text-green-800">
                          <CheckCircle2 size={14} />
                          Covered
                        </span>
                      ):(
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                          <AlertTriangle size={14} />
                          No Records
                        </span>
                      )}
                    </td>
                    {/* 🔹 Configure button cell */}
                    <td className="border p-2">
                      <button
                        type="button"
                        onClick={()=>handleConfigure(b)}
                        className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                      >
                        Configure
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="px-3 py-2 text-[11px] text-slate-500 flex gap-2 items-start">
            <Info size={12} className="mt-0.5" />
            <span>
              View Mode summarizes monthly calibration coverage using specification from
              <span className="font-semibold"> balance_monthly_calibration</span> and execution logs from
              <span className="font-semibold"> balance_monthly_calibration_log</span>. Age is based on the last verified or last recorded run.
            </span>
          </div>
        </div>
      )}

      {/* -------------------------- QA TAB -------------------------- */}
      {activeTab==="QA"&&(
        <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
          <table className="w-full text-xs">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th className="border p-2">Balance ID</th>
                <th className="border p-2">Description</th>
                <th className="border p-2">Capacity (Kg)</th>
                <th className="border p-2">Eccentricity %</th>
                <th className="border p-2">Ecc. Range (Kg)</th>
                <th className="border p-2">Linearity %</th>
                <th className="border p-2">Lin. Range (Kg)</th>
                <th className="border p-2">Repeatability %</th>
                <th className="border p-2">Rept. Range (Kg)</th>
                <th className="border p-2">Uncertainty %</th>
                <th className="border p-2">Uncrt. Range (Kg)</th>
                <th className="border p-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading?(
                <tr>
                  <td colSpan={12} className="p-4 text-center text-gray-400">
                    <RefreshCw className="animate-spin inline mr-2" /> Loading balances...
                  </td>
                </tr>
              ):filteredBalances.length===0?(
                <tr>
                  <td colSpan={12} className="p-4 text-center text-gray-400">
                    No balances match the selected filters.
                  </td>
                </tr>
              ):(
                filteredBalances.map((b)=>(
                  <tr
                    key={b.id}
                    className={`even:bg-gray-50 text-center ${
                      editingId===b.id?"bg-blue-50/40":""
                    }`}
                  >
                    <td className="border p-2 font-medium text-blue-700">
                      {b.balance_id}
                    </td>
                    <td className="border p-2 text-left">
                      {b.description}
                    </td>
                    <td className="border p-2">
                      {b.capacity}
                    </td>

                    {[
                      "eccentricity_limit",
                      "linearity_limit",
                      "repeatability_limit",
                      "uncertainty_limit"
                    ].map((field,idx)=>(
                      <td key={idx} className="border p-2">
                        {editingId===b.id?(
                          <input
                            type="number"
                            className="w-20 border p-1 rounded text-center"
                            value={formData[field]??0}
                            onChange={(e)=>handleInputChange(field,e.target.value)}
                          />
                        ):(
                          handleDisplayField(b[field])
                        )}
                      </td>
                    ))}

                    {[
                      "eccentricity_range_kg",
                      "linearity_range_kg",
                      "repeatability_range_kg",
                      "uncertainty_range_kg"
                    ].map((field,idx)=>(
                      <td key={idx} className="border p-2">
                        {handleDisplayField(b[field])}
                      </td>
                    ))}

                    <td className="border p-2">
                      {editingId===b.id?(
                        <button
                          onClick={()=>handleSave(b.id)}
                          className="inline-flex items-center gap-1 text-green-600 text-xs"
                        >
                          <Save size={14} /> Save
                        </button>
                      ):(
                        <button
                          onClick={()=>handleEdit(b.id)}
                          className="inline-flex items-center gap-1 text-blue-600 text-xs"
                        >
                          <Pencil size={14} /> Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="px-3 py-2 text-[11px] text-slate-500 flex gap-2 items-start">
            <Info size={12} className="mt-0.5" />
            <span>
              QA Settings updates numeric limits and ranges in
              <span className="font-semibold"> balance_monthly_calibration</span> only. Execution results (p1–p5, linearity points, repeatability series, SD, RSD, uncertainty, status) remain in
              <span className="font-semibold"> balance_monthly_calibration_log</span> for audit.
            </span>
          </div>
        </div>
      )}

      {/* ----------------------- LOG EXPLORER TAB ----------------------- */}
      {activeTab==="LOG"&&(
        <div className="space-y-4">
          {(loading)&&(
            <div className="border border-slate-200 rounded-md bg-white p-4 text-center text-xs text-slate-500">
              <RefreshCw className="animate-spin inline mr-2" />
              Loading monthly calibration logs...
            </div>
          )}

          {!loading&&filteredBalances.length===0&&(
            <div className="border border-slate-200 rounded-md bg-white p-4 text-center text-xs text-slate-500">
              No balances match the selected filters.
            </div>
          )}

          {!loading&&filteredBalances.map((b)=>{ 
            const balLogs=logsByBalance[b.id]||[];
            const lastLog=balLogs.length
              ?balLogs.slice().sort((a,b2)=>{
                  return new Date(b2.created_at).getTime()-new Date(a.created_at).getTime();
                })[0]
              :null;

            return(
              <div key={b.id} className="border border-slate-200 rounded-md bg-white overflow-hidden">
                {/* header per balance */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between px-3 py-2 bg-slate-50 border-b border-slate-200 gap-2">
                  <div className="flex flex-col">
                    <div className="text-xs font-semibold text-slate-600">
                      {b.balance_id} · {b.description}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Capacity: <span className="font-semibold">{b.capacity}</span> Kg · Logs:
                      <span className="font-semibold"> {balLogs.length}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1">
                      <CalendarClock size={14} className="text-slate-500" />
                      <span>
                        Last run: {lastLog?formatDateTime(lastLog.created_at):"—"}
                      </span>
                    </div>
                    <div>
                      {calibrationAgeBadge(b.days_since_last_calibration)}
                    </div>
                  </div>
                </div>

                {/* body: log table */}
                {balLogs.length===0?(
                  <div className="p-3 text-xs text-slate-500">
                    No monthly calibration executions recorded for this balance.
                  </div>
                ):(
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead className="bg-gray-100 text-gray-700">
                        <tr>
                          <th className="border p-2">Run Date</th>
                          <th className="border p-2">Status</th>
                          <th className="border p-2">Primary</th>
                          <th className="border p-2">Secondary</th>
                          <th className="border p-2">Ecc OK</th>
                          <th className="border p-2">Lin OK</th>
                          <th className="border p-2">Repeat 5/50/100</th>
                          <th className="border p-2">SD</th>
                          <th className="border p-2">RSD</th>
                          <th className="border p-2">Uncertainty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {balLogs
                          .slice()
                          .sort((a,b2)=>new Date(a.created_at).getTime()-new Date(b2.created_at).getTime())
                          .map((log)=>(
                            <tr key={log.id} className="even:bg-gray-50 text-center">
                              <td className="border p-2">
                                {formatDateTime(log.created_at)}
                              </td>
                              <td className="border p-2">
                                {log.verification_status==="verified"?(
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 text-green-800">
                                    <CheckCircle2 size={12} />
                                    Verified
                                  </span>
                                ):log.verification_status==="pending"?(
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                                    <AlertTriangle size={12} />
                                    Pending
                                  </span>
                                ):(
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-700">
                                    {log.verification_status||"—"}
                                  </span>
                                )}
                              </td>
                              <td className="border p-2">
                                <span className="inline-flex items-center gap-1">
                                  <UserCircle2 size={12} className="text-slate-400" />
                                  {log.user_id
                                    ?`${String(log.user_id).slice(0,8)}…`
                                    :"—"}
                                </span>
                              </td>
                              <td className="border p-2">
                                <span className="inline-flex items-center gap-1">
                                  <UserCircle2 size={12} className="text-slate-400" />
                                  {log.secondary_verifier_id
                                    ?`${String(log.secondary_verifier_id).slice(0,8)}…`
                                    :"—"}
                                </span>
                              </td>
                              <td className="border p-2">
                                {log.ecc_acceptance===true&&(
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-50 text-green-800">
                                    OK
                                  </span>
                                )}
                                {log.ecc_acceptance===false&&(
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 text-red-800">
                                    Fail
                                  </span>
                                )}
                                {log.ecc_acceptance===null&&"—"}
                              </td>
                              <td className="border p-2">
                                {log.linearity_acceptance===true&&(
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-50 text-green-800">
                                    OK
                                  </span>
                                )}
                                {log.linearity_acceptance===false&&(
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 text-red-800">
                                    Fail
                                  </span>
                                )}
                                {log.linearity_acceptance===null&&"—"}
                              </td>
                              <td className="border p-2">
                                {[
                                  log.repeatability_5,
                                  log.repeatability_50,
                                  log.repeatability_100
                                ]
                                  .map((v)=>v===null||v===undefined?"-":handleDisplayField(v))
                                  .join(" / ")}
                              </td>
                              <td className="border p-2">
                                {handleDisplayField(log.sd_value)}
                              </td>
                              <td className="border p-2">
                                {handleDisplayField(log.rsd_value)}
                              </td>
                              <td className="border p-2">
                                {handleDisplayField(log.uncertainty_value)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MonthlyCalibrationMaster;
