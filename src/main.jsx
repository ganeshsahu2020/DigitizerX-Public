// src/main.jsx
import"@fontsource/inter/400.css";
import"@fontsource/inter/500.css";
import"@fontsource/inter/600.css";
import"@fontsource/inter/700.css";

import React from"react";
import ReactDOM from"react-dom/client";
import{BrowserRouter}from"react-router-dom";

import App from"./App.jsx";
import"./index.css";

import{AuthProvider}from"./contexts/AuthContext.jsx";
import{UOMProvider}from"./contexts/UOMContext.jsx";
import{AlertProvider}from"./contexts/AlertContext.jsx";
import{LocationProvider}from"./contexts/LocationContext.jsx";

/* ---------------------------------------------------------------------------
 * DEV-ONLY FETCH GUARDS
 * ------------------------------------------------------------------------- */
if(import.meta.env.DEV&&typeof window!=="undefined"&&typeof window.fetch==="function"){
  const originalFetch=window.fetch.bind(window);
  window.fetch=(input,init)=>{
    const url=typeof input==="string"?input:input?.url||"";
    try{
      const decoded=decodeURIComponent(url);

      // Block broken JSONB filter (po_bundle_json=cs.)
      if(/po_bundle_json=cs\./i.test(url)||/po_bundle_json=cs\./i.test(decoded)){
        console.error("Blocked po_bundle_json cs.* URL",{url,decoded,init,stack:new Error().stack});
        return Promise.reject(new Error("Blocked broken JSONB cs. filter in URL"));
      }

      // Block Aitopia extension calls in dev
      if(/^https:\/\/extensions\.aitopia\.ai\//i.test(url)){
        console.warn("Dev-guard: blocked Aitopia extension fetch",{url});
        return Promise.reject(new Error("Blocked extension fetch (Aitopia) in dev"));
      }

      // Gentle warning for broad selects on items
      if(url.includes("/rest/v1/items?")&&url.includes("select=*")){
        console.warn("Who called items?select=*",{url,init,stack:new Error().stack});
      }
    }catch{
      // never break fetch because of guard parsing
    }
    return originalFetch(input,init);
  };
}

/* ---------------------------------------------------------------------------
 * DEV-ONLY NAMING GUARDRAIL (Validator auto-run)
 * ------------------------------------------------------------------------- */
if(import.meta.env.MODE==="development"){
  import("./utils/dxNamingValidator.js")
    .then((m)=>m.validateDigitizerX())
    .catch(()=>{});
}

/* ---------------------------------------------------------------------------
 * DEV-ONLY ROUTE DEBUG
 * Helps trace first redirect target after login / guard / academy / profile
 * ------------------------------------------------------------------------- */
if(import.meta.env.DEV&&typeof window!=="undefined"){
  const logRoute=()=>{
    try{
      const path=`${window.location.pathname}${window.location.search||""}${window.location.hash||""}`;
      console.log("[route-debug]",{
        path,
        ts:new Date().toISOString()
      });
    }catch{}
  };

  logRoute();

  window.addEventListener("popstate",logRoute);

  const originalPushState=window.history.pushState.bind(window.history);
  const originalReplaceState=window.history.replaceState.bind(window.history);

  window.history.pushState=(...args)=>{
    const result=originalPushState(...args);
    logRoute();
    return result;
  };

  window.history.replaceState=(...args)=>{
    const result=originalReplaceState(...args);
    logRoute();
    return result;
  };
}

const root=ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <AuthProvider>
      <UOMProvider>
        <AlertProvider>
          <LocationProvider>
            <BrowserRouter basename={import.meta.env.BASE_URL||"/"}>
              <App/>
            </BrowserRouter>
          </LocationProvider>
        </AlertProvider>
      </UOMProvider>
    </AuthProvider>
  </React.StrictMode>
);