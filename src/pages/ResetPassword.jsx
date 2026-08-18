// src/pages/ResetPassword.jsx
import React,{useEffect}from"react";
import {useNavigate}from"react-router-dom";

export default function ResetPassword(){
  const navigate=useNavigate();

  useEffect(()=>{
    const qs=window.location.search||"";
    const hash=window.location.hash||"";
    navigate(`/update-password${qs}${hash}`,{replace:true});
  },[navigate]);

  return(
    <div className="min-h-screen grid place-items-center p-6 text-sm text-slate-600">
      Redirecting you to secure password reset...
    </div>
  );
}