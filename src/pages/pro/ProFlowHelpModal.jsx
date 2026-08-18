// src/pages/pro/ProFlowHelpModal.jsx
import React,{useEffect,useMemo,useRef,useState,useCallback}from"react";
import{Info,X,ArrowRight,CheckCircle2,LockKeyhole,ChevronDown,ExternalLink}from"lucide-react";
import{useNavigate}from"react-router-dom";

const cx=(...a)=>a.filter(Boolean).join(" ");
const safeTrim=(v)=>String(v??"").trim();

const titleize=(s="")=>
  String(s||"")
    .replace(/[-_]+/g," ")
    .replace(/\b\w/g,(m)=>m.toUpperCase());

export default function ProFlowHelpModal({
  open,
  onClose,
  title,
  // NEW
  currentFlowKey,
  allGroups,
  // For current flow only (server-backed)
  completedSteps
}){
  const nav=useNavigate();
  const panelRef=useRef(null);
  const closeBtnRef=useRef(null);

  const doneSet=useMemo(()=>{
    return new Set(Array.isArray(completedSteps)?completedSteps:[]);
  },[completedSteps]);

  const groups=useMemo(()=>{
    return Array.isArray(allGroups)?allGroups:[];
  },[allGroups]);

  const[expanded,setExpanded]=useState({});

  useEffect(()=>{
    if(!open) return;
    const prev=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const t=setTimeout(()=>{closeBtnRef.current?.focus?.();},0);

    const onKeyDown=(e)=>{
      if(e.key==="Escape"){
        e.preventDefault();
        onClose?.();
        return;
      }
      if(e.key==="Tab"&&panelRef.current){
        const nodes=panelRef.current.querySelectorAll(
          'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'
        );
        if(!nodes.length) return;
        const first=nodes[0];
        const last=nodes[nodes.length-1];
        if(e.shiftKey&&document.activeElement===first){
          e.preventDefault();
          last.focus();
        }else if(!e.shiftKey&&document.activeElement===last){
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown",onKeyDown);

    // default expand: the current flow’s group (plus first group)
    setExpanded((prev2)=>{
      const next={...prev2};
      if(groups?.[0]?.groupKey) next[groups[0].groupKey]=true;

      const cur=String(currentFlowKey||"");
      for(const g of (groups||[])){
        const hasCur=(g?.flows||[]).some((f)=>String(f?.flowKey||"")===cur);
        if(hasCur&&g?.groupKey) next[g.groupKey]=true;
      }
      return next;
    });

    return()=>{
      clearTimeout(t);
      document.body.style.overflow=prev;
      window.removeEventListener("keydown",onKeyDown);
    };
  },[open,onClose,groups,currentFlowKey]);

  const toggleGroup=useCallback((k)=>{
    const kk=safeTrim(k);
    if(!kk) return;
    setExpanded((p)=>({...p,[kk]:!p[kk]}));
  },[]);

  const openFlow=useCallback((flowKey)=>{
    const fk=safeTrim(flowKey);
    if(!fk) return;
    nav(`/dashboard/pro-flow/${fk}`);
    onClose?.();
  },[nav,onClose]);

  const learnMore=useCallback((flowKey,stepKey)=>{
    const fk=safeTrim(flowKey);
    const sk=safeTrim(stepKey);
    if(!fk||!sk) return;
    nav(`/dashboard/pro-flow/learn/${fk}/${sk}`);
    onClose?.();
  },[nav,onClose]);

  if(!open) return null;

  return(
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title||"How this flow works"}
      onMouseDown={(e)=>{
        if(e.target===e.currentTarget) onClose?.();
      }}
    >
      <div className="absolute inset-0 bg-black/55"/>

      <div
        ref={panelRef}
        className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onMouseDown={(e)=>e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0 flex items-start gap-2">
            <div className="mt-0.5 h-9 w-9 rounded-xl bg-blue-50 border border-blue-100 grid place-items-center shrink-0">
              <Info className="h-5 w-5 text-blue-700"/>
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">
                {title||"Learning instructions"}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Follow the steps to unlock modules for reuse.
              </div>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center"
            aria-label="Close"
            title="Close"
          >
            <X size={18}/>
          </button>
        </div>

        <div className="px-4 py-4 max-h-[72vh] overflow-auto">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-sm font-semibold text-slate-900">How to complete this roadmap</div>
              <ul className="mt-2 space-y-1 text-sm text-slate-700 list-disc pl-5">
                <li>Pick a flow (module) and follow steps in order.</li>
                <li>Use the Coach Panel to open the next step and confirm completion.</li>
                <li>“Learn more” opens a detail page (placeholder now) so you can add SOP-style guidance later.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
              <div className="text-sm font-semibold text-blue-900">GMP note: do not skip</div>
              <div className="mt-1 text-sm text-blue-900/90">
                This learning flow simulates operator qualification. The sequence matters because each step builds the context for the next step.
              </div>
              <ul className="mt-2 space-y-1 text-sm text-blue-900/90 list-disc pl-5">
                <li>Do: follow the order, review outcomes, keep notes.</li>
                <li>Don’t: jump to later steps before completing prerequisites.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="text-sm font-semibold text-slate-900">Full roadmap</div>

              {!groups.length?(
                <div className="mt-2 text-sm text-slate-600">
                  No flows configured yet.
                </div>
              ):(
                <div className="mt-2 space-y-3">
                  {groups.map((g)=>{
                    const gk=safeTrim(g?.groupKey);
                    const isOpen=!!expanded[gk];
                    return(
                      <div key={gk||Math.random()} className="rounded-xl border border-slate-200 overflow-hidden">
                        <button
                          type="button"
                          onClick={()=>toggleGroup(gk)}
                          className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 flex items-center justify-between"
                        >
                          <div className="text-sm font-semibold text-slate-900">
                            {safeTrim(g?.title)||"Group"}
                          </div>
                          <ChevronDown className={cx("h-4 w-4 text-slate-600 transition-transform",isOpen?"rotate-180":"")}/>
                        </button>

                        {isOpen?(
                          <div className="p-3 space-y-3 bg-white">
                            {(g?.flows||[]).map((f)=>{
                              const fk=safeTrim(f?.flowKey);
                              const ft=safeTrim(f?.title)||titleize(fk);
                              const isCurrent=fk&&safeTrim(currentFlowKey)===fk;

                              return(
                                <div key={fk} className={cx(
                                  "rounded-xl border px-3 py-3",
                                  isCurrent?"border-blue-200 bg-blue-50":"border-slate-200 bg-white"
                                )}>
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold text-slate-900 truncate">
                                        {ft}
                                      </div>
                                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                                        flow_key: <code className="text-slate-800">{fk}</code>
                                        {isCurrent?(
                                          <span className="ml-2 inline-flex items-center text-[11px] px-2 py-0.5 rounded-full border border-blue-200 bg-white text-blue-700">
                                            Current
                                          </span>
                                        ):null}
                                      </div>
                                    </div>

                                    <div className="shrink-0 flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={()=>openFlow(fk)}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                      >
                                        Open Flow <ArrowRight size={16}/>
                                      </button>
                                    </div>
                                  </div>

                                  <div className="mt-3 space-y-2">
                                    {(f?.steps||[]).map((sk,idx)=>{
                                      const stepKey=safeTrim(sk);
                                      // We only know completion for the *current* flow from server.
                                      const done=isCurrent?doneSet.has(stepKey):false;

                                      return(
                                        <div
                                          key={`${fk}:${stepKey}:${idx}`}
                                          className={cx(
                                            "flex items-center justify-between gap-3 rounded-xl border px-3 py-2",
                                            done?"border-emerald-200 bg-emerald-50":"border-slate-200 bg-white"
                                          )}
                                        >
                                          <div className="min-w-0">
                                            <div className="text-sm font-semibold text-slate-900 truncate">
                                              {idx+1}. {titleize(stepKey)}
                                            </div>
                                            <div className="text-[11px] text-slate-500 truncate">
                                              step_id: <code className="text-slate-700">{stepKey}</code>
                                            </div>
                                          </div>

                                          <div className="shrink-0 flex items-center gap-2">
                                            {done?(
                                              <span className="inline-flex items-center gap-1 text-[12px] px-2 py-1 rounded-full border border-emerald-200 bg-white text-emerald-700">
                                                <CheckCircle2 size={14}/> Unlocked
                                              </span>
                                            ):(
                                              <span className="inline-flex items-center gap-1 text-[12px] px-2 py-1 rounded-full border border-amber-200 bg-amber-50 text-amber-800">
                                                <LockKeyhole size={14}/> Locked
                                              </span>
                                            )}

                                            <button
                                              type="button"
                                              onClick={()=>learnMore(fk,stepKey)}
                                              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                              title="Learn more (details page)"
                                            >
                                              Learn more <ExternalLink size={16}/>
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ):null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-500">
              Tip: Use the Coach Panel to see what to do next and confirm completion step-by-step.
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
          >
            Got it <ArrowRight size={16}/>
          </button>
        </div>
      </div>
    </div>
  );
}