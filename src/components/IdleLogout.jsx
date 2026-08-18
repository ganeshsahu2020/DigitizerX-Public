import React from"react";
import {useNavigate}from"react-router-dom";

import {useAuth}from"../contexts/AuthContext";

export default function IdleLogout({
  enabled=true,
  timeoutMs=15*60*1000,
  warnMs=60*1000,
  redirectTo="/login",
  onBeforeLogout
}){
  const {logout,session}=useAuth();
  const navigate=useNavigate();

  const lastActiveRef=React.useRef(Date.now());
  const tickRef=React.useRef(0);
  const firedRef=React.useRef(false);
  const [remaining,setRemaining]=React.useState(timeoutMs);

  const reset=React.useCallback(()=>{
    lastActiveRef.current=Date.now();
    setRemaining(timeoutMs);
  },[timeoutMs]);

  React.useEffect(()=>{
    if(!enabled||!session){return;}

    firedRef.current=false;
    reset();

    const events=["mousemove","mousedown","keydown","wheel","touchstart","scroll"];
    const onActivity=()=> reset();

    events.forEach((e)=> window.addEventListener(e,onActivity,{passive:true}));

    const tick=()=>{
      const elapsed=Date.now()-lastActiveRef.current;
      const left=Math.max(0,timeoutMs-elapsed);
      setRemaining(left);

      if(left<=0&&!firedRef.current){
        firedRef.current=true;

        try{
          if(typeof onBeforeLogout==="function"){onBeforeLogout();}
        }catch{/* no-op */}

        Promise.resolve(logout?.())
          .catch(()=>{})
          .finally(()=>{
            navigate(redirectTo,{
              replace:true,
              state:{fromLogout:true,reason:"idle"}
            });
            setTimeout(()=>{
              if(window.location.pathname!==redirectTo){
                window.location.assign(redirectTo);
              }
            },200);
          });
        return;
      }

      tickRef.current=window.setTimeout(tick,1000);
    };

    tickRef.current=window.setTimeout(tick,1000);

    return()=>{
      events.forEach((e)=>window.removeEventListener(e,onActivity));
      if(tickRef.current){clearTimeout(tickRef.current);}
    };
  },[enabled,session,timeoutMs,redirectTo,reset,logout,navigate,onBeforeLogout]);

  const showWarn=!!warnMs&&remaining>0&&remaining<=Math.min(warnMs,timeoutMs-1000);

  return showWarn?(
    <div
      role="dialog"
      aria-live="assertive"
      className="fixed inset-x-0 bottom-4 z-[1000] mx-auto w-[92%] max-w-lg rounded-xl border border-amber-300 bg-amber-50/95 p-3 shadow-xl backdrop-blur"
    >
      <div className="text-sm text-amber-800">
        You’ve been idle. You’ll be logged out in{" "}
        <b>{Math.ceil(remaining/1000)}s</b>. Move your mouse or press a key to stay signed in.
      </div>
    </div>
  ):null;
}