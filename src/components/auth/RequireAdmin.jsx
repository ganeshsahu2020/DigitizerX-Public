// src/components/auth/RequireAdmin.jsx
import React,{useEffect,useState}from"react";
import {Navigate,useLocation}from"react-router-dom";
import {Loader2}from"lucide-react";

import {getIsAdmin}from"../../utils/permissions";

export default function RequireAdmin({children}){
  const [ok,setOk]=useState(null);
  const loc=useLocation();

  useEffect(()=>{
    let mounted=true;
    (async()=>{
      const a=await getIsAdmin();
      if(mounted) setOk(!!a);
    })();
    return()=>{mounted=false;};
  },[]);

  if(ok===null){
    return(
      <div className="min-h-screen h-[100dvh] flex items-center justify-center bg-white">
        <div className="flex items-center gap-2 text-gray-700" role="status" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin"/>
          <span>Checking access...</span>
        </div>
      </div>
    );
  }

  if(!ok){
    return <Navigate to="/dashboard" replace state={{from:loc.pathname}}/>;
  }

  return <>{children}</>;
}