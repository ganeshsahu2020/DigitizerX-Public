// src/components/public/PublicHeader.jsx
import React,{useEffect,useMemo,useRef,useState}from"react";
import{Link,useLocation,useNavigate}from"react-router-dom";
import{
  Menu,
  X,
  ExternalLink,
  Mail,
  Home,
  ArrowRight,
  LogOut,
  Calendar,
  Bell,
  Check,
  Loader2,
  UserCircle
}from"lucide-react";

import{useAuth}from"../../contexts/AuthContext";
import{supabase}from"../../utils/supabaseClient";
import{clearRightsCache}from"../../utils/permissions";
import logo from"../../assets/logo-header.webp";

const safeTrim=(v)=>String(v??"").trim();
const cx=(...a)=>a.filter(Boolean).join(" ");

const formatWhen=(iso)=>{
  const t=new Date(iso||"");
  if(Number.isNaN(t.getTime()))return"";
  return t.toLocaleString(undefined,{
    year:"numeric",
    month:"short",
    day:"2-digit",
    hour:"2-digit",
    minute:"2-digit"
  });
};

function useOutsideClose(ref,onClose){
  useEffect(()=>{
    const onDown=(e)=>{
      const el=ref?.current;
      if(!el)return;
      if(el.contains(e.target))return;
      onClose?.();
    };
    document.addEventListener("mousedown",onDown);
    document.addEventListener("touchstart",onDown,{passive:true});
    return()=>{
      document.removeEventListener("mousedown",onDown);
      document.removeEventListener("touchstart",onDown);
    };
  },[ref,onClose]);
}

export default function PublicHeader({badge}){
  const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
  const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

  const nav=useNavigate();
  const loc=useLocation();
  const{ready,user}=useAuth();

  const[open,setOpen]=useState(false);
  const signedIn=Boolean(user?.id);

  const close=()=>setOpen(false);

  const fromPath=useMemo(()=>{
    const p=safeTrim(loc?.pathname);
    return p||"/marketing";
  },[loc]);

  const isActive=(path)=>{
    const p=safeTrim(loc?.pathname);
    return p===path;
  };

  const navLinkCls=(active)=>cx(
    "px-3 py-2 rounded-xl border text-sm transition inline-flex items-center gap-2",
    "whitespace-nowrap",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2",
    active
      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
      : "bg-white/70 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800"
  );

  const softBtnCls=cx(
    "px-3 py-2 rounded-xl border border-slate-200 bg-white/70 text-sm",
    "text-slate-700 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800",
    "transition inline-flex items-center gap-2 whitespace-nowrap",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
  );

  const primaryBtnCls=cx(
    "px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm",
    "hover:from-blue-700 hover:to-indigo-700",
    "inline-flex items-center gap-2 shadow-sm transition whitespace-nowrap",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
  );

  const contactSupport=()=>{
    const subject=encodeURIComponent("DigitizerX Support");
    const body=encodeURIComponent(
      `Hello DigitizerX Support,\n\nI need help with onboarding / subscription.\n\nUser email: ${user?.email||"(not signed in)"}\nPage: ${fromPath}\n\nThanks`
    );
    window.location.href=`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
    close();
  };

  const goLogin=()=>{
    close();
    nav("/login",{
      replace:signedIn,
      state:{from:fromPath}
    });
  };

  const goApp=()=>{
    close();
    nav("/dashboard",{replace:false});
  };

  const goMarketing=()=>{
    close();
    nav("/marketing",{replace:false});
  };

  const goProfile=()=>{
    close();
    nav("/profile",{replace:false});
  };

  const switchAccount=async()=>{
    close();

    const from=safeTrim(`${loc?.pathname||""}${loc?.search||""}${loc?.hash||""}`)||"/marketing";

    try{
      await supabase.auth.signOut({scope:"local"});
    }catch{}

    try{clearRightsCache();}catch{}

    try{
      sessionStorage.removeItem("dx.routeMap");
    }catch{}

    try{
      localStorage.removeItem("dx.hud.visible");
    }catch{}

    nav("/login",{
      replace:true,
      state:{
        from:"/marketing",
        fromLogout:true,
        switchAccount:true,
        fromPath:from
      }
    });

    setTimeout(()=>{
      if(window.location.pathname!=="/login"){
        window.location.assign("/login");
      }
    },150);
  };

  const[bellOpen,setBellOpen]=useState(false);
  const bellRef=useRef(null);

  const[nItems,setNItems]=useState([]);
  const[nLoading,setNLoading]=useState(false);
  const[nErr,setNErr]=useState("");

  useOutsideClose(bellRef,()=>setBellOpen(false));

  const unreadCount=useMemo(()=>{
    return (nItems||[]).filter((x)=>!x?.read_at).length;
  },[nItems]);

  const loadNotifications=async()=>{
    if(!signedIn)return;
    setNLoading(true);
    setNErr("");
    try{
      const {data,error}=await supabase
        .from("notifications")
        .select("id,created_at,type,title,message,cta_url,read_at")
        .order("created_at",{ascending:false})
        .limit(10);

      if(error)throw error;
      setNItems(Array.isArray(data)?data:[]);
    }catch(e){
      setNErr(e?.message||"Could not load notifications");
    }finally{
      setNLoading(false);
    }
  };

  const markOneRead=async(id)=>{
    try{
      const now=new Date().toISOString();
      const {error}=await supabase
        .from("notifications")
        .update({read_at:now})
        .eq("id",id)
        .is("read_at",null);

      if(error)throw error;

      setNItems((prev)=>(prev||[]).map((x)=>x?.id===id?{...x,read_at:now}:x));
    }catch{}
  };

  const markAllRead=async()=>{
    try{
      const now=new Date().toISOString();
      const ids=(nItems||[]).filter((x)=>!x?.read_at).map((x)=>x.id);
      if(!ids.length)return;

      const {error}=await supabase
        .from("notifications")
        .update({read_at:now})
        .in("id",ids)
        .is("read_at",null);

      if(error)throw error;

      setNItems((prev)=>(prev||[]).map((x)=>x?.read_at?x:{...x,read_at:now}));
    }catch{}
  };

  useEffect(()=>{
    if(!signedIn){
      setBellOpen(false);
      setNItems([]);
      setNErr("");
      setNLoading(false);
      return;
    }

    loadNotifications();

    const t=setInterval(()=>{loadNotifications();},30_000);
    return()=>clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[signedIn,user?.id]);

  useEffect(()=>{
    if(!signedIn)return;
    if(!bellOpen)return;
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[bellOpen]);

  const openCta=(href)=>{
    const url=safeTrim(href);
    if(!url)return;
    if(url.startsWith("/")){
      nav(url,{replace:false});
      return;
    }
    window.open(url,"_blank","noreferrer");
  };

  const badgePill=(t)=>{
    const s=safeTrim(t).toLowerCase();
    if(s==="billing")return"bg-emerald-50 text-emerald-800 border-emerald-200";
    if(s==="auth")return"bg-blue-50 text-blue-800 border-blue-200";
    return"bg-slate-50 text-slate-700 border-slate-200";
  };

  const BellButton=()=>{
    if(!signedIn)return null;

    return(
      <div className="relative" ref={bellRef}>
        <button
          type="button"
          onClick={()=>setBellOpen((v)=>!v)}
          className={cx(
            "relative inline-flex items-center justify-center h-10 w-10 rounded-xl",
            "border border-slate-200 bg-white/70 hover:bg-blue-50 hover:border-blue-200 transition",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          )}
          aria-label="Notifications"
          aria-expanded={bellOpen?"true":"false"}
        >
          <Bell className="h-5 w-5 text-slate-700"/>
          {unreadCount>0?(
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[11px] leading-[18px] text-center">
              {unreadCount>9?"9+":unreadCount}
            </span>
          ):null}
        </button>

        {bellOpen?(
          <div
            className={cx(
              "absolute right-0 mt-2 w-[340px] sm:w-[380px]",
              "rounded-2xl border border-slate-200 bg-white shadow-xl",
              "overflow-hidden"
            )}
            role="dialog"
            aria-label="Notifications panel"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
              <div className="font-semibold text-slate-900 text-sm">Notifications</div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className={cx(
                    "text-xs px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50",
                    "inline-flex items-center gap-1",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  )}
                  disabled={unreadCount===0}
                  title="Mark all as read"
                >
                  <Check className="h-3.5 w-3.5"/>
                  Read all
                </button>
                <button
                  type="button"
                  onClick={()=>setBellOpen(false)}
                  className={cx(
                    "h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50",
                    "inline-flex items-center justify-center",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  )}
                  aria-label="Close notifications"
                >
                  <X className="h-4 w-4"/>
                </button>
              </div>
            </div>

            <div className="max-h-[420px] overflow-auto">
              {nLoading?(
                <div className="px-4 py-6 flex items-center justify-center gap-2 text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin"/>
                  <span className="text-sm">Loading…</span>
                </div>
              ):null}

              {!nLoading&&nErr?(
                <div className="px-4 py-4 text-sm text-rose-700">
                  {nErr}
                </div>
              ):null}

              {!nLoading&&!nErr&&(nItems||[]).length===0?(
                <div className="px-4 py-6 text-sm text-slate-600">
                  No notifications yet.
                </div>
              ):null}

              {!nLoading&&!nErr?(nItems||[]).map((it)=>{
                const unread=!it?.read_at;
                return(
                  <div
                    key={it.id}
                    className={cx(
                      "px-4 py-3 border-b border-slate-100",
                      unread?"bg-blue-50/40":"bg-white",
                      "hover:bg-slate-50 transition"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <span className={cx("mt-0.5 inline-flex text-[11px] px-2 py-0.5 rounded-full border",badgePill(it.type))}>
                        {safeTrim(it.type||"system")}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {it.title}
                        </div>
                        <div className="text-[12px] text-slate-600 mt-0.5 leading-5">
                          {it.message}
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <div className="text-[11px] text-slate-500">
                            {formatWhen(it.created_at)}
                          </div>

                          <div className="ml-auto flex items-center gap-2">
                            {it.cta_url?(
                              <button
                                type="button"
                                onClick={()=>{
                                  markOneRead(it.id);
                                  openCta(it.cta_url);
                                  setBellOpen(false);
                                }}
                                className={cx(
                                  "text-[12px] px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                                )}
                              >
                                Open
                              </button>
                            ):null}

                            {unread?(
                              <button
                                type="button"
                                onClick={()=>markOneRead(it.id)}
                                className={cx(
                                  "text-[12px] px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                                )}
                              >
                                Mark read
                              </button>
                            ):null}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }):null}
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200">
              <div className="text-[11px] text-slate-600">
                These are personal notifications linked to your account.
              </div>
            </div>
          </div>
        ):null}
      </div>
    );
  };

  const DesktopPrimary=()=>{
    if(!ready){
      return(
        <button
          type="button"
          disabled
          className="px-3 py-2 rounded-xl bg-slate-200 text-slate-500 text-sm inline-flex items-center gap-2 cursor-not-allowed whitespace-nowrap"
          aria-disabled="true"
        >
          Loading <ArrowRight className="h-4 w-4"/>
        </button>
      );
    }

    if(signedIn){
      return(
        <>
          <button type="button" onClick={goProfile} className={softBtnCls} title="Manage your profile & billing">
            <UserCircle className="h-4 w-4"/>
            Profile
          </button>

          <button type="button" onClick={goApp} className={primaryBtnCls}>
            Go to app <ArrowRight className="h-4 w-4"/>
          </button>

          <button
            type="button"
            onClick={switchAccount}
            className={softBtnCls}
            title="Sign out and continue to login with a different account"
          >
            Switch account <LogOut className="h-4 w-4"/>
          </button>
        </>
      );
    }

    return(
      <button type="button" onClick={goLogin} className={primaryBtnCls}>
        Login <ArrowRight className="h-4 w-4"/>
      </button>
    );
  };

  const MobilePrimary=()=>{
    if(!ready){
      return(
        <button
          type="button"
          disabled
          className="px-3 py-2 rounded-xl bg-slate-200 text-slate-500 text-sm inline-flex items-center gap-2 justify-center cursor-not-allowed"
          aria-disabled="true"
        >
          Loading <ArrowRight className="h-4 w-4"/>
        </button>
      );
    }

    if(signedIn){
      return(
        <>
          <button type="button" onClick={goProfile} className={cx(softBtnCls,"justify-center")} title="Manage your profile & billing">
            <UserCircle className="h-4 w-4"/>
            Profile
          </button>

          <button type="button" onClick={goApp} className={cx(primaryBtnCls,"justify-center")}>
            Go to app <ArrowRight className="h-4 w-4"/>
          </button>

          <button
            type="button"
            onClick={switchAccount}
            className={cx(softBtnCls,"justify-center")}
            title="Sign out and continue to login with a different account"
          >
            Switch account <LogOut className="h-4 w-4"/>
          </button>
        </>
      );
    }

    return(
      <button type="button" onClick={goLogin} className={cx(primaryBtnCls,"justify-center")}>
        Login <ArrowRight className="h-4 w-4"/>
      </button>
    );
  };

  return(
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="w-full px-4 sm:px-6 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <Link
              to="/marketing"
              onClick={close}
              className="inline-flex items-center gap-2 min-w-0"
              aria-label="Go to Overview"
            >
              <img
                src={logo}
                alt="DigitizerX logo"
                loading="eager"
                decoding="async"
                className="h-9 w-auto shrink-0"
              />

              <div className="min-w-0">
                <div className="text-[15px] sm:text-[16px] font-extrabold tracking-tight leading-5 truncate">
                  <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                    DigitizerX
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 leading-4 truncate">
                  GMP-ready digital workflows
                </div>
              </div>
            </Link>

            {badge?(
              <span className="hidden sm:inline-flex text-xs text-blue-800 border border-blue-200 rounded-full px-2 py-1 bg-blue-50 whitespace-nowrap">
                {badge}
              </span>
            ):null}

            {signedIn?(
              <span className="hidden lg:inline-flex text-[11px] text-slate-600 border border-slate-200 rounded-full px-2 py-1 bg-white/70 whitespace-nowrap">
                {user?.email||"Signed in"}
              </span>
            ):null}
          </div>

          <nav className="hidden md:flex flex-1 min-w-0 justify-center">
            <div
              className={cx(
                "flex items-center gap-2",
                "px-1",
                "min-w-0 overflow-x-auto",
                "whitespace-nowrap"
              )}
              style={{scrollbarWidth:"none"}}
            >
              <button
                type="button"
                onClick={goMarketing}
                className={navLinkCls(isActive("/marketing"))}
                aria-current={isActive("/marketing")?"page":undefined}
              >
                <Home className="h-4 w-4"/>
                Overview
              </button>

              <Link className={navLinkCls(isActive("/welcome"))} to="/welcome" onClick={close}>
                Welcome
              </Link>
              <Link className={navLinkCls(isActive("/pricing"))} to="/pricing" onClick={close}>
                Pricing
              </Link>
              <Link className={navLinkCls(isActive("/schedule"))} to="/schedule" onClick={close}>
                <Calendar className="h-4 w-4"/>
                Schedule
              </Link>
              <Link className={navLinkCls(isActive("/contact"))} to="/contact" onClick={close}>
                Contact
              </Link>

              {signedIn?(
                <button type="button" onClick={goProfile} className={navLinkCls(isActive("/profile"))}>
                  <UserCircle className="h-4 w-4"/>
                  Profile
                </button>
              ):null}

              <button type="button" onClick={contactSupport} className={softBtnCls}>
                <Mail className="h-4 w-4"/>
                Support
              </button>

              <a className={softBtnCls} href={WEBSITE_URL} target="_blank" rel="noreferrer">
                Website <ExternalLink className="h-4 w-4"/>
              </a>
            </div>
          </nav>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            <BellButton/>
            <DesktopPrimary/>
          </div>

          <button
            type="button"
            onClick={()=>setOpen((v)=>!v)}
            className="md:hidden ml-auto inline-flex items-center justify-center h-10 w-10 rounded-xl border border-slate-200 bg-white/70 hover:bg-blue-50 hover:border-blue-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            aria-label={open?"Close menu":"Open menu"}
          >
            {open?<X className="h-5 w-5"/>:<Menu className="h-5 w-5"/>}
          </button>
        </div>

        {open?(
          <div className="md:hidden mt-3 pb-2">
            {badge?(
              <div className="mb-2">
                <span className="inline-flex text-xs text-blue-800 border border-blue-200 rounded-full px-2 py-1 bg-blue-50">
                  {badge}
                </span>
              </div>
            ):null}

            <div className="grid grid-cols-1 gap-2">
              {signedIn?(
                <div className="flex items-center justify-center">
                  <div className="w-full flex justify-center">
                    <div className="inline-flex">
                      <BellButton/>
                    </div>
                  </div>
                </div>
              ):null}

              <button type="button" onClick={goMarketing} className={cx(navLinkCls(isActive("/marketing")),"justify-center")}>
                <Home className="h-4 w-4"/>
                Overview
              </button>

              <Link onClick={close} className={cx(navLinkCls(isActive("/welcome")),"justify-center")} to="/welcome">
                Welcome
              </Link>
              <Link onClick={close} className={cx(navLinkCls(isActive("/pricing")),"justify-center")} to="/pricing">
                Pricing
              </Link>
              <Link onClick={close} className={cx(navLinkCls(isActive("/schedule")),"justify-center")} to="/schedule">
                <Calendar className="h-4 w-4"/>
                Schedule
              </Link>
              <Link onClick={close} className={cx(navLinkCls(isActive("/contact")),"justify-center")} to="/contact">
                Contact
              </Link>

              {signedIn?(
                <button type="button" onClick={goProfile} className={cx(navLinkCls(isActive("/profile")),"justify-center")}>
                  <UserCircle className="h-4 w-4"/>
                  Profile
                </button>
              ):null}

              <button type="button" onClick={contactSupport} className={cx(softBtnCls,"justify-center")}>
                <Mail className="h-4 w-4"/>
                Support
              </button>

              <a
                className={cx(softBtnCls,"justify-center")}
                href={WEBSITE_URL}
                target="_blank"
                rel="noreferrer"
                onClick={close}
              >
                Website <ExternalLink className="h-4 w-4"/>
              </a>

              <MobilePrimary/>
            </div>
          </div>
        ):null}
      </div>
    </header>
  );
}