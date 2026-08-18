// src/components/common/RequireRight.jsx
import React from "react";
import {Navigate,useLocation}from"react-router-dom";

import {useAuth}from"../../contexts/AuthContext";
import {fetchMyRights}from"../../utils/permissions";

export default function RequireRight({submoduleId,children}){
  const {session}=useAuth();
  const loc=useLocation();
  const [ok,setOk]=React.useState(null);

  React.useEffect(()=>{
    let mounted=true;
    (async()=>{
      const acl=await fetchMyRights(true);
      const allowed=acl?.rightsSet instanceof Set && acl.rightsSet.has(submoduleId);
      if(mounted) setOk(Boolean(allowed));
    })();
    return()=>{mounted=false;};
  },[submoduleId]);

  if(!session) return <Navigate to="/login" replace state={{from:loc.pathname}}/>;
  if(ok===null) return null;
  if(!ok) return <Navigate to="/dashboard" replace state={{noAccess:true}}/>;
  return children;
}