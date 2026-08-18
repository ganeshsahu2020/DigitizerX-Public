// src/components/AuthGuard.jsx
import React from"react";
import {Navigate,useLocation}from"react-router-dom";
import {Loader2}from"lucide-react";

import {useAuth}from"../contexts/AuthContext";

const AuthGuard=({children})=>{
  const {user,ready,session,role,subscription,acl}=useAuth();
  const loc=useLocation();

  if(!ready){
    return(
      <div className="min-h-screen h-[100dvh] flex items-center justify-center bg-white">
        <div className="flex items-center gap-2 text-gray-700" role="status" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin"/>
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  // Important: if a session exists, do not redirect yet.
  // Let AuthProvider finish hydrating user state.
  if(session&&!user){
    return(
      <div className="min-h-screen h-[100dvh] flex items-center justify-center bg-white">
        <div className="flex items-center gap-2 text-gray-700" role="status" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin"/>
          <span>Restoring session...</span>
        </div>
      </div>
    );
  }

  if(!user){
    const from=`${loc.pathname}${loc.search||""}${loc.hash||""}`;

    try{
      const raw=localStorage.getItem("digitizerx.auth");
      console.warn("[AuthGuard] redirecting to /login",{
        from,
        ready,
        hasUser:!!user,
        hasSession:!!session,
        role,
        subscription,
        acl,
        authStoragePresent:!!raw,
        authStoragePreview:raw?raw.slice(0,120):null
      });
    }catch{
      console.warn("[AuthGuard] redirecting to /login",{
        from,
        ready,
        hasUser:!!user,
        hasSession:!!session,
        role,
        subscription,
        acl,
        authStoragePresent:false
      });
    }

    return<Navigate to="/login" replace state={{from}}/>;
  }

  return<>{children}</>;
};

export default AuthGuard;