// src/components/submodules/weighingbalance/WeighingBalanceQALog.jsx
import {useState,useEffect,useMemo}from 'react';
import {Search,Clock3,Activity}from 'lucide-react';

import {supabase}from '../../../utils/supabaseClient';
import {Card,CardHeader,CardTitle,CardContent}from '../../ui/card';
import Input from '../../ui/input';
import {Skeleton}from '../../ui/skeleton';

const formatDate=(value)=>{
  if(!value)return '-';
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return String(value);
  return d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'2-digit'});
};

const formatDateTime=(value)=>{
  if(!value)return '-';
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return String(value);
  return d.toLocaleString(undefined,{
    year:'numeric',
    month:'short',
    day:'2-digit',
    hour:'2-digit',
    minute:'2-digit'
  });
};

/* 🔎 Helper to compute Due / Overdue status based on stamping_due_on vs today */
const getDueStatus=(dueValue)=>{
  if(!dueValue)return {label:'No due date',variant:'muted'};
  const d=new Date(dueValue);
  if(Number.isNaN(d.getTime()))return {label:'Invalid date',variant:'muted'};

  const today=new Date();
  today.setHours(0,0,0,0);
  d.setHours(0,0,0,0);

  const diffDays=Math.round((d.getTime()-today.getTime())/(1000*60*60*24));

  if(diffDays<0)return {label:'Overdue',variant:'overdue'};
  if(diffDays<=30)return {label:'Due soon',variant:'soon'};
  return {label:'On track',variant:'ok'};
};

const dueBadgeClass=(variant)=>{
  const base='inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold';
  if(variant==='overdue')return `${base} bg-rose-100 text-rose-700 border-rose-300`;
  if(variant==='soon')return `${base} bg-amber-100 text-amber-700 border-amber-300`;
  if(variant==='ok')return `${base} bg-emerald-100 text-emerald-700 border-emerald-300`;
  return `${base} bg-slate-100 text-slate-600 border-slate-300`;
};

const WeighingBalanceQALog=()=>{
  const [balances,setBalances]=useState([]);
  // store BAL-001 etc (balance_id), not uuid
  const [selectedBalanceCode,setSelectedBalanceCode]=useState('');
  const [search,setSearch]=useState('');
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(null);

  useEffect(()=>{
    const loadBalances=async()=>{
      try{
        const {data,error:err}=await supabase
          .from('vw_weighing_balance_master')
          .select('id,balance_id,description')
          .order('balance_id');
        if(err)throw err;
        setBalances(data||[]);
      }catch(e){
        console.error('Load balances for QA log error:',e);
      }
    };
    loadBalances();
  },[]);

  const loadLog=async(balanceCode)=>{
    setLoading(true);
    setError(null);
    try{
      let query=supabase
        .from('vw_weighing_balance_stamping_log')
        .select('*')
        .order('changed_at',{ascending:false})
        .limit(200);

      // 🔁 filter by balance_id text, which we know exists
      if(balanceCode){
        query=query.eq('balance_id',balanceCode);
      }

      const {data,error:err}=await query;
      if(err)throw err;
      setRows(data||[]);
    }catch(e){
      console.error('Load QA log error:',e);
      setError(e.message||'Failed to load QA log');
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{
    loadLog(selectedBalanceCode||null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selectedBalanceCode]);

  const filteredRows=useMemo(()=>{
    if(!search)return rows;
    const t=search.toLowerCase();
    return rows.filter((r)=>{
      return (
        (r.balance_id&&r.balance_id.toLowerCase().includes(t))||
        (r.old_status&&r.old_status.toLowerCase().includes(t))||
        (r.new_status&&r.new_status.toLowerCase().includes(t))
      );
    });
  },[rows,search]);

  return(
    <div className="p-3 max-w-7xl mx-auto">
      <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
        <Activity className="text-blue-600" />
        Weighing Balance QA Log & Audit
      </h2>

      <Card className="mb-4">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <Clock3 className="h-4 w-4" />
            Audit Filters
          </CardTitle>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <div className="flex-1 min-w-[220px]">
              <label className="text-xs font-medium text-slate-600 block mb-1">
                Select Balance
              </label>
              <select
                className="border rounded px-2 py-1 text-sm w-full"
                value={selectedBalanceCode||''}
                onChange={(e)=>setSelectedBalanceCode(e.target.value||'')}
              >
                <option value="">All balances</option>
                {balances.map((b)=>(
                  <option key={b.id} value={b.balance_id}>
                    {b.balance_id} - {b.description}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-slate-600 block mb-1">
                Search in status / balance
              </label>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e)=>setSearch(e.target.value)}
                  placeholder="BAL-001, Active, Inactive..."
                  className="pl-7 h-8 text-xs"
                />
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-semibold text-slate-800">
            Stamping & Status History
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {loading&&(
            <div className="space-y-2">
              {[0,1,2,3,4].map((i)=>(
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          )}

          {!loading&&error&&(
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          {!loading&&!error&&filteredRows.length===0&&(
            <div className="text-xs text-slate-500 py-4 text-center">
              No QA log entries found for the selected filter.
            </div>
          )}

          {!loading&&!error&&filteredRows.length>0&&(
            <div className="overflow-auto max-h-[420px]">
              <table className="min-w-full text-xs border-collapse">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr className="text-slate-600">
                    <th className="px-2 py-1 text-left font-medium">When</th>
                    <th className="px-2 py-1 text-left font-medium">Balance</th>
                    <th className="px-2 py-1 text-left font-medium">Action</th>
                    <th className="px-2 py-1 text-left font-medium">Stamping Done</th>
                    <th className="px-2 py-1 text-left font-medium">Stamping Due</th>
                    <th className="px-2 py-1 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r)=>(
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="px-2 py-1 align-top text-slate-700">
                        <div>{formatDateTime(r.changed_at)}</div>
                      </td>
                      <td className="px-2 py-1 align-top text-slate-700 whitespace-nowrap">
                        {r.balance_id}
                      </td>
                      <td className="px-2 py-1 align-top text-slate-700">
                        {r.action}
                      </td>
                      <td className="px-2 py-1 align-top text-slate-700">
                        <div className="flex flex-col">
                          <span className="text-slate-400 text-[10px]">Old</span>
                          <span>{r.old_stamping_done_on?formatDate(r.old_stamping_done_on):'-'}</span>
                          <span className="text-slate-400 text-[10px] mt-1">New</span>
                          <span>{r.new_stamping_done_on?formatDate(r.new_stamping_done_on):'-'}</span>
                        </div>
                      </td>
                      <td className="px-2 py-1 align-top text-slate-700">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-col">
                            <span className="text-slate-400 text-[10px]">Old</span>
                            <span>{r.old_stamping_due_on?formatDate(r.old_stamping_due_on):'-'}</span>
                            <span className="text-slate-400 text-[10px] mt-1">New</span>
                            <span>{r.new_stamping_due_on?formatDate(r.new_stamping_due_on):'-'}</span>
                          </div>
                          {(()=>{
                            const effectiveDue=r.new_stamping_due_on||r.old_stamping_due_on;
                            const status=getDueStatus(effectiveDue);
                            return(
                              <span className={dueBadgeClass(status.variant)}>
                                {status.label}
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="px-2 py-1 align-top text-slate-700">
                        <div className="flex flex-col">
                          <span className="text-slate-400 text-[10px]">Old</span>
                          <span>{r.old_status||'-'}</span>
                          <span className="text-slate-400 text-[10px] mt-1">New</span>
                          <span>{r.new_status||'-'}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default WeighingBalanceQALog;
