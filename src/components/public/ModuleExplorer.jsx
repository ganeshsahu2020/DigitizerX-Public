import React,{useEffect,useMemo,useState}from "react";
import {
  Search,
  ChevronDown,
  ChevronRight,
  Cpu,
  Layers,
  CheckCircle2,
  ShieldCheck,
  Sparkles
}from "lucide-react";
import {supabase} from "../../utils/supabaseClient";

const safeTrim=(v)=>String(v??"").trim();

const Pill=({children,variant="default",className=""})=>{
  const cls=variant==="blue"
    ?"bg-blue-50 text-blue-800 border-blue-200"
    :variant==="emerald"
      ?"bg-emerald-50 text-emerald-800 border-emerald-200"
      :variant==="amber"
        ?"bg-amber-50 text-amber-900 border-amber-200"
        :variant==="purple"
          ?"bg-purple-50 text-purple-800 border-purple-200"
          :variant==="rose"
            ?"bg-rose-50 text-rose-800 border-rose-200"
            :"bg-white text-slate-700 border-slate-200";

  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

const iconMap={
  ShieldCheck,
  ClipboardCheck:ShieldCheck,
  FileText:Layers,
  LockKeyhole:ShieldCheck,
  Layers,
  GraduationCap:Layers,
  Briefcase:Layers,
  Building2:Layers,
  Factory:Layers,
  BookOpen:Layers,
  Beaker:Layers,
  Users:Layers,
  Target:Layers,
  Sparkles,
  TrendingUp:Layers,
  Award:Layers,
  Globe:Layers,
  Cpu
};

const getIcon=(name)=>{
  const key=safeTrim(name);
  return iconMap[key]||Layers;
};

export default function ModuleExplorer(){
  const [loading,setLoading]=useState(true);
  const [err,setErr]=useState("");
  const [modules,setModules]=useState([]);
  const [subs,setSubs]=useState([]);
  const [q,setQ]=useState("");
  const [open,setOpen]=useState({});

  useEffect(()=>{
    let mounted=true;

    const load=async()=>{
      try{
        setLoading(true);
        setErr("");

        const {data:mData,error:mErr}=await supabase
          .from("module_master")
          .select("module_id,module_name,icon_name,module_sort,is_active,created_at")
          .eq("is_active",true)
          .order("module_sort",{ascending:true});

        if(mErr)throw mErr;

        const {data:sData,error:sErr}=await supabase
          .from("sub_module_master")
          .select("module_id,submodule_id,submodule_name,is_active")
          .eq("is_active",true);

        if(sErr)throw sErr;
        if(!mounted)return;

        setModules(mData||[]);
        setSubs(sData||[]);

        const first=(mData||[]).slice(0,2).reduce((acc,m)=>({...acc,[m.module_id]:true}),{});
        setOpen((prev)=>({...(prev||{}),...first}));
      }catch(e){
        if(!mounted)return;
        setErr(e?.message||"Failed to load modules");
        setModules([]);
        setSubs([]);
      }finally{
        if(mounted)setLoading(false);
      }
    };

    load();
    return()=>{mounted=false;};
  },[]);

  const grouped=useMemo(()=>{
    const map=new Map();

    (subs||[]).forEach((s)=>{
      const mid=safeTrim(s.module_id);
      if(!map.has(mid))map.set(mid,[]);
      map.get(mid).push(s);
    });

    for(const [k,v]of map.entries()){
      v.sort((a,b)=>String(a.submodule_name||"").localeCompare(String(b.submodule_name||"")));
      map.set(k,v);
    }

    return map;
  },[subs]);

  const filtered=useMemo(()=>{
    const query=safeTrim(q).toLowerCase();
    if(!query)return modules||[];

    return (modules||[]).filter((m)=>{
      const name=String(m.module_name||"").toLowerCase();
      const mid=String(m.module_id||"").toLowerCase();
      const subList=grouped.get(m.module_id)||[];
      const hitSub=subList.some((s)=>String(s.submodule_name||"").toLowerCase().includes(query));
      return name.includes(query)||mid.includes(query)||hitSub;
    });
  },[q,modules,grouped]);

  const totalSubs=useMemo(()=>{
    return (subs||[]).length;
  },[subs]);

  const toggle=(moduleId)=>{
    setOpen((prev)=>({...(prev||{}),[moduleId]:!prev?.[moduleId]}));
  };

  return(
    <div className="rounded-3xl border bg-white shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b bg-gradient-to-br from-white via-white to-slate-50">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Cpu className="h-5 w-5 text-blue-600"/>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                Digital Twin Library
              </span>
            </div>

            <div className="text-lg sm:text-xl font-semibold text-slate-900">
              Explore GMP Process Modules
            </div>

            <div className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
              Complete workflow library — from quality assurance to production. Each module mirrors real industrial simulation environments.
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Pill variant="blue">
                <Layers className="h-3.5 w-3.5"/> {modules.length} Core Modules
              </Pill>
              <Pill variant="emerald">
                <CheckCircle2 className="h-3.5 w-3.5"/> {totalSubs} Process Steps
              </Pill>
              <Pill variant="amber">
                <ShieldCheck className="h-3.5 w-3.5"/> GMP Validated
              </Pill>
              <Pill variant="purple">
                <Sparkles className="h-3.5 w-3.5"/> Simulation Ready
              </Pill>
            </div>
          </div>

          <div className="w-full lg:w-[360px]">
            <div className="relative">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-500">
                <Search className="h-4 w-4"/>
              </div>
              <input
                value={q}
                onChange={(e)=>setQ(e.target.value)}
                className="w-full rounded-2xl border bg-white px-10 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                placeholder="Search modules or process steps..."
              />
            </div>
          </div>
        </div>
      </div>

      {err?(
        <div className="p-5 text-sm text-rose-700 bg-rose-50 border-b">
          {err}
        </div>
      ):null}

      <div className="p-4 sm:p-6">
        {loading?(
          <div className="flex items-center justify-center py-12">
            <div className="text-sm text-slate-600">Loading module library...</div>
          </div>
        ):filtered.length===0?(
          <div className="text-sm text-slate-600 py-8 text-center">No matching modules found.</div>
        ):(
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((m)=>{
              const Icon=getIcon(m.icon_name);
              const list=grouped.get(m.module_id)||[];
              const opened=Boolean(open?.[m.module_id]);

              return(
                <div key={m.module_id} className="rounded-2xl border bg-white overflow-hidden hover:shadow-md transition-all">
                  <button
                    type="button"
                    onClick={()=>toggle(m.module_id)}
                    className="w-full text-left p-4 sm:p-5 flex items-start gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 grid place-items-center shrink-0">
                      <Icon className="h-6 w-6 text-blue-700"/>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 text-base truncate">
                          {m.module_name}
                        </div>
                        <div className="shrink-0 text-slate-400">
                          {opened?<ChevronDown className="h-5 w-5"/>:<ChevronRight className="h-5 w-5"/>}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        <Pill variant="blue" className="text-[10px]">
                          {list.length} process steps
                        </Pill>
                        <Pill variant="emerald" className="text-[10px]">
                          GMP compliant
                        </Pill>
                      </div>
                    </div>
                  </button>

                  {opened?(
                    <div className="border-t bg-slate-50/60">
                      <div className="p-4 sm:p-5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                          Process Workflow Steps
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {list.map((s,idx)=>(
                            <div
                              key={`${m.module_id}:${s.submodule_id}`}
                              className="rounded-xl border bg-white px-3 py-2.5 hover:border-blue-200 transition-colors"
                            >
                              <div className="flex items-center gap-2">
                                <div className="h-5 w-5 rounded-full bg-blue-50 grid place-items-center text-[10px] font-medium text-blue-700">
                                  {idx+1}
                                </div>
                                <div>
                                  <div className="text-xs font-medium text-slate-900">
                                    {s.submodule_name}
                                  </div>
                                  <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                                    {s.submodule_id}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-4 flex items-center gap-2 text-[10px] text-slate-500 bg-white p-3 rounded-xl border">
                          <Cpu className="h-3.5 w-3.5 text-blue-600"/>
                          <span>Interactive simulation available after subscription</span>
                        </div>
                      </div>
                    </div>
                  ):null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}