import React from"react";
import toast from"react-hot-toast";

import supabase from"../utils/supabaseClient";
import {fetchMyRights,clearRightsCache}from"../utils/permissions";

const AuthContext=React.createContext(null);
export const useAuth=()=>React.useContext(AuthContext);

async function fetchMyProfileFromBusinessModel({uid,email}){
  try{
    if(!uid&&!email) return{profile:null,error:null};

    const byAuthUid=async()=>{
      if(!uid) return null;
      try{
        const {data,error}=await supabase
          .from("user_management")
          .select("auth_uid,email,employee_id,role,status,first_name,last_name,department_uid,plant_uid,subplant_uid,created_at,password_updated_at,role_array,roles")
          .eq("auth_uid",uid)
          .maybeSingle();

        if(error) return null;
        return data||null;
      }catch{
        return null;
      }
    };

    const byEmail=async()=>{
      if(!email) return null;
      try{
        const {data,error}=await supabase
          .from("user_management")
          .select("auth_uid,email,employee_id,role,status,first_name,last_name,department_uid,plant_uid,subplant_uid,created_at,password_updated_at,role_array,roles")
          .ilike("email",email)
          .maybeSingle();

        if(error) return null;
        return data||null;
      }catch{
        return null;
      }
    };

    const row=(await byAuthUid())||(await byEmail());
    if(!row) return{profile:null,error:new Error("Profile not found")};

    const role_array=Array.isArray(row.roles)
      ? row.roles
      : Array.isArray(row.role_array)
        ? row.role_array
        : row.role
          ? String(row.role).split(",").map((x)=>String(x||"").trim()).filter(Boolean)
          : [];

    return{profile:{...row,role_array},error:null};
  }catch(e){
    console.warn("[auth] profile fetch failed:",e?.message||e);
    return{profile:null,error:e};
  }
}

const stableJson=(v)=>{
  try{
    if(v===null||typeof v!=="object") return JSON.stringify(v);
    if(Array.isArray(v)) return`[${v.map(stableJson).join(",")}]`;
    const keys=Object.keys(v).sort();
    return`{${keys.map((k)=>JSON.stringify(k)+":"+stableJson(v[k])).join(",")}}`;
  }catch{
    return"";
  }
};

const entSetToArr=(setLike)=>{
  try{
    if(!setLike||typeof setLike.has!=="function") return[];
    if(Array.isArray(setLike)) return setLike.slice().sort();
    if(typeof setLike.forEach==="function"){
      const a=[];
      setLike.forEach((x)=>a.push(String(x||"").toLowerCase()));
      a.sort();
      return a;
    }
    return[];
  }catch{
    return[];
  }
};

const buildAclSig=(acl)=>{
  if(!acl) return"";
  const internal=!!acl.internal;
  const plan=String(acl.plan||"starter").toLowerCase();
  const subActive=!!acl.subActive;
  const trainingRequired=!!acl.trainingRequired;
  const trainingComplete=acl.trainingComplete!==false;

  const rightsSig=stableJson(acl.rights||{});
  const ents=entSetToArr(acl.entitlementsSet);
  const entSig=stableJson(ents);

  return`${internal?"1":"0"}|${plan}|${subActive?"1":"0"}|${trainingRequired?"1":"0"}|${trainingComplete?"1":"0"}|${rightsSig}|${entSig}`;
};

const isFetchLikeError=(err)=>{
  const msg=String(err?.message||err||"").toLowerCase();
  return(
    msg.includes("failed to fetch")||
    msg.includes("fetch")||
    msg.includes("network")||
    msg.includes("load failed")||
    msg.includes("network request failed")
  );
};

const isTransientAuthError=(err)=>{
  const msg=String(err?.message||err||"").toLowerCase();
  return(
    isFetchLikeError(err)||
    msg.includes("auth session missing")||
    msg.includes("session missing")||
    msg.includes("refresh_token_not_found")||
    msg.includes("invalid refresh token")
  );
};

const wait=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));

export function AuthProvider({children}){
  const[ready,setReady]=React.useState(false);

  const[session,setSession]=React.useState(null);
  const[user,setUser]=React.useState(null);

  const[role,setRole]=React.useState(null);
  const[passwordWarning,setPasswordWarning]=React.useState(null);

  const[acl,setAcl]=React.useState(null);
  const[subscription,setSubscription]=React.useState(null);

  const userIdRef=React.useRef("");
  const emailRef=React.useRef("");
  const lastAclSigRef=React.useRef("");
  const aclReqRef=React.useRef(null);
  const hydrationRunRef=React.useRef(0);

  const clearAll=React.useCallback(()=>{
    console.warn("[auth] clearAll called",{
      ts:Date.now(),
      path:typeof window!=="undefined"?window.location.pathname:"",
      userId:userIdRef.current,
      email:emailRef.current
    });

    setSession(null);
    setUser(null);
    setRole(null);
    setPasswordWarning(null);
    setAcl(null);
    setSubscription(null);

    userIdRef.current="";
    emailRef.current="";
    lastAclSigRef.current="";
    aclReqRef.current=null;
    hydrationRunRef.current+=1;

    try{clearRightsCache?.();}catch{}
  },[]);

  const hydrateExtras=React.useCallback(async(nextSession)=>{
    const uid=nextSession?.user?.id||null;
    const email=nextSession?.user?.email||null;

    if(!uid&&!email) return;

    if(uid) userIdRef.current=uid;
    if(email) emailRef.current=email;

    const {profile}=await fetchMyProfileFromBusinessModel({uid,email});

    const displayRole=
      (profile?.role_array&&profile.role_array.length&&profile.role_array.join(", "))||
      (profile?.role||null);

    setRole(displayRole||"User");

    const updatedAt=profile?.password_updated_at?new Date(profile.password_updated_at):null;

    if(updatedAt&&Number.isFinite(updatedAt.getTime())){
      const now=new Date();
      const ageDays=(now.getTime()-updatedAt.getTime())/86400000;

      if(ageDays>=90) setPasswordWarning("Your password is due for an update. Please change it to continue.");
      else if(ageDays>=83) setPasswordWarning("Reminder: your password update is due soon. Please change it.");
      else setPasswordWarning(null);
    }else{
      setPasswordWarning(null);
    }
  },[]);

  const refreshEntitlements=React.useCallback(async({force=false,poll=false,silent=true}={})=>{
    const uid=userIdRef.current||user?.id||"";
    if(!uid){
      setAcl(null);
      setSubscription(null);
      lastAclSigRef.current="";
      return null;
    }

    if(!force&&aclReqRef.current) return aclReqRef.current;

    const p=(async()=>{
      try{
        const rights=await fetchMyRights({force:!!force,silent:!!silent,poll:!!poll});

        const sig=buildAclSig(rights||null);
        if(sig&&sig===lastAclSigRef.current){
          return rights||null;
        }

        lastAclSigRef.current=sig||"";
        setAcl(rights||null);

        const sub={
          status:rights?.subActive?"active":"inactive",
          plan:rights?.plan||"starter"
        };
        setSubscription(sub);

        return rights||null;
      }catch(e){
        if(!silent) console.warn("[auth] refreshEntitlements failed:",e?.message||e);
        return null;
      }finally{
        aclReqRef.current=null;
      }
    })();

    aclReqRef.current=p;
    return p;
  },[user?.id]);

  const runHydrationTasks=React.useCallback((nextSession,{forceEntitlements=false}={})=>{
    const nextUser=nextSession?.user??null;
    if(!nextUser) return;

    const runId=++hydrationRunRef.current;
    const nextUid=nextUser.id||"";
    const nextEmail=nextUser.email||"";

    Promise.resolve()
      .then(async()=>{
        await hydrateExtras(nextSession);
        if(runId!==hydrationRunRef.current) return null;
        if(userIdRef.current!==nextUid&&emailRef.current!==nextEmail) return null;
        return refreshEntitlements({force:!!forceEntitlements,silent:true});
      })
      .catch((err)=>{
        console.warn("[auth] hydration tasks failed:",err?.message||err);
      });
  },[hydrateExtras,refreshEntitlements]);

  const applySession=React.useCallback(async(nextSession,{forceEntitlements=false}={})=>{
    const nextUser=nextSession?.user??null;

    if(!nextUser){
      clearAll();
      return;
    }

    setSession(nextSession||null);
    setUser(nextUser);

    userIdRef.current=nextUser.id||"";
    emailRef.current=nextUser.email||"";

    runHydrationTasks(nextSession,{forceEntitlements});
  },[clearAll,runHydrationTasks]);

  React.useEffect(()=>{
    let mounted=true;

    const boot=async()=>{
      try{
        let first=await supabase.auth.getSession();
        if(!mounted) return;

        let data=first?.data;
        let error=first?.error;

        console.warn("[auth] boot getSession",{
          hasSession:!!data?.session,
          error:error?.message||null,
          path:typeof window!=="undefined"?window.location.pathname:""
        });

        if(!data?.session&&!error){
          await wait(400);

          const retry=await supabase.auth.getSession();
          if(!mounted) return;

          data=retry?.data;
          error=retry?.error;

          console.warn("[auth] boot getSession retry",{
            hasSession:!!data?.session,
            error:error?.message||null,
            path:typeof window!=="undefined"?window.location.pathname:""
          });
        }

        if(error){
          console.warn("[auth] getSession error:",error.message||error);

          if(isTransientAuthError(error)){
            console.warn("[auth] transient getSession error during boot; not clearing auth yet");
            return;
          }

          clearAll();
          return;
        }

        const s=data?.session||null;

        if(!s){
          console.warn("[auth] no session after retry during boot");

          const hasExistingUser=!!userIdRef.current||!!emailRef.current;

          if(hasExistingUser){
            console.warn("[auth] preserving existing auth state because boot session is temporarily unavailable");
            return;
          }

          console.warn("[auth] no existing auth state to preserve; clearing auth state");
          clearAll();
          return;
        }

        try{
          const {data:userData,error:userErr}=await supabase.auth.getUser();
          if(!mounted) return;

          console.warn("[auth] boot getUser",{
            hasUser:!!userData?.user,
            error:userErr?.message||null,
            path:typeof window!=="undefined"?window.location.pathname:""
          });

          if(userErr||!userData?.user){
            if(isTransientAuthError(userErr)){
              console.warn("[auth] getUser transient issue during boot, keeping existing session:",userErr?.message||userErr);
              await applySession(s,{forceEntitlements:false});
              return;
            }

            console.warn("[auth] getUser boot failed, clearing stale session:",userErr?.message||userErr);
            try{
              await supabase.auth.signOut({scope:"local"});
            }catch{}
            clearAll();
            return;
          }

          await applySession({...s,user:userData.user},{forceEntitlements:false});
        }catch(e){
          if(!mounted) return;

          console.warn("[auth] boot getUser threw",{
            error:e?.message||String(e),
            isFetchLikeError:isFetchLikeError(e),
            path:typeof window!=="undefined"?window.location.pathname:""
          });

          if(isTransientAuthError(e)){
            console.warn("[auth] getUser threw transient issue during boot, keeping existing session:",e?.message||e);
            await applySession(s,{forceEntitlements:false});
            return;
          }

          console.warn("[auth] getUser threw hard failure, clearing session:",e?.message||e);
          try{
            await supabase.auth.signOut({scope:"local"});
          }catch{}
          clearAll();
        }
      }finally{
        if(mounted){
          setReady(true);
        }
      }
    };

    boot();

    const {data:sub}=supabase.auth.onAuthStateChange((evt,s)=>{
      if(!mounted) return;

      console.warn("[auth] onAuthStateChange",{
        evt,
        hasSession:!!s,
        hasUser:!!s?.user,
        path:typeof window!=="undefined"?window.location.pathname:""
      });

      const e=String(evt||"").toUpperCase();

      if(e==="SIGNED_OUT"){
        Promise.resolve().then(async()=>{
          try{
            await wait(300);
            if(!mounted) return;

            const {data,error}=await supabase.auth.getSession();
            if(!mounted) return;

            console.warn("[auth] SIGNED_OUT recheck",{
              hasSession:!!data?.session,
              error:error?.message||null,
              path:typeof window!=="undefined"?window.location.pathname:""
            });

            if(data?.session){
              console.warn("[auth] ignoring transient SIGNED_OUT because session recovered");
              await applySession(data.session,{forceEntitlements:false});
              return;
            }

            const hasExistingUser=!!userIdRef.current||!!emailRef.current;
            if(hasExistingUser){
              console.warn("[auth] preserving auth state after SIGNED_OUT because existing user context still exists");
              return;
            }

            clearAll();
          }catch(err){
            console.warn("[auth] SIGNED_OUT recheck failed:",err?.message||err);
            if(!mounted) return;
            clearAll();
          }
        });
        return;
      }

      if(!s?.user){
        console.warn("[auth] ignoring transient auth event without user",{
          evt:e,
          hasSession:!!s,
          hasUser:!!s?.user,
          path:typeof window!=="undefined"?window.location.pathname:""
        });
        return;
      }

      setSession(s);
      setUser(s.user);
      userIdRef.current=s.user.id||"";
      emailRef.current=s.user.email||"";

      runHydrationTasks(s,{
        forceEntitlements:e==="SIGNED_IN"||e==="TOKEN_REFRESHED"||e==="USER_UPDATED"
      });
    });

    return()=>{
      mounted=false;
      sub?.subscription?.unsubscribe?.();
    };
  },[applySession,clearAll,runHydrationTasks]);

  const login=React.useCallback(async({email,password})=>{
    try{
      const {data,error}=await supabase.auth.signInWithPassword({email,password});
      if(error) throw error;

      if(data?.session){
        await applySession(data.session,{forceEntitlements:true});
      }

      toast.success("✅ Login successful");
      return true;
    }catch(err){
      const msg=
        err?.code==="invalid_credentials"
          ? "Invalid email or password"
          : err?.message||String(err);
      toast.error(`❌ ${msg}`);
      return false;
    }
  },[applySession]);

  const logout=React.useCallback(async()=>{
    try{
      await supabase.auth.signOut({scope:"local"});
      try{sessionStorage.removeItem("dx.routeMap");}catch{}
      toast.success("🚪 Logged out");
    }catch(err){
      toast.error(`❌ Failed to log out: ${err?.message||err}`);
    }
  },[]);

  const signup=React.useCallback(async({email,password})=>{
    try{
      const {error}=await supabase.auth.signUp({email,password});
      if(error) throw error;
      toast.success("✅ Signup successful — check your inbox");
      return true;
    }catch(err){
      toast.error(`❌ ${err?.message||err}`);
      return false;
    }
  },[]);

  const value=React.useMemo(()=>( {
    ready,
    session,
    user,
    role,
    passwordWarning,
    acl,
    subscription,
    refreshEntitlements,
    login,
    logout,
    signup
  } ),[
    ready,
    session,
    user,
    role,
    passwordWarning,
    acl,
    subscription,
    refreshEntitlements,
    login,
    logout,
    signup
  ]);

  return<AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;