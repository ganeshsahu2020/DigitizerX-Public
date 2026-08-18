// src/components/submodules/weighingbalance/DailyVerificationMaster.jsx

import React,{useEffect,useState}from 'react';
import {Auth}from '@supabase/auth-ui-react';
import {ThemeSupa}from '@supabase/auth-ui-shared';
import {
  ArrowLeft,
  Scale,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Ban,
  Archive,
  PlusCircle,
  Trash2
}from 'lucide-react';
import toast from 'react-hot-toast';
import {ErrorBoundary}from 'react-error-boundary';
import {useNavigate}from 'react-router-dom';

import {supabase}from '../../../utils/supabaseClient.js';

/* ─────────────────────────────  Helpers  ───────────────────────────── */

const statusBadgeClass=(status)=>{
  if(status==='Active')return'inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-100 text-green-800';
  if(status==='Out of Service')return'inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800';
  if(status==='Retired')return'inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-200 text-gray-800';
  return'inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800';
};

const formatDate=(d)=>{
  if(!d)return'-';
  try{
    const dt=new Date(d);
    if(Number.isNaN(dt.getTime()))return d;
    return dt.toISOString().slice(0,10);
  }catch{
    return d;
  }
};

// visual badge for "days since last verification"
const verificationAgeBadge=(rawDays)=>{
  const num=Number(rawDays);
  if(!Number.isFinite(num)){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 text-slate-500">
        <AlertTriangle size={14} />
        No Logs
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

// operating range helper for QA Settings grid
const computeRanges=(row)=>{
  const sw=Number(row.standard_weight)||0;
  const lim=Number(row.set_limit)||0; // % value; 1 => 1%, 0.01 => 0.01%
  const opr=sw*(lim/100);
  const min=sw-opr;
  const max=sw+opr;
  return{
    operating_range_kg:parseFloat(opr.toFixed(3)),
    min_operating_range:parseFloat(min.toFixed(3)),
    max_operating_range:parseFloat(max.toFixed(3))
  };
};

const ErrorFallback=({error,resetErrorBoundary})=>(
  <div className="p-4 text-red-600">
    <h2 className="text-2xl font-bold">Something went wrong!</h2>
    <p className="mt-1">{error?.message||'Unknown error'}</p>
    <button
      type="button"
      onClick={resetErrorBoundary}
      className="mt-3 bg-blue-600 text-white px-4 py-2 rounded"
    >
      Try Again
    </button>
  </div>
);

/* ─────────────────────────────  Component  ───────────────────────────── */

const DailyVerificationMaster=()=>{
  const navigate=useNavigate();

  const [session,setSession]=useState(null);
  const [checkingSession,setCheckingSession]=useState(true);

  // summary rows from vw_balance_daily_verification
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [errorMessage,setErrorMessage]=useState('');

  const [statusFilter,setStatusFilter]=useState('ALL');      // ALL | Active | Out of Service | Retired
  const [coverageFilter,setCoverageFilter]=useState('ALL');  // ALL | WITH_LOGS | NO_LOGS
  const [searchTerm,setSearchTerm]=useState('');

  // tabs: VIEW / QA / LOG
  const [activeTab,setActiveTab]=useState('VIEW'); // VIEW | QA | LOG

  // QA Settings editor state (per-balance)
  const [activeBalance,setActiveBalance]=useState(null);     // row from view
  const [verifications,setVerifications]=useState([]);       // rows from balance_daily_verification
  const [stdLoading,setStdLoading]=useState(false);
  const [savingStd,setSavingStd]=useState(false);

  /* ───── auth bootstrap ───── */
  useEffect(()=>{
    const init=async()=>{
      const {data:{session:ses}}=await supabase.auth.getSession();
      setSession(ses||null);
      setCheckingSession(false);
      if(ses)await loadSummary();
    };

    init();

    const {data:sub}=supabase.auth.onAuthStateChange((_e,newSession)=>{
      setSession(newSession||null);
      if(newSession)loadSummary();
    });

    return()=>{
      try{
        sub?.subscription?.unsubscribe?.();
      }catch{}
    };
  },[]);

  /* ───── data loader: summary from view ───── */
  const loadSummary=async()=>{
    setLoading(true);
    setErrorMessage('');

    try{
      const {data,error}=await supabase
        .from('vw_balance_daily_verification')
        .select('*')
        .order('balance_id',{ascending:true});

      if(error)throw error;
      setRows(data||[]);
    }catch(err){
      console.error('loadSummary:',err);
      const msg=err?.message||'Failed to load daily verification summary.';
      setErrorMessage(msg);
      toast.error(msg);
    }finally{
      setLoading(false);
    }
  };

  /* ───── data loader: QA Settings grid for a balance ───── */
  const loadVerificationsForBalance=async(balanceRow)=>{
    if(!balanceRow?.balance_uid){
      toast.error('Balance UID not found for this record.');
      return;
    }
    // when configuring, jump to QA tab
    setActiveTab('QA');
    setActiveBalance(balanceRow);
    setStdLoading(true);
    setVerifications([]);

    try{
      const {data,error}=await supabase
        .from('balance_daily_verification')
        .select('*')
        .eq('balance_uid',balanceRow.balance_uid)
        .order('std_weight_no');

      if(error)throw error;
      setVerifications(data||[]);
    }catch(err){
      console.error('loadVerificationsForBalance:',err);
      const msg=err?.message||'Failed to load QA settings for this balance.';
      toast.error(msg);
    }finally{
      setStdLoading(false);
    }
  };

  /* ───── QA Settings grid: value change ───── */
  const handleChange=(i,field,value)=>{
    const newValue=parseFloat(value);
    setVerifications((prev)=>{
      const updated=[...prev];
      const row={...updated[i],[field]:Number.isFinite(newValue)?newValue:0};
      const ranges=computeRanges(row);
      updated[i]={...row,...ranges};
      return updated;
    });
  };

  /* ───── QA Settings grid: add row ───── */
  const handleAddRow=()=>{
    if(!activeBalance?.balance_uid){
      toast.error('Select a balance from the summary first.');
      return;
    }
    const nextStdNo=(verifications[verifications.length-1]?.std_weight_no||0)+1;
    const base={
      balance_uid:activeBalance.balance_uid,
      std_weight_no:nextStdNo,
      standard_weight:0,
      set_limit:0.01 // percentage (0.01 => 0.01%)
    };
    const ranges=computeRanges(base);
    setVerifications((prev)=>[...prev,{...base,...ranges}]);
  };

  /* ───── QA Settings grid: delete row ───── */
  const handleDelete=(id,index)=>{
    // if unsaved row (no id) → remove only from UI
    if(!id){
      setVerifications((prev)=>prev.filter((_v,idx)=>idx!==index));
      return;
    }

    (async()=>{
      const {error}=await supabase
        .from('balance_daily_verification')
        .delete()
        .eq('id',id);

      if(error){
        console.error('delete row error:',error);
        toast.error('Delete failed');
      }else{
        toast.success('Row deleted');
        if(activeBalance?.balance_uid)loadVerificationsForBalance(activeBalance);
      }
    })();
  };

  /* ───── QA Settings grid: save all rows ───── */
  const handleSave=async()=>{
    if(!activeBalance?.balance_uid){
      toast.error('Select a balance from the summary first.');
      return;
    }

    if(!verifications.length){
      toast.error('No rows to save.');
      return;
    }

    setSavingStd(true);

    // sync computed fields before save
    const rowsToSave=verifications.map((v)=>({
      ...v,
      ...computeRanges(v)
    }));

    const toUpdate=rowsToSave.filter((r)=>r.id);
    const toInsert=rowsToSave
      .filter((r)=>!r.id)
      .map((r)=>({
        balance_uid:activeBalance.balance_uid,
        std_weight_no:r.std_weight_no,
        standard_weight:r.standard_weight,
        set_limit:r.set_limit,
        operating_range_kg:r.operating_range_kg,
        min_operating_range:r.min_operating_range,
        max_operating_range:r.max_operating_range
      }));

    try{
      await toast.promise(
        (async()=>{
          if(toInsert.length){
            const {error:insErr}=await supabase
              .from('balance_daily_verification')
              .insert(toInsert);
            if(insErr)throw insErr;
          }

          if(toUpdate.length){
            const updates=toUpdate.map((v)=>{
              return supabase
                .from('balance_daily_verification')
                .update({
                  standard_weight:v.standard_weight,
                  set_limit:v.set_limit,
                  operating_range_kg:v.operating_range_kg,
                  min_operating_range:v.min_operating_range,
                  max_operating_range:v.max_operating_range
                })
                .eq('id',v.id);
            });

            const results=await Promise.all(updates);
            const err=results.find((r)=>r.error)?.error;
            if(err)throw err;
          }

          // reload after save to clean local state
          if(activeBalance?.balance_uid)await loadVerificationsForBalance(activeBalance);
        })(),
        {loading:'Saving...',success:'Saved changes',error:'Save failed'}
      );
    }catch(e){
      console.error('save QA settings error:',e);
    }finally{
      setSavingStd(false);
    }
  };

  /* ───── derived rows for summary ───── */
  const filteredRows=(rows||[])
    .filter((r)=>{
      if(statusFilter==='ALL')return true;
      return`${r.status||''}`.toLowerCase()===statusFilter.toLowerCase();
    })
    .filter((r)=>{
      if(coverageFilter==='ALL')return true;
      if(coverageFilter==='WITH_LOGS')return Number(r.total_logs||0)>0;
      if(coverageFilter==='NO_LOGS')return Number(r.total_logs||0)===0;
      return true;
    })
    .filter((r)=>{
      const q=searchTerm.trim().toLowerCase();
      if(!q)return true;
      const hay=[
        r.balance_id||'',
        r.description||'',
        r.balance_type||'',
        String(r.capacity||''),
        r.uom||''
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

  /* ───── render states ───── */

  if(checkingSession){
    return(
      <div className="p-0">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-white/20 animate-pulse" />
            <div className="space-y-2">
              <div className="h-4 w-40 bg-white/20 rounded animate-pulse" />
              <div className="h-3 w-24 bg-white/10 rounded animate-pulse" />
            </div>
          </div>
        </div>
        <div className="p-5">
          <div className="h-10 bg-slate-200 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if(!session){
    return(
      <div className="p-0">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-5 py-5">
          <h1 className="text-xl font-semibold">Daily Verification Master</h1>
        </div>
        <div className="p-5">
          <h2 className="text-2xl font-bold mb-4">Login Required</h2>
          <Auth
            supabaseClient={supabase}
            appearance={{theme:ThemeSupa}}
            providers={['google','github']}
            redirectTo={window.location.origin}
          />
        </div>
      </div>
    );
  }

  return(
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <div className="p-0 font-sans">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-5 py-5">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <Scale size={20} className="text-blue-100" />
              Daily Verification Master
            </h1>
            <button
              type="button"
              onClick={()=>navigate('/dashboard')}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded"
            >
              <ArrowLeft size={16} />
              Back
            </button>
          </div>
          <p className="mt-2 text-sm text-blue-100">
            Summary of daily verification coverage for all weighing balances, with QA settings per balance.
          </p>
        </div>

        {/* Body */}
        <div className="p-5">
          <div className="border border-gray-200 p-4 md:p-6 rounded-lg shadow-sm bg-white">
            {/* Controls row */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
              {/* Filters */}
              <div className="flex flex-wrap gap-3 items-center">
                <div className="flex items-center gap-2">
                  <Filter size={16} className="text-slate-600" />
                  <span className="text-sm font-semibold text-slate-700">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e)=>setStatusFilter(e.target.value)}
                    className="border rounded px-2 py-1 text-sm"
                  >
                    <option value="ALL">All</option>
                    <option value="Active">Active</option>
                    <option value="Out of Service">Out of Service</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-700">Coverage:</span>
                  <select
                    value={coverageFilter}
                    onChange={(e)=>setCoverageFilter(e.target.value)}
                    className="border rounded px-2 py-1 text-sm"
                  >
                    <option value="ALL">All</option>
                    <option value="WITH_LOGS">With Logs</option>
                    <option value="NO_LOGS">No Logs</option>
                  </select>
                </div>
              </div>

              {/* Search + Refresh */}
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <div className="relative">
                  <Search size={16} className="absolute left-2 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search Balance ID / Description…"
                    value={searchTerm}
                    onChange={(e)=>setSearchTerm(e.target.value)}
                    className="pl-7 pr-2 py-1.5 border rounded text-sm w-full sm:w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadSummary}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 bg-blue-600 text-white text-sm px-3 py-1.5 rounded disabled:opacity-60"
                >
                  {loading&&(
                    <span className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  Refresh
                </button>
              </div>
            </div>

            {/* Info / warning line */}
            <div className="mb-3 text-xs text-slate-600 flex flex-wrap items-center gap-3">
              <span>
                Total balances: <span className="font-semibold">{rows.length}</span>
              </span>
              <span>
                With logs:{' '}
                <span className="font-semibold">
                  {rows.filter((r)=>Number(r.total_logs||0)>0).length}
                </span>
              </span>
              <span>
                No logs:{' '}
                <span className="font-semibold">
                  {rows.filter((r)=>Number(r.total_logs||0)===0).length}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700">
                <AlertTriangle size={14} />
                Balances with <span className="font-semibold">no logs</span> should be reviewed.
              </span>
            </div>

            {/* Error message */}
            {errorMessage&&(
              <p className="text-red-600 text-sm mb-3">{errorMessage}</p>
            )}

            {/* Tabs: View / QA / Log Explorer */}
            <div className="mb-3 border-b border-slate-200">
              <div className="inline-flex gap-2 text-sm">
                <button
                  type="button"
                  onClick={()=>{
                    setActiveTab('VIEW');
                  }}
                  className={`px-3 py-1.5 rounded-t ${
                    activeTab==='VIEW'
                      ?'bg-white border border-b-white border-slate-200 font-semibold text-blue-700'
                      :'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  View Mode
                </button>
                <button
                  type="button"
                  onClick={()=>setActiveTab('QA')}
                  className={`px-3 py-1.5 rounded-t ${
                    activeTab==='QA'
                      ?'bg-white border border-b-white border-slate-200 font-semibold text-blue-700'
                      :'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  QA Settings
                </button>
                <button
                  type="button"
                  onClick={()=>setActiveTab('LOG')}
                  className={`px-3 py-1.5 rounded-t ${
                    activeTab==='LOG'
                      ?'bg-white border border-b-white border-slate-200 font-semibold text-blue-700'
                      :'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Log Explorer
                </button>
              </div>
            </div>

            {/* ───── VIEW + QA: Summary Table ───── */}
            {(activeTab==='VIEW'||activeTab==='QA')&&(
              <>
                {/* Summary Table */}
                <div className="overflow-x-auto">
                  <table className="min-w-full border border-gray-200 text-sm">
                    <thead>
                      <tr className="bg-gray-100 text-center">
                        <th className="border border-gray-200 px-2 py-2">#</th>
                        <th className="border border-gray-200 px-2 py-2">Balance ID</th>
                        <th className="border border-gray-200 px-2 py-2">Description</th>
                        <th className="border border-gray-200 px-2 py-2">Type</th>
                        <th className="border border-gray-200 px-2 py-2">Capacity</th>
                        <th className="border border-gray-200 px-2 py-2">UOM</th>
                        <th className="border border-gray-200 px-2 py-2">Status</th>
                        <th className="border border-gray-200 px-2 py-2">Total Logs</th>
                        <th className="border border-gray-200 px-2 py-2">First Log Date</th>
                        <th className="border border-gray-200 px-2 py-2">Last Log Date</th>
                        <th className="border border-gray-200 px-2 py-2">Verification Age</th>
                        <th className="border border-gray-200 px-2 py-2">Coverage</th>
                        <th className="border border-gray-200 px-2 py-2">QA Settings</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.length===0&&(
                        <tr>
                          <td
                            className="border border-gray-200 px-2 py-4 text-center text-slate-500"
                            colSpan={13}
                          >
                            {loading?'Loading…':'No balances match the selected filters.'}
                          </td>
                        </tr>
                      )}

                      {filteredRows.map((r,idx)=>{
                        const hasLogs=Number(r.total_logs||0)>0;
                        const isActive=activeBalance?.balance_uid===r.balance_uid;
                        return(
                          <tr
                            key={r.balance_uid||idx}
                            className={`hover:bg-gray-50 ${isActive?'bg-blue-50/40':''}`}
                          >
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {idx+1}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center font-semibold">
                              {r.balance_id||'-'}
                            </td>
                            <td className="border border-gray-200 px-2 py-1">
                              {r.description||'-'}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {r.balance_type||'-'}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {r.capacity??'-'}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {r.uom||'-'}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              <span className={statusBadgeClass(r.status)}>
                                {r.status==='Active'&&<CheckCircle2 size={14} />}
                                {r.status==='Out of Service'&&<Ban size={14} />}
                                {r.status==='Retired'&&<Archive size={14} />}
                                {r.status||'Unknown'}
                              </span>
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {r.total_logs??0}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {formatDate(r.first_log_date)}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {formatDate(r.last_log_date)}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {verificationAgeBadge(r.days_since_last_verification)}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              {hasLogs?(
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 text-green-800">
                                  <CheckCircle2 size={14} />
                                  Covered
                                </span>
                              ):(
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                                  <AlertTriangle size={14} />
                                  No Logs
                                </span>
                              )}
                            </td>
                            <td className="border border-gray-200 px-2 py-1 text-center">
                              <button
                                type="button"
                                onClick={()=>loadVerificationsForBalance(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs bg-blue-600 text-white hover:bg-blue-700"
                              >
                                Configure
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footnote */}
                <p className="mt-3 text-xs text-slate-500">
                  Note: “No Logs” indicates that no daily verification entries exist yet for that balance in
                  <span className="font-semibold"> daily_verification_log</span>.
                </p>
              </>
            )}

            {/* ───── QA Settings editor panel (QA tab only) ───── */}
            {activeTab==='QA'&&(
              <>
                {!activeBalance&&(
                  <p className="mt-4 text-xs text-slate-500">
                    Select a balance in the table above and click <span className="font-semibold">Configure</span> to load its QA settings grid.
                  </p>
                )}

                {activeBalance&&(
                  <div className="mt-6 border-t pt-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-800">
                          QA Settings – {activeBalance.balance_id||'-'} ({activeBalance.description||'-'})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Define standard weights and tolerance limits for daily verification of this balance.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleAddRow}
                          className="inline-flex items-center gap-1 bg-green-600 text-white text-xs px-3 py-1.5 rounded disabled:opacity-60"
                          disabled={stdLoading}
                        >
                          <PlusCircle size={14} />
                          Add Row
                        </button>
                        <button
                          type="button"
                          onClick={handleSave}
                          className="inline-flex items-center gap-1 bg-blue-600 text-white text-xs px-3 py-1.5 rounded disabled:opacity-60"
                          disabled={stdLoading||savingStd||verifications.length===0}
                        >
                          {savingStd&&(
                            <span className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          )}
                          <CheckCircle2 size={14} />
                          Save All Changes
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="border px-2 py-1 text-center">Std No</th>
                            <th className="border px-2 py-1 text-center">Standard Weight (kg)</th>
                            <th className="border px-2 py-1 text-center">Set Limit (%)</th>
                            <th className="border px-2 py-1 text-center">Operating Range (Kg)</th>
                            <th className="border px-2 py-1 text-center">Min Operating Range</th>
                            <th className="border px-2 py-1 text-center">Max Operating Range</th>
                            <th className="border px-2 py-1 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stdLoading&&(
                            <tr>
                              <td colSpan={7} className="border px-2 py-3 text-center text-slate-500">
                                Loading QA settings…
                              </td>
                            </tr>
                          )}

                          {!stdLoading&&verifications.length===0&&(
                            <tr>
                              <td colSpan={7} className="border px-2 py-3 text-center text-slate-500">
                                No rows yet. Click “Add Row” to create one.
                              </td>
                            </tr>
                          )}

                          {!stdLoading&&verifications.map((v,i)=>(
                            <tr key={v.id??`tmp-${i}`} className="even:bg-gray-50">
                              <td className="border px-2 py-1 text-center">
                                {v.std_weight_no}
                              </td>
                              <td className="border px-2 py-1">
                                <input
                                  type="number"
                                  step="0.001"
                                  value={v.standard_weight??''}
                                  onChange={(e)=>handleChange(i,'standard_weight',e.target.value)}
                                  className="w-full border p-1 rounded text-center"
                                />
                              </td>
                              <td className="border px-2 py-1">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={v.set_limit??''}
                                  onChange={(e)=>handleChange(i,'set_limit',e.target.value)}
                                  className="w-full border p-1 rounded text-center"
                                />
                              </td>
                              <td className="border px-2 py-1 text-center">
                                {(
                                  (
                                    v.operating_range_kg
                                    ??(v.standard_weight*(v.set_limit/100))
                                    ??0
                                  )||0
                                ).toFixed(3)}
                              </td>
                              <td className="border px-2 py-1 text-center">
                                {(v.min_operating_range??0).toFixed(3)}
                              </td>
                              <td className="border px-2 py-1 text-center">
                                {(v.max_operating_range??0).toFixed(3)}
                              </td>
                              <td className="border px-2 py-1 text-center">
                                <button
                                  type="button"
                                  onClick={()=>handleDelete(v.id,i)}
                                  className="text-red-600 hover:text-red-800 inline-flex items-center gap-1"
                                  title={v.id?'Delete row':'Remove unsaved row'}
                                >
                                  <Trash2 size={14} />
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <p className="mt-2 text-[11px] text-slate-500">
                      Operating range is auto-calculated as Standard Weight × (Set Limit ÷ 100). Values are stored in
                      <span className="font-semibold"> balance_daily_verification</span>.
                    </p>
                  </div>
                )}
              </>
            )}

            {/* ───── LOG EXPLORER (summary cards) ───── */}
            {activeTab==='LOG'&&(
              <div className="mt-2 space-y-3">
                {filteredRows.length===0&&(
                  <div className="border border-slate-200 rounded-md bg-white p-4 text-xs text-slate-500 text-center">
                    {loading?'Loading log summary…':'No balances match the selected filters.'}
                  </div>
                )}

                {filteredRows.length>0&&(
                  <>
                    <p className="text-xs text-slate-600 mb-1">
                      Log Explorer shows a summary of daily verification activity per balance using totals and dates from
                      <span className="font-semibold"> vw_balance_daily_verification</span>.
                    </p>
                    <div className="space-y-3">
                      {filteredRows.map((r,idx)=>{
                        const hasLogs=Number(r.total_logs||0)>0;
                        return(
                          <div
                            key={r.balance_uid||`log-${idx}`}
                            className="border border-slate-200 rounded-md bg-slate-50/60 px-3 py-2 flex flex-col md:flex-row md:items-center md:justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-semibold text-slate-700">
                                {r.balance_id||'-'} · {r.description||'-'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Type: <span className="font-medium">{r.balance_type||'-'}</span> · Capacity:{' '}
                                <span className="font-medium">
                                  {r.capacity??'-'} {r.uom||''}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                <span>
                                  First log:{' '}
                                  <span className="font-medium">
                                    {formatDate(r.first_log_date)}
                                  </span>
                                </span>
                                <span>
                                  Last log:{' '}
                                  <span className="font-medium">
                                    {formatDate(r.last_log_date)}
                                  </span>
                                </span>
                                <span>
                                  Total logs:{' '}
                                  <span className="font-semibold">
                                    {r.total_logs??0}
                                  </span>
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-col items-start md:items-end gap-1 text-[11px]">
                              <div>
                                {verificationAgeBadge(r.days_since_last_verification)}
                              </div>
                              <div>
                                {hasLogs?(
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 text-green-800">
                                    <CheckCircle2 size={12} />
                                    Covered
                                  </span>
                                ):(
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                                    <AlertTriangle size={12} />
                                    No Logs
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      For detailed, record-by-record daily verification results, use the dedicated Daily Verification Log module which reads directly from
                      <span className="font-semibold"> daily_verification_log</span>.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
};

export default DailyVerificationMaster;
