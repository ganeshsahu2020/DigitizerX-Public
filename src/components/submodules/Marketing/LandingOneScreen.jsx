// src/components/submodules/marketing/LandingOneScreen.jsx
import React,{useEffect,useMemo,useRef,useState}from"react";
import{Link}from"react-router-dom";
import toast from"react-hot-toast";
import{
  Mail,User,Building,Briefcase,MessageSquare,Link as LinkIcon,
  CheckCircle,Search,Pencil,Trash2,ChevronDown,BadgeCheck,FileText,Download,Send
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{fetchMyRights,getIsAdmin,hasRight}from"../../../utils/permissions";

/* helpers */
const cx=(...a)=>a.filter(Boolean).join(" ");
const safeTrim=(v)=>String(v??"").trim();

/** super tiny Mustache-ish renderer for preview only (supports {{#if}}…{{else}}…{{/if}}) */
function render(tpl="",ctx={}){
  if(!tpl) return"";

  tpl=tpl.replace(
    /\{\{\#if\s+([a-zA-Z0-9_]+)\s*\}\}([\s\S]*?)\{\{\s*else\s*\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_m,key,whenTrue,whenFalse)=>{
      const v=ctx[key];
      const truthy=!!(Array.isArray(v)?v.length:v);
      return truthy?whenTrue:whenFalse;
    }
  );

  tpl=tpl.replace(
    /\{\{\#if\s+([a-zA-Z0-9_]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_m,key,inner)=>{
      const v=ctx[key];
      const truthy=!!(Array.isArray(v)?v.length:v);
      return truthy?inner:"";
    }
  );

  return tpl.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,(_m,k)=>{
    const v=ctx[k];
    return v==null?"":String(v);
  });
}

const getUTM=()=>{
  try{
    const p=new URLSearchParams(window.location.search);
    return{
      utm_source:p.get("utm_source")||"",
      utm_medium:p.get("utm_medium")||"",
      utm_campaign:p.get("utm_campaign")||""
    };
  }catch{
    return{utm_source:"",utm_medium:"",utm_campaign:""};
  }
};

const pill=(t)=>(
  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 text-emerald-700 px-2 py-0.5 text-xs font-medium">
    <CheckCircle size={12}/>{t}
  </span>
);

const statusPill=(status)=>{
  const s=String(status||"").trim().toLowerCase();
  const label=s?status:"New";

  const cls=(()=>{
    if(s==="sent"||s==="emailed") return"bg-emerald-600/15 text-emerald-700";
    if(s==="queued") return"bg-blue-600/15 text-blue-700";
    if(s==="failed"||s==="bounced") return"bg-rose-600/15 text-rose-700";
    if(s==="unsubscribed") return"bg-slate-700/10 text-slate-700";
    if(s==="new"||!s) return"bg-amber-600/15 text-amber-800";
    return"bg-slate-700/10 text-slate-700";
  })();

  return(
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",cls)}>
      <CheckCircle size={12}/>{label}
    </span>
  );
};

const toCsv=(rows)=>{
  const esc=(v)=>{
    const s=String(v??"");
    if(/[",\n]/.test(s)) return `"${s.replace(/"/g,'""')}"`;
    return s;
  };

  const header=[
    "created_at","name","email","company","role","source","utm_source","utm_medium","utm_campaign","status","email_status","email_sent_at","email_error"
  ];

  const lines=[
    header.join(","),
    ...rows.map((r)=>[
      esc(r.created_at),
      esc(r.name),
      esc(r.email),
      esc(r.company),
      esc(r.role),
      esc(r.source),
      esc(r.utm_source),
      esc(r.utm_medium),
      esc(r.utm_campaign),
      esc(r.status),
      esc(r.email_status),
      esc(r.email_sent_at),
      esc(r.email_error)
    ].join(","))
  ];

  return lines.join("\n");
};

/* ✅ Safe optional download helpers (don’t crash if missing) */
const safeDownloadChecklistPDF=async()=>{
  try{
    const mod=await import("../../../utils/marketingDownloads");
    if(typeof mod?.downloadChecklistPDF==="function"){
      await mod.downloadChecklistPDF();
      return;
    }
  }catch{}
  toast("Checklist download is not configured yet.",{icon:"ℹ️"});
};
const safeDownloadGmpLabelPackCSV=async()=>{
  try{
    const mod=await import("../../../utils/marketingDownloads");
    if(typeof mod?.downloadGmpLabelPackCSV==="function"){
      await mod.downloadGmpLabelPackCSV();
      return;
    }
  }catch{}
  toast("CSV download is not configured yet.",{icon:"ℹ️"});
};

/* ✅ race-friendly session getter */
async function getAccessTokenSoft({retries=2,delayMs=250}={}){
  for(let i=0;i<=retries;i++){
    try{
      const {data:{session}={}}=await supabase.auth.getSession();
      const token=safeTrim(session?.access_token);
      if(token) return token;
    }catch{}
    if(i<retries) await new Promise((r)=>setTimeout(r,delayMs*(i+1)));
  }
  return"";
}

export default function LandingOneScreen(){
  const[tab,setTab]=useState("manage");
  const[loading,setLoading]=useState(true);
  const[rows,setRows]=useState([]);
  const[q,setQ]=useState("");
  const[editing,setEditing]=useState(null);

  // ✅ hard gate for internal/admin-only
  const[canUsePage,setCanUsePage]=useState(false);

  // ✅ gated send actions (admin/edit)
  const[canSend,setCanSend]=useState(false);

  // templates (list + cache for full HTML)
  const[templates,setTemplates]=useState([]);
  const[tplLoading,setTplLoading]=useState(false);
  const tplCacheRef=useRef(new Map()); // slug -> {slug,name,subject,html,text_body}

  // send-to-lead modal (single)
  const[sendLead,setSendLead]=useState(null);
  const[sendTpl,setSendTpl]=useState("");
  const[sendVars,setSendVars]=useState({book_link:"",company_url:""});

  // bulk selection + modal
  const[selected,setSelected]=useState(()=>new Set());
  const[bulkModal,setBulkModal]=useState(null);
  // bulkModal: {tpl_slug:"",book_link:"",company_url:"",tpl:null,previewLeadId:null}

  /* streaming/bulk send states */
  const[isSending,setIsSending]=useState(false);
  const[sendTotal,setSendTotal]=useState(0);
  const[sendDone,setSendDone]=useState(0);
  const[sendSent,setSendSent]=useState(0);
  const[sendFailed,setSendFailed]=useState(0);
  const[sendErrors,setSendErrors]=useState([]);

  const formRef=useRef(null);
  const abortRef=useRef(null);

  const utm=useMemo(()=>getUTM(),[]);

  const fetchTemplates=async({forceFull=false}={})=>{
    setTplLoading(true);
    try{
      const sel=forceFull?"slug,name,subject,html,text_body":"slug,name";
      const{data,error}=await supabase
        .from("marketing_templates")
        .select(sel)
        .order("updated_at",{ascending:false});
      if(error) throw error;

      const list=data||[];
      setTemplates(list.map((t)=>({slug:t.slug,name:t.name})));

      if(forceFull){
        for(const t of list){
          if(t?.slug) tplCacheRef.current.set(t.slug,t);
        }
      }

      const first=list?.[0]?.slug||"";
      setSendTpl((v)=>v||first);
      setBulkModal((m)=>m?({...m,tpl_slug:m.tpl_slug||first}):m);
    }catch(e){
      console.warn("[LandingOneScreen] templates select error:",e);
      toast.error(e?.message||"Failed to load templates");
      setTemplates([]);
    }
    setTplLoading(false);
  };

  const getTemplateFull=async(slug)=>{
    const s=safeTrim(slug);
    if(!s) return null;
    const hit=tplCacheRef.current.get(s);
    if(hit?.html) return hit;

    const{data,error}=await supabase
      .from("marketing_templates")
      .select("slug,name,subject,html,text_body")
      .eq("slug",s)
      .maybeSingle();

    if(error) throw error;
    if(data?.slug) tplCacheRef.current.set(data.slug,data);
    return data||null;
  };

  /* ✅ ACL: internal/admin only + canSend */
  useEffect(()=>{
    (async()=>{
      // 1) admin bypass (fast)
      try{
        const admin=await Promise.race([
          getIsAdmin(),
          new Promise((res)=>setTimeout(()=>res(false),900))
        ]);
        if(admin){
          setCanUsePage(true);
          setCanSend(true);
          fetchTemplates().catch(()=>{});
          return;
        }
      }catch{}

      // 2) internal ACL
      try{
        const ctx=await Promise.race([
          fetchMyRights({force:false,silent:true}),
          new Promise((res)=>setTimeout(()=>res(null),1500))
        ]);

        if(!ctx){
          setCanUsePage(false);
          setCanSend(false);
          return;
        }

        const rk="marketing-landing";
        const internal=!!ctx?.internal;

        if(!internal){
          setCanUsePage(false);
          setCanSend(false);
          return;
        }

        const canView=hasRight(ctx?.rights||{},rk,["View"])||hasRight(ctx?.rights||{},rk,["Update","Edit","Delete"]);
        const canEdit=hasRight(ctx?.rights||{},rk,["Update","Edit","Delete"]);

        setCanUsePage(!!canView);
        setCanSend(!!canEdit);

        if(canView) fetchTemplates().catch(()=>{});
      }catch{
        setCanUsePage(false);
        setCanSend(false);
      }
    })();
  },[]);

  const fetchLeads=async()=>{
    if(!canUsePage){
      setLoading(false);
      setRows([]);
      return;
    }

    setLoading(true);
    try{
      const{data,error}=await supabase
        .from("vw_lead_email_status")
        .select("*")
        .order("created_at",{ascending:false})
        .limit(500);

      if(error){
        console.warn("[LandingOneScreen] leads select error:",error);
        toast.error(error.message||"Failed to load leads");
        setRows([]);
      }else{
        setRows(data||[]);
      }
    }catch(e){
      console.warn("[LandingOneScreen] leads fetch exception:",e);
      toast.error("Failed to load leads");
      setRows([]);
    }
    setLoading(false);
  };

  useEffect(()=>{
    if(canUsePage) fetchLeads();
  },[canUsePage]);

  const filtered=useMemo(()=>{
    const s=q.trim().toLowerCase();
    if(!s) return rows;
    return rows.filter((r)=>{
      const blob=`${r.name??""} ${r.email??""} ${r.company??""} ${r.role??""} ${r.source??""} ${r.status??""} ${r.email_status??""} ${r.utm_source??""} ${r.utm_medium??""} ${r.utm_campaign??""}`.toLowerCase();
      return blob.includes(s);
    });
  },[rows,q]);

  const filteredIds=useMemo(()=>{
    return new Set((filtered||[]).map((r)=>r.id));
  },[filtered]);

  const selectedCount=useMemo(()=>{
    let n=0;
    for(const id of selected) if(filteredIds.has(id)) n++;
    return n;
  },[selected,filteredIds]);

  const getSelectedLeads=useMemo(()=>{
    if(!selected.size) return[];
    const set=selected;
    return (filtered||[]).filter((r)=>set.has(r.id));
  },[filtered,selected]);

  const toggleSelected=(id)=>{
    setSelected((prev)=>{
      const next=new Set(prev);
      if(next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelected=()=>setSelected(new Set());

  const toggleSelectAllFiltered=()=>{
    const ids=(filtered||[]).map((r)=>r.id);
    if(!ids.length) return;

    setSelected((prev)=>{
      const next=new Set(prev);
      const allSelected=ids.every((id)=>next.has(id));
      if(allSelected){
        ids.forEach((id)=>next.delete(id));
      }else{
        ids.forEach((id)=>next.add(id));
      }
      return next;
    });
  };

  const isAllFilteredSelected=useMemo(()=>{
    const ids=(filtered||[]).map((r)=>r.id);
    if(!ids.length) return false;
    return ids.every((id)=>selected.has(id));
  },[filtered,selected]);

  const insertLeadFallback=async(payload)=>{
    const{error}=await supabase.from("leads").insert([payload]);
    if(error) throw error;
  };

  const onSubmit=async(e)=>{
    e.preventDefault();
    const fd=new FormData(formRef.current);

    const payload={
      name:safeTrim(fd.get("name")),
      email:safeTrim(fd.get("email")),
      company:safeTrim(fd.get("company")),
      role:safeTrim(fd.get("role")),
      challenge:safeTrim(fd.get("challenge")),
      source:"lp_one_screen",
      status:"new",
      ...utm
    };

    if(!payload.name||!payload.email){
      toast.error("Name and email are required");
      return;
    }

    const p=(async()=>{
      const base=import.meta.env.VITE_SUPABASE_URL;
      const anon=import.meta.env.VITE_SUPABASE_ANON_KEY;

      if(base&&anon){
        try{
          const url=`${base}/functions/v1/lead`;
          const r=await fetch(url,{
            method:"POST",
            headers:{
              "content-type":"application/json",
              "apikey":anon,
              "authorization":`Bearer ${anon}`
            },
            body:JSON.stringify(payload)
          });
          if(r.ok){
            formRef.current?.reset?.();
            await fetchLeads();
            return;
          }
          const t=await r.text();
          throw new Error(t||`HTTP ${r.status}`);
        }catch(e){
          console.warn("[LandingOneScreen] edge lead failed, fallback to insert:",e?.message||e);
        }
      }

      await insertLeadFallback(payload);
      formRef.current?.reset?.();
      await fetchLeads();
    })();

    toast.promise(p,{
      loading:"Saving lead…",
      success:"Lead saved. Checklist flow will run if configured.",
      error:(err)=>`Save failed: ${String(err?.message||err)}`
    });

    await p.catch(()=>{});
  };

  const onDelete=async(row)=>{
    const p=(async()=>{
      const{error}=await supabase.from("leads").delete().eq("id",row.id);
      if(error) throw error;

      setSelected((prev)=>{
        const next=new Set(prev);
        next.delete(row.id);
        return next;
      });

      await fetchLeads();
    })();

    toast.promise(p,{
      loading:"Deleting…",
      success:"Deleted",
      error:(e)=>`Delete failed: ${e.message||e}`
    });

    await p.catch(()=>{});
  };

  const onUpdate=async(e)=>{
    e.preventDefault();
    const fd=new FormData(e.currentTarget);
    const update={
      name:safeTrim(fd.get("name")),
      company:safeTrim(fd.get("company")),
      role:safeTrim(fd.get("role")),
      challenge:safeTrim(fd.get("challenge")),
      source:safeTrim(fd.get("source"))||"lp_one_screen",
      status:safeTrim(fd.get("status"))||"new"
    };

    const p=(async()=>{
      const{error}=await supabase.from("leads").update(update).eq("id",editing.id);
      if(error) throw error;
      setEditing(null);
      await fetchLeads();
    })();

    toast.promise(p,{
      loading:"Updating…",
      success:"Updated",
      error:(e)=>`Update failed: ${e.message||e}`
    });

    await p.catch(()=>{});
  };

  const exportFiltered=()=>{
    if(!filtered?.length){
      toast("Nothing to export",{icon:"ℹ️"});
      return;
    }
    const csv=toCsv(filtered);
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob);

    const a=document.createElement("a");
    const stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");
    a.href=url;
    a.download=`digitizerx-leads-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const openSendToLead=(lead)=>{
    if(!canSend){
      toast.error("You don’t have permission to send.");
      return;
    }
    setSendLead(lead);
    setSendVars((v)=>({
      ...v,
      book_link:v.book_link||"https://digitizerx.space/services",
      company_url:v.company_url||"https://digitizerx.space"
    }));
    if(!templates.length) fetchTemplates().catch(()=>{});
  };

  const openBulkSend=async()=>{
    if(!canSend){
      toast.error("You don’t have permission to send.");
      return;
    }
    const leads=getSelectedLeads;
    if(!leads.length){
      toast("Select at least 1 lead",{icon:"ℹ️"});
      return;
    }

    if(!templates.length) await fetchTemplates().catch(()=>{});
    const initSlug=sendTpl||templates?.[0]?.slug||"";

    setBulkModal({
      tpl_slug:initSlug,
      book_link:"https://digitizerx.space/services",
      company_url:"https://digitizerx.space",
      tpl:null,
      previewLeadId:leads?.[0]?.id||null
    });

    try{
      const tpl=await getTemplateFull(initSlug);
      setBulkModal((m)=>m?({...m,tpl}):m);
    }catch(e){
      toast.error(e?.message||"Failed to load template");
    }
  };

  const callSendCampaignJson=async({template_slug,to_email,vars,segment,lead_id,timeoutMs=30000,signal}={})=>{
    const base=import.meta.env.VITE_SUPABASE_URL;
    const anon=import.meta.env.VITE_SUPABASE_ANON_KEY;

    if(!base||!anon) throw new Error("Supabase env missing (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)");

    const token=await getAccessTokenSoft({retries:3,delayMs:250});
    if(!token) throw new Error("Login required");

    const url=`${base}/functions/v1/send-campaign`;

    const controller=new AbortController();
    const mergedSignal=signal||controller.signal;
    const t=setTimeout(()=>controller.abort(),timeoutMs);

    const res=await fetch(url,{
      method:"POST",
      headers:{
        "content-type":"application/json",
        "apikey":anon,
        "authorization":`Bearer ${token}`
      },
      body:JSON.stringify({template_slug,to_email,vars,segment,lead_id}),
      signal:mergedSignal
    }).finally(()=>clearTimeout(t));

    return res;
  };

  const sendToThisLead=async()=>{
    if(!sendLead) return;
    if(!sendTpl){
      toast.error("Choose a template");
      return;
    }

    const payload={
      template_slug:sendTpl,
      to_email:sendLead.email,
      lead_id:sendLead.id,
      vars:{
        name:sendLead.name||"there",
        company:sendLead.company||"",
        role:sendLead.role||"",
        book_link:sendVars.book_link||"https://digitizerx.space/services",
        company_url:sendVars.company_url||"https://digitizerx.space"
      }
    };

    const p=(async()=>{
      const res=await callSendCampaignJson({...payload,timeoutMs:25000});

      let txt="";
      try{txt=await res.text();}catch{}
      let json={};
      try{json=txt?JSON.parse(txt):{};}catch{}

      if(!res.ok){
        throw new Error(json?.error||json?.message||txt||`HTTP ${res.status}`);
      }

      const key=safeTrim(json?.idempotency_key||json?.key||json?.request_id)
        ||`send-campaign:${payload.template_slug}:${String(payload.lead_id||payload.to_email).toLowerCase()}`;

      try{
        await supabase
          .from("leads")
          .update({
            status:"queued",
            last_email_status:"queued",
            last_email_idempotency_key:key||null,
            last_email_template_slug:payload.template_slug||null
          })
          .eq("id",sendLead.id);
      }catch{}

      setSendLead(null);
      fetchLeads().catch(()=>{});
      return json;
    })();

    toast.promise(p,{
      loading:"Queueing + sending…",
      success:()=>`Queued. Status will update automatically.`,
      error:(e)=>String(e?.message||e)
    });

    await p.catch(()=>{});
  };

  const bulkSendNow=async()=>{
    if(!bulkModal) return;
    const leads=getSelectedLeads;
    if(!leads.length){
      toast("No leads selected",{icon:"ℹ️"});
      return;
    }

    const slug=safeTrim(bulkModal.tpl_slug);
    if(!slug){
      toast.error("Choose a template");
      return;
    }

    setIsSending(true);
    setSendTotal(leads.length);
    setSendDone(0);
    setSendSent(0);
    setSendFailed(0);
    setSendErrors([]);

    try{
      try{abortRef.current?.abort?.();}catch{}
      abortRef.current=new AbortController();

      for(const lead of leads){
        // allow cancel mid-way
        if(abortRef.current.signal.aborted) throw new Error("Cancelled");

        const vars={
          name:lead.name||"there",
          company:lead.company||"",
          role:lead.role||"",
          checklist_url:lead.checklist_url||lead.checklist||"", // harmless if empty
          label_csv_url:lead.label_csv_url||"",
          book_link:bulkModal.book_link||"https://digitizerx.space/services",
          company_url:bulkModal.company_url||"https://digitizerx.space"
        };

        try{
          const res=await callSendCampaignJson({
            template_slug:slug,
            to_email:lead.email,
            lead_id:lead.id,
            vars,
            timeoutMs:25000,
            signal:abortRef.current.signal
          });

          let txt="";
          try{txt=await res.text();}catch{}
          let json={};
          try{json=txt?JSON.parse(txt):{};}catch{}

          if(!res.ok){
            throw new Error(json?.error||json?.message||txt||`HTTP ${res.status}`);
          }

          setSendSent((v)=>v+1);
        }catch(e){
          setSendFailed((v)=>v+1);
          setSendErrors((arr)=>[...arr,{email:lead.email,error:String(e?.message||e)}]);
        }finally{
          setSendDone((v)=>v+1);
        }
      }

      toast.success(`Bulk queued: ${leads.length-sendFailed} • Failed: ${sendFailed}`);
      setBulkModal(null);
      clearSelected();
      fetchLeads().catch(()=>{});
    }catch(e){
      toast.error(`Bulk send failed: ${String(e?.message||e)}`);
    }finally{
      setIsSending(false);
    }
  };

  const cancelSending=()=>{
    try{abortRef.current?.abort?.();}catch{}
    setIsSending(false);
  };

  const bulkPreviewLead=useMemo(()=>{
    if(!bulkModal) return null;
    const leads=getSelectedLeads;
    if(!leads.length) return null;
    const id=bulkModal.previewLeadId||leads[0].id;
    return leads.find((l)=>l.id===id)||leads[0];
  },[bulkModal,getSelectedLeads]);

  const bulkPreviewHtml=useMemo(()=>{
    if(!bulkModal?.tpl?.html||!bulkPreviewLead) return"";
    return render(bulkModal.tpl.html,{
      name:bulkPreviewLead.name||"there",
      company:bulkPreviewLead.company||"",
      role:bulkPreviewLead.role||"",
      book_link:bulkModal.book_link||"https://digitizerx.space/services",
      company_url:bulkModal.company_url||"https://digitizerx.space",
      unsubscribe_url:"",
      checklist_url:bulkPreviewLead.checklist_url||"",
      label_csv_url:bulkPreviewLead.label_csv_url||""
    });
  },[bulkModal,bulkPreviewLead]);

  // legacy segment send (kept as-is) — now optional, but bulk is the safer path
  const sendCampaign=async(slug="p11-checklist-followup")=>{
    if(!canSend){
      toast.error("You don’t have permission to send campaigns.");
      return;
    }
    toast("Use Bulk Send for full transparency (recommended).",{icon:"ℹ️"});
    setIsSending(false);
  };

  if(!canUsePage){
    return(
      <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 text-white p-6">
        <div className="flex items-center gap-2">
          <BadgeCheck className="w-6 h-6"/>
          <div className="font-semibold text-lg">DigitizerX Marketing</div>
        </div>
        <div className="mt-3 text-white/80">
          This page is internal/admin only.
        </div>
      </div>
    );
  }

  return(
    <div className="min-h-[calc(100vh-2rem)] bg-gradient-to-b from-blue-700 to-blue-900 text-white rounded-2xl overflow-hidden border border-white/10">
      <header className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
          <BadgeCheck className="w-6 h-6"/> DigitizerX Marketing
        </h1>
        <p className="text-white/80 mt-1">Lead capture & outbound (admin panel)</p>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <div className="rounded-2xl bg-white text-slate-900 shadow border border-slate-200 overflow-hidden">
          <div className="flex items-center gap-1 p-2 border-b">
            <button
              type="button"
              onClick={()=>setTab("manage")}
              className={cx("px-4 py-2 rounded-lg text-sm font-medium",tab==="manage"?"bg-blue-600 text-white":"hover:bg-slate-100")}
            >
              Manage
            </button>
            <button
              type="button"
              onClick={()=>setTab("preview")}
              className={cx("px-4 py-2 rounded-lg text-sm font-medium",tab==="preview"?"bg-blue-600 text-white":"hover:bg-slate-100")}
            >
              Leads
            </button>

            {tab==="preview"&&(
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {canSend&&selectedCount>0&&(
                  <button
                    type="button"
                    onClick={openBulkSend}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500"
                    title="Bulk send to selected leads"
                  >
                    <Send size={16}/> Bulk Send ({selectedCount})
                  </button>
                )}

                <button
                  type="button"
                  onClick={exportFiltered}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                  title="Export filtered leads to CSV"
                >
                  <Download size={16}/> Export CSV
                </button>
              </div>
            )}

            {tab==="manage"&&(
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {canSend&&(
                  <button
                    type="button"
                    onClick={()=>sendCampaign()}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600/15 text-emerald-700 px-3 py-1.5 text-sm font-semibold hover:bg-emerald-600/25"
                    title="Legacy segment send (use Bulk Send for transparency)"
                  >
                    <Send size={16}/> Segment Send (legacy)
                  </button>
                )}

                <button
                  type="button"
                  onClick={safeDownloadChecklistPDF}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                >
                  <FileText size={16}/> PDF Checklist
                </button>

                <button
                  type="button"
                  onClick={safeDownloadGmpLabelPackCSV}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                >
                  <Download size={16}/> Label CSV
                </button>

                <Link
                  to="/dashboard/marketing/templates-admin"
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50"
                  title="Open Templates Admin"
                >
                  Templates
                </Link>
              </div>
            )}
          </div>

          {tab==="manage"&&(
            <section className="p-5 md:p-6">
              <div className="grid md:grid-cols-2 gap-6">
                <form ref={formRef} onSubmit={onSubmit} className="space-y-4">
                  <h2 className="text-lg font-semibold">Get the Part 11 readiness checklist</h2>
                  <p className="text-slate-600 -mt-1">We’ll save the lead and trigger email flow if configured.</p>

                  <label className="block text-sm font-medium text-slate-700">Full name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 text-blue-600" size={18}/>
                    <input name="name" required placeholder="Jane Doe" className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <label className="block text-sm font-medium text-slate-700">Work email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 text-blue-600" size={18}/>
                    <input name="email" required type="email" placeholder="jane@company.com" className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Company</label>
                      <div className="relative">
                        <Building className="absolute left-3 top-2.5 text-blue-600" size={18}/>
                        <input name="company" placeholder="Acme CDMO" className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"/>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Role</label>
                      <div className="relative">
                        <Briefcase className="absolute left-3 top-2.5 text-blue-600" size={18}/>
                        <input name="role" placeholder="QA / CSV / Manufacturing" className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"/>
                        <ChevronDown className="absolute right-3 top-2.5 text-slate-400" size={18}/>
                      </div>
                    </div>
                  </div>

                  <label className="block text-sm font-medium text-slate-700">Top challenge (optional)</label>
                  <div className="relative">
                    <MessageSquare className="absolute left-3 top-2.5 text-blue-600" size={18}/>
                    <input name="challenge" placeholder="e-sign, audit trail, labels…" className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Tracking</label>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {utm.utm_source&&<span className="rounded-full bg-blue-600/10 text-blue-700 text-xs px-2 py-1">src:{utm.utm_source}</span>}
                      {utm.utm_medium&&<span className="rounded-full bg-blue-600/10 text-blue-700 text-xs px-2 py-1">med:{utm.utm_medium}</span>}
                      {utm.utm_campaign&&<span className="rounded-full bg-blue-600/10 text-blue-700 text-xs px-2 py-1">cmp:{utm.utm_campaign}</span>}
                      {!(utm.utm_source||utm.utm_medium||utm.utm_campaign)&&(<span className="text-xs text-slate-500">No UTM detected</span>)}
                    </div>
                  </div>

                  <button type="submit" className="w-full md:w-auto rounded-lg bg-emerald-600 text-white font-semibold px-5 py-2.5 hover:bg-emerald-500">
                    Save lead
                  </button>

                  <p className="text-[11px] text-slate-500">By submitting, you agree to receive product emails from DigitizerX. Unsubscribe anytime.</p>
                </form>

                <aside className="rounded-xl border p-4 bg-slate-50">
                  <h3 className="font-semibold text-slate-800">What you get</h3>
                  <ul className="mt-3 space-y-2 text-sm text-slate-700">
                    <li className="flex items-center gap-2">{pill("10-pt checklist")} Part 11/Annex 11 essentials.</li>
                    <li className="flex items-center gap-2">{pill("3-min demo")} Weighing→Labels→QA Release.</li>
                    <li className="flex items-center gap-2">{pill("GMP Label CSV")} FEFO-ready label schema.</li>
                  </ul>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button type="button" onClick={safeDownloadChecklistPDF} className="inline-flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-white">
                      <FileText size={16}/> PDF
                    </button>
                    <button type="button" onClick={safeDownloadGmpLabelPackCSV} className="inline-flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-white">
                      <Download size={16}/> CSV
                    </button>
                  </div>

                  <div className="mt-4 rounded-lg border bg-white p-3">
                    <div className="text-xs text-slate-500">Health</div>
                    <div className="text-sm text-slate-700 mt-1">
                      Leads loaded: <b>{loading?"…":rows.length}</b>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      If leads are always 0, check <code>leads</code> table + RLS.
                    </div>
                  </div>
                </aside>
              </div>
            </section>
          )}

          {tab==="preview"&&(
            <section className="p-5 md:p-6">
              <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 text-slate-400" size={18}/>
                  <input
                    value={q}
                    onChange={(e)=>setQ(e.target.value)}
                    placeholder="Search name/email/company/utm/status…"
                    className="w-full rounded-lg border px-10 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="text-sm text-slate-600">{filtered.length} of {rows.length} leads</div>
              </div>

              <div className="mt-4 overflow-x-auto rounded-lg border">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr className="text-left">
                      <th className="px-3 py-2 w-10">
                        <input
                          type="checkbox"
                          checked={isAllFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          title="Select all (filtered)"
                          className="h-4 w-4"
                        />
                      </th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Company</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">UTM</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading&&Array.from({length:6}).map((_,i)=>(
                      <tr key={`sk-${i}`} className="animate-pulse">
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-4"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-28"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-40"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-28"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-24"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-20"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-32"/></td>
                        <td className="px-3 py-2"><div className="h-4 bg-slate-200 rounded w-16"/></td>
                        <td className="px-3 py-2 text-right"><div className="h-4 bg-slate-200 rounded w-28 ml-auto"/></td>
                      </tr>
                    ))}

                    {!loading&&filtered.map((r)=>(
                      <tr key={r.id} className="border-t">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selected.has(r.id)}
                            onChange={()=>toggleSelected(r.id)}
                            className="h-4 w-4"
                          />
                        </td>
                        <td className="px-3 py-2">{r.name||"—"}</td>
                        <td className="px-3 py-2">
                          <a href={`mailto:${r.email}`} className="text-blue-700 hover:underline inline-flex items-center gap-1">
                            <Mail size={14}/>{r.email}
                          </a>
                        </td>
                        <td className="px-3 py-2">{r.company||"—"}</td>
                        <td className="px-3 py-2">{r.role||"—"}</td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5">
                            <LinkIcon size={12}/>{r.source||"lp_one_screen"}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {r.utm_source&&<span className="px-2 py-0.5 bg-blue-600/10 text-blue-700 rounded-full">{r.utm_source}</span>}
                            {r.utm_medium&&<span className="px-2 py-0.5 bg-blue-600/10 text-blue-700 rounded-full">{r.utm_medium}</span>}
                            {r.utm_campaign&&<span className="px-2 py-0.5 bg-blue-600/10 text-blue-700 rounded-full">{r.utm_campaign}</span>}
                            {!(r.utm_source||r.utm_medium||r.utm_campaign)&&<span className="text-slate-400">—</span>}
                          </div>
                        </td>

                        <td className="px-3 py-2">
                          <div>
                            {statusPill(r.email_status||r.status)}
                            {(String(r.email_status||"").toLowerCase()==="failed"&&r.email_error)?(
                              <div className="text-[11px] text-rose-700 mt-1">{r.email_error}</div>
                            ):null}
                          </div>
                        </td>

                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            {canSend&&(
                              <button
                                type="button"
                                onClick={()=>openSendToLead(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25"
                                title="Send a selected template to this lead"
                              >
                                <Send size={14}/> Send
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={()=>setEditing(r)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 text-amber-700 hover:bg-amber-500/25"
                            >
                              <Pencil size={14}/> Edit
                            </button>
                            <button
                              type="button"
                              onClick={()=>onDelete(r)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/15 text-rose-700 hover:bg-rose-500/25"
                            >
                              <Trash2 size={14}/> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {!loading&&!filtered.length&&(
                      <tr><td colSpan={9} className="px-3 py-6 text-center text-slate-500">No leads found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {canSend&&selectedCount>0&&(
                <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
                  <div>
                    Selected (filtered): <b>{selectedCount}</b>
                    <button type="button" onClick={clearSelected} className="ml-2 text-blue-700 hover:underline">Clear</button>
                  </div>
                  <button
                    type="button"
                    onClick={openBulkSend}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
                  >
                    <Send size={16}/> Bulk Send ({selectedCount})
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {/* Edit modal */}
      {editing&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white text-slate-900 shadow">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <h3 className="font-semibold">Edit lead</h3>
              <button type="button" onClick={()=>setEditing(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>
            <form onSubmit={onUpdate} className="p-5 grid gap-3">
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Full name</label>
                  <input name="name" defaultValue={editing.name||""} className="w-full rounded-lg border px-3 py-2"/>
                </div>
                <div>
                  <label className="text-sm font-medium">Email (locked)</label>
                  <input defaultValue={editing.email||""} disabled className="w-full rounded-lg border px-3 py-2 bg-slate-50 text-slate-600"/>
                </div>
                <div>
                  <label className="text-sm font-medium">Company</label>
                  <input name="company" defaultValue={editing.company||""} className="w-full rounded-lg border px-3 py-2"/>
                </div>
                <div>
                  <label className="text-sm font-medium">Role</label>
                  <input name="role" defaultValue={editing.role||""} className="w-full rounded-lg border px-3 py-2"/>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Top challenge</label>
                <input name="challenge" defaultValue={editing.challenge||""} className="w-full rounded-lg border px-3 py-2"/>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Source</label>
                  <input name="source" defaultValue={editing.source||"lp_one_screen"} className="w-full rounded-lg border px-3 py-2"/>
                </div>
                <div>
                  <label className="text-sm font-medium">Status</label>
                  <input name="status" defaultValue={editing.status||"new"} className="w-full rounded-lg border px-3 py-2" placeholder="new / queued / sent / failed"/>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button type="button" onClick={()=>setEditing(null)} className="px-4 py-2 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send-to-lead modal (single) */}
      {sendLead&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white text-slate-900 shadow overflow-hidden">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div>
                <div className="font-semibold">Send to lead</div>
                <div className="text-xs text-slate-500">{sendLead.email}</div>
              </div>
              <button type="button" onClick={()=>setSendLead(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>

            <div className="p-5 grid gap-4">
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Template</label>
                  <select
                    value={sendTpl}
                    onChange={(e)=>setSendTpl(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                  >
                    {tplLoading&&<option value="">Loading…</option>}
                    {!tplLoading&&templates.map((t)=>(
                      <option key={t.slug} value={t.slug}>{t.name||t.slug}</option>
                    ))}
                    {!tplLoading&&!templates.length&&<option value="">No templates</option>}
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium">Book link</label>
                  <input
                    value={sendVars.book_link||""}
                    onChange={(e)=>setSendVars((v)=>({...v,book_link:e.target.value}))}
                    className="w-full rounded-lg border px-3 py-2"
                    placeholder="https://digitizerx.space/services"
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Company URL</label>
                  <input
                    value={sendVars.company_url||""}
                    onChange={(e)=>setSendVars((v)=>({...v,company_url:e.target.value}))}
                    className="w-full rounded-lg border px-3 py-2"
                    placeholder="https://digitizerx.space"
                  />
                </div>
                <div className="text-xs text-slate-500 flex items-end">
                  Vars auto-filled: name/company/role
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={()=>setSendLead(null)} className="px-4 py-2 rounded-lg border">Cancel</button>
                <button type="button" onClick={sendToThisLead} className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500">
                  <Send size={16} className="inline-block mr-2"/> Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Send modal */}
      {bulkModal&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-6xl rounded-2xl bg-white text-slate-900 shadow overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <div>
                <div className="font-semibold">Bulk send</div>
                <div className="text-xs text-slate-500">Recipients: {getSelectedLeads.length}</div>
              </div>
              <button type="button" onClick={()=>setBulkModal(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>

            <div className="p-5 grid lg:grid-cols-2 gap-4 overflow-y-auto">
              <div className="space-y-3">
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Template</label>
                    <select
                      value={bulkModal.tpl_slug||""}
                      onChange={async(e)=>{
                        const slug=e.target.value;
                        setBulkModal((m)=>m?({...m,tpl_slug:slug,tpl:null}):m);
                        try{
                          const tpl=await getTemplateFull(slug);
                          setBulkModal((m)=>m?({...m,tpl}):m);
                        }catch(err){
                          toast.error(err?.message||"Failed to load template");
                        }
                      }}
                      className="w-full rounded-lg border px-3 py-2"
                    >
                      {tplLoading&&<option value="">Loading…</option>}
                      {!tplLoading&&templates.map((t)=>(
                        <option key={t.slug} value={t.slug}>{t.name||t.slug}</option>
                      ))}
                      {!tplLoading&&!templates.length&&<option value="">No templates</option>}
                    </select>
                  </div>

                  <div>
                    <label className="text-sm font-medium">Preview recipient</label>
                    <select
                      value={bulkModal.previewLeadId||""}
                      onChange={(e)=>setBulkModal((m)=>m?({...m,previewLeadId:e.target.value}):m)}
                      className="w-full rounded-lg border px-3 py-2"
                    >
                      {getSelectedLeads.slice(0,50).map((l)=>(
                        <option key={l.id} value={l.id}>{(l.name||"—")+" · "+(l.email||"")}</option>
                      ))}
                    </select>
                    {getSelectedLeads.length>50&&(
                      <div className="text-[11px] text-slate-500 mt-1">Showing first 50 recipients for preview selector.</div>
                    )}
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Book link</label>
                    <input
                      value={bulkModal.book_link||""}
                      onChange={(e)=>setBulkModal((m)=>m?({...m,book_link:e.target.value}):m)}
                      className="w-full rounded-lg border px-3 py-2"
                      placeholder="https://digitizerx.space/services"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Company URL</label>
                    <input
                      value={bulkModal.company_url||""}
                      onChange={(e)=>setBulkModal((m)=>m?({...m,company_url:e.target.value}):m)}
                      className="w-full rounded-lg border px-3 py-2"
                      placeholder="https://digitizerx.space"
                    />
                  </div>
                </div>

                <div className="rounded-lg border bg-slate-50 p-3">
                  <div className="text-xs text-slate-600 font-medium">Recipients</div>
                  <div className="mt-2 max-h-44 overflow-auto rounded border bg-white">
                    <table className="min-w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-3 py-2 text-left">Name</th>
                          <th className="px-3 py-2 text-left">Email</th>
                          <th className="px-3 py-2 text-left">Company</th>
                        </tr>
                      </thead>
                      <tbody>
                        {getSelectedLeads.map((l)=>(
                          <tr key={l.id} className="border-t">
                            <td className="px-3 py-2">{l.name||"—"}</td>
                            <td className="px-3 py-2">{l.email||"—"}</td>
                            <td className="px-3 py-2">{l.company||"—"}</td>
                          </tr>
                        ))}
                        {!getSelectedLeads.length&&(
                          <tr><td colSpan={3} className="px-3 py-4 text-slate-500">No recipients.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onClick={()=>setBulkModal(null)} className="px-4 py-2 rounded-lg border hover:bg-slate-50">Cancel</button>
                  <button
                    type="button"
                    onClick={bulkSendNow}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 inline-flex items-center gap-2"
                    disabled={!getSelectedLeads.length||!safeTrim(bulkModal.tpl_slug)}
                  >
                    <Send size={16}/> Send to {getSelectedLeads.length}
                  </button>
                </div>

                <div className="text-[11px] text-slate-500">
                  One request per lead (most reliable) with per-lead personalization (name/company/role).
                </div>
              </div>

              <div className="min-h-0 flex flex-col gap-3">
                <div className="border rounded-lg p-3 min-h-0 flex-1 overflow-y-auto">
                  <div className="text-xs text-slate-500 mb-2 sticky top-0 bg-white/90">Preview</div>
                  {!bulkModal.tpl?.html?(
                    <div className="text-sm text-slate-500">Loading template preview…</div>
                  ):(
                    <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html:bulkPreviewHtml}}/>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk progress modal */}
      {isSending&&(
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white text-slate-900 shadow">
            <div className="px-5 py-3 border-b flex items-center justify-between">
              <h3 className="font-semibold">Sending…</h3>
              <span className="text-sm text-slate-500">{sendDone}/{sendTotal}</span>
            </div>
            <div className="p-5 space-y-4">
              <div className="h-2 w-full bg-slate-200 rounded">
                <div
                  className="h-2 bg-emerald-500 rounded"
                  style={{width:sendTotal?`${Math.min(100,Math.round((sendDone/sendTotal)*100))}%`:"0%"}}
                />
              </div>
              <div className="text-sm">
                <span className="text-emerald-600 font-medium">Queued: {sendSent}</span>
                <span className="mx-3">•</span>
                <span className="text-rose-600 font-medium">Failed: {sendFailed}</span>
              </div>

              {sendErrors.length>0&&(
                <div className="max-h-56 overflow-auto border rounded">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50">
                      <tr><th className="px-3 py-2 text-left">Email</th><th className="px-3 py-2 text-left">Error</th></tr>
                    </thead>
                    <tbody>
                      {sendErrors.map((e,i)=>(
                        <tr key={i} className="border-t">
                          <td className="px-3 py-2">{e.email}</td>
                          <td className="px-3 py-2 text-rose-700">{e.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t flex items-center justify-end gap-2">
              <button type="button" onClick={cancelSending} className="px-4 py-2 rounded-lg border">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}