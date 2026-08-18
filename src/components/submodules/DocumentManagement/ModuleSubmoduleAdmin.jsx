// src/components/submodules/DocumentManagement/ModuleSubmoduleAdmin.jsx
import React,{useEffect,useMemo,useState} from "react";
import * as Lucide from "lucide-react";
import toast from "react-hot-toast";

import {supabase} from "../../../utils/supabaseClient";
import {toastWrite} from "../../../utils/supaWrite";
import {withBusy} from "../../../utils/withBusy";
import Button from "../../ui/button";
import {Card,CardContent} from "../../ui/card";
import {Alert,AlertTitle,AlertDescription} from "../../ui/alert";
import {Skeleton} from "../../ui/skeleton";

/* --------------------------- helpers --------------------------- */
const slugify=(t="")=>String(t).trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");

const Icon=({name="Settings",size=18,className=""})=>{
  const key=String(name||"").trim();
  const Cmp=Lucide[key]||Lucide.LayoutGrid;
  return <Cmp size={size} className={className} />;
};

/* “Active” pill visual tuned to screenshot */
const Badge=({active,onClick})=>(
  <button
    type="button"
    onClick={onClick}
    title={active?"Click to set Inactive":"Click to set Active"}
    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] border transition
      ${active
        ? "bg-[#E9F7EF] text-[#166534] border-[#A7E3C6] hover:bg-[#DFF3E7]"
        : "bg-[#F3F4F6] text-[#374151] border-[#E5E7EB] hover:bg-[#ECEFF3]"
      }`}
  >
    {active?"Active":"Inactive"}
  </button>
);

const Field=({label,icon:Ico,children})=>(
  <label className="block">
    <div className="text-[12px] font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
      {Ico?<Ico size={14} className="opacity-80" />:null}
      {label}
    </div>
    {children}
  </label>
);

/* --------------------------- main --------------------------- */
export default function ModuleSubmoduleAdmin(){
  const [tab,setTab]=useState("preview"); // 'manage' | 'preview'
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);

  // base data
  const [modules,setModules]=useState([]); // module_master rows
  const [rows,setRows]=useState([]); // vw_app_modules rows

  // search (debounced)
  const [q,setQ]=useState("");
  const [qd,setQd]=useState("");
  useEffect(()=>{ const t=setTimeout(()=>setQd(q),200); return ()=>clearTimeout(t); },[q]);

  // forms
  const [mode,setMode]=useState("module"); // 'module' | 'submodule'

  const [modForm,setModForm]=useState({
    module_id:"",
    module_name:"",
    icon_name:"Settings",
    module_sort:100,
    is_active:true,
  });

  const [subForm,setSubForm]=useState({
    module_id:"",
    submodule_id:"",
    submodule_name:"",
    route_key:"",
    component_key:"",
    submodule_sort:10,
    is_active:true,
    path_override:"",
  });

  // edit flags
  const [editingModuleId,setEditingModuleId]=useState(null);
  const [editingSubIds,setEditingSubIds]=useState({module_id:null,submodule_id:null});

  /* --------------------------- load --------------------------- */
  const fetchAll=async()=>{
    setLoading(true);
    try{
      const [mRes,vRes]=await Promise.all([
        supabase.from("module_master").select("*").order("module_sort",{ascending:true}),
        supabase.from("vw_app_modules").select("*").order("module_sort",{ascending:true}).order("submodule_sort",{ascending:true}),
      ]);

      if(mRes.error) throw mRes.error;
      if(vRes.error) throw vRes.error;

      setModules(mRes.data||[]);
      setRows(vRes.data||[]);
    }catch(e){
      console.error(e);
      toast.error(e?.message||"Load failed");
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{ fetchAll(); },[]);

  /* --------------------------- derived --------------------------- */
  const filtered=useMemo(()=>{
    const s=qd.trim().toLowerCase();
    if(!s) return rows;
    return rows.filter((r)=>(
      r?.module_id?.toLowerCase?.().includes(s)||
      r?.module_name?.toLowerCase?.().includes(s)||
      r?.submodule_name?.toLowerCase?.().includes(s)||
      r?.route_key?.toLowerCase?.().includes(s)
    ));
  },[rows,qd]);

  /* --------------------------- resets --------------------------- */
  const resetForms=()=>{
    setEditingModuleId(null);
    setEditingSubIds({module_id:null,submodule_id:null});
    setModForm({module_id:"",module_name:"",icon_name:"Settings",module_sort:100,is_active:true});
    setSubForm({module_id:"",submodule_id:"",submodule_name:"",route_key:"",component_key:"",submodule_sort:10,is_active:true,path_override:""});
  };

  /* --------------------------- cross-app broadcast --------------------------- */
  const broadcastSoftRefresh=()=>{
    // Let permissions.js do a soft refetch (keeps last-good ACL) and allow screens to refetch if they care.
    try{ window.dispatchEvent(new Event("dx-acl-refresh")); }catch{}
    try{ window.dispatchEvent(new Event("dx:refetch")); }catch{}
  };

  /* --------------------------- actions: module --------------------------- */
  const saveModule=async()=>{
    const payload={
      module_id:modForm.module_id.trim(),
      module_name:modForm.module_name.trim(),
      icon_name:(modForm.icon_name||"").trim()||null,
      module_sort:Number(modForm.module_sort)||100,
      is_active:!!modForm.is_active,
    };

    if(!payload.module_id||!payload.module_name){
      toast.error("Module ID and Module Name are required");
      return;
    }

    await withBusy(setSaving,async()=>{
      await toastWrite(
        supabase.from("module_master").upsert([payload],{onConflict:"module_id",returning:"minimal"}),
        {loading:editingModuleId?"Updating module…":"Creating module…",success:"Module saved"}
      );
    });

    await fetchAll();
    broadcastSoftRefresh();
    resetForms();
    setTab("preview");
  };

  const deleteModule=async(module_id)=>{
    if(!module_id) return;
    if(!window.confirm(`Delete module "${module_id}"?\n\nAll its submodules will also be deleted.`)) return;

    await toastWrite(
      supabase.from("module_master").delete().eq("module_id",module_id),
      {loading:"Deleting…",success:"Module deleted"}
    );
    await fetchAll();
    broadcastSoftRefresh();
    resetForms();
  };

  const startEditModule=(r)=>{
    setTab("manage");
    setMode("module");
    setEditingModuleId(r.module_id);
    setModForm({
      module_id:r.module_id,
      module_name:r.module_name||"",
      icon_name:r.icon_name||"Settings",
      module_sort:r.module_sort??100,
      is_active:!!r.is_active,
    });
  };

  const startEditSubmodule=(r)=>{
    setTab("manage");
    setMode("submodule");
    setEditingSubIds({module_id:r.module_id,submodule_id:r.submodule_id});
    setSubForm({
      module_id:r.module_id||"",
      submodule_id:r.submodule_id||"",
      submodule_name:r.submodule_name||"",
      route_key:r.route_key||"",
      component_key:r.component_key||"",
      submodule_sort:r.submodule_sort??10,
      is_active:!!r.is_active,
      path_override:r.path_override||"",
    });
  };

  /* --------------------------- actions: submodule --------------------------- */
  const saveSubmodule=async()=>{
    // auto-derive route_key if left blank
    const derivedRoute=subForm.route_key?.trim()||slugify(subForm.submodule_name||subForm.submodule_id);

    const payload={
      module_id:subForm.module_id.trim(),
      submodule_id:subForm.submodule_id.trim(),
      submodule_name:subForm.submodule_name.trim(),
      route_key:derivedRoute,
      component_key:subForm.component_key?.trim()||null,
      submodule_sort:Number(subForm.submodule_sort)||10,
      is_active:!!subForm.is_active,
      path_override:subForm.path_override?.trim()||null,
    };

    if(!payload.module_id||!payload.submodule_id||!payload.submodule_name||!payload.route_key){
      toast.error("Module, Submodule ID, Name and Route Key are required");
      return;
    }

    await withBusy(setSaving,async()=>{
      await toastWrite(
        supabase.from("submodule_master").upsert([payload],{onConflict:"module_id,submodule_id",returning:"minimal"}),
        {loading:editingSubIds.module_id?"Updating submodule…":"Creating submodule…",success:"Submodule saved"}
      );
    });

    await fetchAll();
    broadcastSoftRefresh();
    resetForms();
    setTab("preview");
  };

  const deleteSubmodule=async(module_id,submodule_id)=>{
    if(!window.confirm(`Delete submodule "${submodule_id}" in module "${module_id}"?`)) return;

    await toastWrite(
      supabase.from("submodule_master").delete().match({module_id,submodule_id}),
      {loading:"Deleting…",success:"Submodule deleted"}
    );
    await fetchAll();
    broadcastSoftRefresh();
    resetForms();
  };

  /* --------------------------- toggles --------------------------- */
  const toggleModuleActive=async(r)=>{
    await toastWrite(
      supabase.from("module_master").update({is_active:!r.is_active}).eq("module_id",r.module_id),
      {loading:"Updating…",success:"Status updated"}
    );
    await fetchAll();
    broadcastSoftRefresh();
  };

  const toggleSubmoduleActive=async(r)=>{
    await toastWrite(
      supabase.from("submodule_master").update({is_active:!r.is_active}).match({module_id:r.module_id,submodule_id:r.submodule_id}),
      {loading:"Updating…",success:"Status updated"}
    );
    await fetchAll();
    broadcastSoftRefresh();
  };

  /* --------------------------- UI --------------------------- */
  return (
    <div className="p-0">
      {/* Branding header (title only) */}
      <div className="rounded-xl overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-[#2563EB] to-[#3730A3] text-white px-6 py-5">
          <div className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2">
            <Icon name="Layers" />
            Module & Submodule Admin
          </div>
          <div className="text-sm/relaxed text-white/85 mt-0.5">
            Create, edit, delete, and toggle status. Aligned with <code>module_master</code> &amp; <code>submodule_master</code>.
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-3">
        <Button variant={tab==="manage"?"default":"secondary"} onClick={()=>setTab("manage")} className="flex items-center gap-2">
          <Lucide.Settings size={16} /> Manage
        </Button>
        <Button variant={tab==="preview"?"default":"secondary"} onClick={()=>setTab("preview")} className="flex items-center gap-2">
          <Lucide.Eye size={16} /> Preview All
        </Button>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" onClick={fetchAll} className="flex items-center gap-2">
            <Lucide.RefreshCw size={16} /> Refresh
          </Button>
        </div>
      </div>

      {/* Body */}
      {tab==="manage"?(
        <Card>
          <CardContent className="py-5">
            <div className="mb-4">
              <div className="inline-flex rounded-lg border overflow-hidden">
                <button
                  className={`px-3 py-1.5 text-sm ${mode==="module"?"bg-[#2563EB] text-white":"bg-white"}`}
                  onClick={()=>{ setMode("module"); resetForms(); }}
                >
                  Module
                </button>
                <button
                  className={`px-3 py-1.5 text-sm ${mode==="submodule"?"bg-[#2563EB] text-white":"bg-white"}`}
                  onClick={()=>{ setMode("submodule"); resetForms(); }}
                >
                  Submodule
                </button>
              </div>
            </div>

            {mode==="module"?(
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Field label="Module ID (slug, unique)" icon={Lucide.Hash}>
                  <input
                    value={modForm.module_id}
                    onChange={(e)=>setModForm((f)=>({...f,module_id:slugify(e.target.value)}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="e.g. masters"
                  />
                </Field>
                <Field label="Module Name" icon={Lucide.Type}>
                  <input
                    value={modForm.module_name}
                    onChange={(e)=>setModForm((f)=>({...f,module_name:e.target.value}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="e.g. Masters"
                  />
                </Field>
                <Field label="Icon (Lucide name)" icon={Lucide.Sparkles}>
                  <div className="flex items-center gap-2">
                    <input
                      value={modForm.icon_name}
                      onChange={(e)=>setModForm((f)=>({...f,icon_name:e.target.value}))}
                      className="flex-1 border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                      placeholder="e.g. Settings, LayoutDashboard"
                    />
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E5E7EB] bg-white">
                      <Icon name={modForm.icon_name} />
                    </span>
                  </div>
                </Field>
                <Field label="Sort Order" icon={Lucide.ListOrdered}>
                  <input
                    type="number"
                    value={modForm.module_sort}
                    onChange={(e)=>setModForm((f)=>({...f,module_sort:Number(e.target.value)}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="100"
                  />
                </Field>
                <Field label="Status" icon={Lucide.ToggleLeft}>
                  <div className="flex items-center gap-2">
                    <input
                      id="mod-active"
                      type="checkbox"
                      checked={modForm.is_active}
                      onChange={(e)=>setModForm((f)=>({...f,is_active:e.target.checked}))}
                    />
                    <label htmlFor="mod-active" className="text-sm">Active</label>
                  </div>
                </Field>

                <div className="md:col-span-3 flex gap-2 mt-1.5">
                  <Button onClick={saveModule} disabled={saving} className="flex items-center gap-2">
                    {saving?<Lucide.Loader2 size={16} className="animate-spin" />:<Lucide.Save size={16} />}
                    {editingModuleId?"Update Module":"Save Module"}
                  </Button>
                  <Button variant="secondary" onClick={resetForms}>Reset</Button>
                </div>
              </div>
            ):(
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Field label="Parent Module" icon={Lucide.Box}>
                  <select
                    value={subForm.module_id}
                    onChange={(e)=>setSubForm((f)=>({...f,module_id:e.target.value}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10 bg-white"
                  >
                    <option value="">Select module…</option>
                    {modules.map((m)=>(
                      <option key={m.module_id} value={m.module_id}>
                        {m.module_name} ({m.module_id})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Submodule ID (slug, unique per module)" icon={Lucide.Hash}>
                  <input
                    value={subForm.submodule_id}
                    onChange={(e)=>setSubForm((f)=>({...f,submodule_id:slugify(e.target.value)}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="e.g. plant"
                  />
                </Field>
                <Field label="Submodule Name" icon={Lucide.Type}>
                  <input
                    value={subForm.submodule_name}
                    onChange={(e)=>setSubForm((f)=>({...f,submodule_name:e.target.value}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="e.g. Plant Master"
                  />
                </Field>
                <Field label="Route Key (must match route)" icon={Lucide.Route}>
                  <div className="flex items-center gap-2">
                    <input
                      value={subForm.route_key}
                      onChange={(e)=>setSubForm((f)=>({...f,route_key:slugify(e.target.value)}))}
                      className="flex-1 border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                      placeholder="e.g. plant-master"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={()=>setSubForm((f)=>({
                        ...f,
                        route_key:slugify(f.submodule_name||f.submodule_id),
                        component_key:slugify(f.submodule_name||f.submodule_id),
                      }))}
                      className="text-xs"
                    >
                      Auto
                    </Button>
                  </div>
                </Field>
                <Field label="Component Key (optional)" icon={Lucide.Palette}>
                  <input
                    value={subForm.component_key}
                    onChange={(e)=>setSubForm((f)=>({...f,component_key:slugify(e.target.value)}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="e.g. plant-master"
                  />
                </Field>
                <Field label="Sort Order" icon={Lucide.ListOrdered}>
                  <input
                    type="number"
                    value={subForm.submodule_sort}
                    onChange={(e)=>setSubForm((f)=>({...f,submodule_sort:Number(e.target.value)}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="10"
                  />
                </Field>
                <Field label="Status" icon={Lucide.ToggleLeft}>
                  <div className="flex items-center gap-2">
                    <input
                      id="sub-active"
                      type="checkbox"
                      checked={subForm.is_active}
                      onChange={(e)=>setSubForm((f)=>({...f,is_active:e.target.checked}))}
                    />
                    <label htmlFor="sub-active" className="text-sm">Active</label>
                  </div>
                </Field>
                <Field label="Path Override (optional)" icon={Lucide.Link}>
                  <input
                    value={subForm.path_override}
                    onChange={(e)=>setSubForm((f)=>({...f,path_override:e.target.value}))}
                    className="w-full border border-[#D1D5DB] rounded-[10px] px-3 h-10"
                    placeholder="/inbound-flow"
                  />
                </Field>

                <div className="md:col-span-3 flex gap-2 mt-1.5">
                  <Button onClick={saveSubmodule} disabled={saving} className="flex items-center gap-2">
                    {saving?<Lucide.Loader2 size={16} className="animate-spin" />:<Lucide.Save size={16} />}
                    {editingSubIds.module_id?"Update Submodule":"Save Submodule"}
                  </Button>
                  <Button variant="secondary" onClick={resetForms}>Reset</Button>
                </div>
              </div>
            )}

            <Alert className="mt-6">
              <Lucide.Info size={16} />
              <AlertTitle>Tip</AlertTitle>
              <AlertDescription>
                For custom routes (e.g. <code>/inbound-flow</code>), set <b>Path Override</b>. Otherwise
                the app uses <code>/{`{module_id}`}/{`{route_key}`}</code>.
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      ):(
        <Card>
          <CardContent className="py-4">
            {/* Controls in body styled like the preview search box */}
            <div className="flex flex-col gap-2 mb-3">
              <div className="relative">
                <Lucide.Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
                <input
                  value={q}
                  onChange={(e)=>setQ(e.target.value)}
                  placeholder="Search…"
                  className="w-full pl-10 pr-3 h-11 rounded-[10px] border border-[#D1D5DB] focus:ring-2 focus:ring-[#BFDBFE] focus:outline-none"
                />
              </div>
              <div className="text-xs text-[#6B7280]">{filtered.length} / {rows.length} rows</div>
            </div>

            {/* Table wrapper tuned to screenshot */}
            <div className="rounded-xl border border-[#E5E7EB] overflow-hidden shadow-[0_1px_0_rgba(0,0,0,.02)]">
              <div className="overflow-auto">
                <table className="min-w-full text-[13px]">
                  <thead>
                    <tr className="text-left bg-white border-b border-[#E5E7EB]">
                      <th className="px-4 py-3 font-semibold text-[#111827]">Module ID</th>
                      <th className="px-4 py-3 font-semibold text-[#111827]">Description</th>
                      <th className="px-4 py-3 font-semibold text-[#111827]">Status</th>
                      <th className="px-4 py-3 font-semibold text-[#111827]">Route</th>
                      <th className="px-4 py-3 font-semibold text-[#111827]">Sort</th>
                      <th className="px-4 py-3 font-semibold text-right text-[#111827]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {loading?(
                      Array.from({length:6}).map((_,i)=>(
                        <tr key={i} className="border-b border-[#E5E7EB]">
                          <td className="px-4 py-3"><Skeleton className="h-4 w-40" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-4 w-56" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-6 w-16 rounded-full" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-4 w-48" /></td>
                          <td className="px-4 py-3"><Skeleton className="h-4 w-10" /></td>
                          <td className="px-4 py-3 text-right"><Skeleton className="h-8 w-24 ml-auto" /></td>
                        </tr>
                      ))
                    ):filtered.length?(
                      filtered.map((r,idx)=>(
                        <tr key={`${r.module_id}-${r.submodule_id||"root"}-${idx}`} className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB]">
                          {/* Module ID */}
                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-[#111827]">{r.module_id}</div>
                            <div className="text-[11px] text-[#6B7280] inline-flex items-center gap-1">
                              <Icon name={r.icon_name||"LayoutGrid"} />
                              <code>{r.icon_name||"—"}</code>
                            </div>
                          </td>

                          {/* Description */}
                          <td className="px-4 py-3 align-top">
                            {r.submodule_name?(
                              <>
                                <div className="font-medium text-[#111827]">{r.submodule_name}</div>
                                <div className="text-[11px] text-[#6B7280]">{r.module_name}</div>
                              </>
                            ):(
                              <>
                                <div className="font-medium text-[#111827]">{r.module_name}</div>
                                <div className="text-[11px] text-[#9CA3AF] italic">Module root</div>
                              </>
                            )}
                          </td>

                          {/* Status pill (click to toggle) */}
                          <td className="px-4 py-3 align-top">
                            <Badge
                              active={!!r.is_active}
                              onClick={()=>r.submodule_id?toggleSubmoduleActive(r):toggleModuleActive(r)}
                            />
                          </td>

                          {/* Route */}
                          <td className="px-4 py-3 align-top">
                            {r.route_key?(
                              <>
                                <div className="text-[13px] text-[#111827]">{r.route_key}</div>
                                {r.path_override?(
                                  <div className="text-[11px] text-[#6B7280]">
                                    override: <code>{r.path_override}</code>
                                  </div>
                                ):null}
                              </>
                            ):(
                              <span className="text-[#9CA3AF] italic">—</span>
                            )}
                          </td>

                          {/* Sort */}
                          <td className="px-4 py-3 align-top">
                            <div className="text-[13px] text-[#111827]">
                              {r.submodule_id?r.submodule_sort:r.module_sort}
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-2 justify-end">
                              <button
                                type="button"
                                onClick={()=>r.submodule_id?startEditSubmodule(r):startEditModule(r)}
                                title="Edit"
                                className="inline-flex items-center justify-center w-8 h-8 rounded-md
                                           bg-[#F2C94C] hover:bg-[#EAB53B] text-white
                                           border border-[#E0B63B] shadow-sm"
                              >
                                <Lucide.Pencil size={16} />
                              </button>

                              <button
                                type="button"
                                onClick={()=>r.submodule_id?deleteSubmodule(r.module_id,r.submodule_id):deleteModule(r.module_id)}
                                title="Delete"
                                className="inline-flex items-center justify-center w-8 h-8 rounded-md
                                           bg-[#EB5757] hover:bg-[#DC4C4C] text-white
                                           border border-[#D14B4B] shadow-sm"
                              >
                                <Lucide.Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ):(
                      <tr>
                        <td className="px-4 py-6 text-[#6B7280] text-sm" colSpan={6}>
                          No rows match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
