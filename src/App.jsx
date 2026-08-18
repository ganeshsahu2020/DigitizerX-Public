// src/App.jsx
import React,{useEffect,useState,Suspense,lazy}from"react";
import {Routes,Route,Navigate}from"react-router-dom";
import {Toaster}from"react-hot-toast";

/* Auth & guards (keep STATIC) */
import AuthGuard from"./components/AuthGuard";
import SubscriptionGuard from"./components/SubscriptionGuard";
import EntitlementRoute from"./components/EntitlementRoute";
import RequireAdmin from"./components/auth/RequireAdmin.jsx";

/* ✅ Pro strict flow guard (URL jump control) */
import ProFlowGuard from"./components/guards/ProFlowGuard.jsx";

/* Dev helper (safe in dev only) */
import DebugOverlayTamer from"./components/common/DebugOverlayTamer.jsx";

/* Idle logout wrapper */
import IdleLogout from"./components/IdleLogout";

/* Supabase connection test */
import {testConnection} from"./utils/supabaseClient";

/* ✅ STATIC permissions import */
import {clearRightsCache} from"./utils/permissions";

const isSmokeRun=()=>{
  try{
    if(globalThis.__DX_SMOKE__) return true;
    const v=String(import.meta?.env?.VITE_SMOKE||"").trim().toLowerCase();
    return v==="1"||v==="true";
  }catch{
    return false;
  }
};

const SmokeAiAssistant=()=>(
  <div className="min-h-[30vh] grid place-items-center text-sm text-slate-600">
    AI Assistant smoke-safe placeholder
  </div>
);

/* ---------------- Lazy pages/components ---------------- */
const Login=lazy(()=>import("./components/Login"));
const UpdatePassword=lazy(()=>import("./components/UpdatePassword"));

const MarketingLanding=lazy(()=>import("./pages/MarketingLanding"));
const Register=lazy(()=>import("./pages/Register"));
const TermsConditions=lazy(()=>import("./pages/TermsConditions"));
const VerifyEmail=lazy(()=>import("./pages/VerifyEmail"));
const Contact=lazy(()=>import("./pages/Contact"));
const Pricing=lazy(()=>import("./pages/Pricing"));
const Schedule=lazy(()=>import("./pages/Schedule"));

/* ✅ NEW: Public user profile + billing portal */
const Profile=lazy(()=>import("./pages/Profile"));

const AuthCallback=lazy(()=>import("./pages/AuthCallback"));
const Welcome=lazy(()=>import("./pages/Welcome"));

const LandingPage=lazy(()=>import("./components/LandingPage"));
const Dashboard=lazy(()=>import("./components/Dashboard"));

const InboundFlowPage=lazy(()=>import("./pages/InboundFlowPage"));
const EquipmentDetail=lazy(()=>import("./pages/EquipmentDetail"));
const ScanPage=lazy(()=>import("./routes/ScanPage"));
const PartDetail=lazy(()=>import("./pages/PartDetail"));
const PurchaseOrderDetail=lazy(()=>import("./components/submodules/Procurement/PurchaseOrderDetail.jsx"));

const Factory3D=lazy(()=>import("./pages/Factory3D"));
const EnvironmentEventLogbook=lazy(()=>import("./pages/EnvironmentEventLogbook"));
const EnvironmentMonitorAuditTrail=lazy(()=>import("./pages/EnvironmentMonitorAuditTrail"));
const EnvironmentInvestigation=lazy(()=>import("./pages/EnvironmentInvestigation"));
const EnvironmentInvestigationReportPrint=lazy(()=>import("./pages/EnvironmentInvestigationReportPrint"));

const AIChatPanel=lazy(()=>import("./components/AIChatPanel"));
const PalletAIReport=lazy(()=>import("./components/PalletAIReport"));

const AgenticAssistantPanel=lazy(()=>import("./components/AgenticAssistantPanel.jsx"));
const BalancePanel=lazy(()=>import("./components/BalancePanel"));

const ModuleRenderer=lazy(()=>import("./components/ModuleRenderer"));

/* ✅ War Room (Pro-only) */
const InspectionWarRoom=lazy(()=>import("./pages/warroom/InspectionWarRoom.jsx"));

/* ✅ Academy (Pro-only) */
const ProOnboarding=lazy(()=>import("./pages/academy/ProOnboarding.jsx"));
const AcademyModule=lazy(()=>import("./pages/academy/AcademyModule.jsx"));
const AcademyAssessment=lazy(()=>import("./pages/academy/AcademyAssessment.jsx"));
const AcademyCertificate=lazy(()=>import("./pages/academy/AcademyCertificate.jsx"));

/* ✅ Pro Flow Checklist (optional landing) */
const ProFlowChecklist=lazy(()=>import("./pages/pro/ProFlowChecklist.jsx"));

/* ✅ Pro Flow Console (strict step-by-step) */
const ProFlowConsole=lazy(()=>import("./pages/pro/ProFlowConsole.jsx"));

/* ✅ Pro Flow Learn More (placeholder) */
const ProFlowLearnMore=lazy(()=>import("./pages/pro/ProFlowLearnMore.jsx"));

/* ---------------- Small UI ---------------- */
const PageLoader=()=>(
  <div className="min-h-[50vh] grid place-items-center p-6">
    <div className="text-sm text-slate-600">Loading…</div>
  </div>
);

const RouteLoader=()=>(
  <div className="min-h-[30vh] grid place-items-center p-6">
    <div className="text-sm text-slate-600">Loading page…</div>
  </div>
);

const DashboardShellLoader=()=>(
  <div className="min-h-[40vh] p-4 sm:p-6">
    <div className="space-y-4">
      <div className="h-10 w-56 rounded-xl bg-slate-200/70 animate-pulse"/>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse"/>
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse"/>
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse"/>
      </div>
      <div className="h-64 rounded-2xl bg-slate-200/60 animate-pulse"/>
    </div>
  </div>
);

/* ---------------- Helpers ---------------- */
function GlobalRefetchOnFocus(){
  useEffect(()=>{
    const COOLDOWN_MS=15000;
    let last=0;
    let raf=0;

    const canFire=()=>{
      if(typeof document!=="undefined"&&document.visibilityState!=="visible") return false;
      const now=Date.now();
      if(now-last<COOLDOWN_MS) return false;
      last=now;
      return true;
    };

    const fire=()=>{
      if(!canFire()) return;
      try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
      try{window.dispatchEvent(new Event("dx-subscription-refresh"));}catch{}
    };

    const fireCoalesced=()=>{
      if(raf) return;
      raf=window.requestAnimationFrame(()=>{
        raf=0;
        fire();
      });
    };

    if(!import.meta.env.DEV) return;

    window.addEventListener("focus",fireCoalesced);
    window.addEventListener("online",fireCoalesced);
    document.addEventListener?.("visibilitychange",fireCoalesced);

    return()=>{
      if(raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("focus",fireCoalesced);
      window.removeEventListener("online",fireCoalesced);
      document.removeEventListener?.("visibilitychange",fireCoalesced);
    };
  },[]);
  return null;
}

function ShellWithIdle({children}){
  return(
    <>
      <IdleLogout
        enabled
        timeoutMs={5*60*1000}
        warnMs={60*1000}
        redirectTo="/login"
        onBeforeLogout={()=>{
          try{window.dispatchEvent(new Event("dx-before-idle-logout"));}catch{}
        }}
      />
      {children}
    </>
  );
}

function LazyRoute({children,fallback=<RouteLoader/>}){
  return(
    <Suspense fallback={fallback}>
      {children}
    </Suspense>
  );
}

function GuardRedirectShell(){
  return(
    <div className="min-h-[20vh] grid place-items-center text-sm text-slate-600">
      Redirecting…
    </div>
  );
}

// Connection test component (only shows in dev)
function ConnectionTest(){
  const[testResult,setTestResult]=useState(null);
  const[expanded,setExpanded]=useState(false);

  useEffect(()=>{
    if(import.meta.env.DEV){
      testConnection().then((result)=>{
        setTestResult(result);
      });
    }
  },[]);

  if(!import.meta.env.DEV||!testResult) return null;

  const hasIssues=!testResult.ok||(testResult.tables&&Object.values(testResult.tables).some((v)=>!v));

  return(
    <div className={`fixed bottom-4 left-4 z-50 rounded-lg shadow-lg text-xs ${hasIssues?"bg-amber-50 border border-amber-200":"bg-green-50 border border-green-200"}`}>
      <button
        onClick={()=>setExpanded(!expanded)}
        className="px-3 py-2 flex items-center gap-2 font-medium"
        type="button"
      >
        <span className={`w-2 h-2 rounded-full ${testResult.ok?"bg-green-500":"bg-red-500"}`} />
        Supabase: {testResult.ok?"Connected":"Issues"}
        <span>{expanded?"▼":"▲"}</span>
      </button>

      {expanded&&(
        <div className="p-3 border-t border-inherit max-w-md">
          <div className="space-y-1">
            <div className="flex justify-between">
              <span>Session:</span>
              <span className={testResult.hasSession?"text-green-600":"text-amber-600"}>
                {testResult.hasSession?"Active":"None"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>user_subscriptions:</span>
              <span className={testResult.tables?.user_subscriptions?"text-green-600":"text-red-600"}>
                {testResult.tables?.user_subscriptions?"✅":"❌"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>subscriptions:</span>
              <span className={testResult.tables?.subscriptions?"text-green-600":"text-red-600"}>
                {testResult.tables?.subscriptions?"✅":"❌"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>user_profiles:</span>
              <span className={testResult.tables?.user_profiles?"text-green-600":"text-red-600"}>
                {testResult.tables?.user_profiles?"✅":"❌"}
              </span>
            </div>
            {testResult.error&&(
              <div className="mt-2 text-red-600 break-words">
                Error: {testResult.error}
              </div>
            )}
          </div>

          <div className="mt-2 pt-2 border-t border-inherit flex items-center justify-between">
            <button
              type="button"
              onClick={()=>{
                try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
                try{window.dispatchEvent(new Event("dx-subscription-refresh"));}catch{}
              }}
              className="px-2 py-1 rounded border bg-white hover:bg-slate-50"
            >
              Refresh ACL
            </button>
            <div className="text-[10px] text-slate-600">
              Triggers rights + subscription refresh
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DashboardLayout(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="starter">
        <ShellWithIdle>
          <ProFlowGuard>
            <LazyRoute fallback={<DashboardShellLoader/>}>
              <LandingPage/>
            </LazyRoute>
          </ProFlowGuard>
        </ShellWithIdle>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedStarterProfile(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="starter">
        <LazyRoute>
          <Profile/>
        </LazyRoute>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedGuardRedirect(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="starter">
        <GuardRedirectShell/>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedAcademyOnboarding(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="pro">
        <ShellWithIdle>
          <LazyRoute>
            <ProOnboarding/>
          </LazyRoute>
        </ShellWithIdle>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedAcademyCertificate(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="pro">
        <ShellWithIdle>
          <LazyRoute>
            <AcademyCertificate/>
          </LazyRoute>
        </ShellWithIdle>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedAcademyAssessment(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="pro">
        <ShellWithIdle>
          <LazyRoute>
            <AcademyAssessment/>
          </LazyRoute>
        </ShellWithIdle>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

function ProtectedAcademyModule(){
  return(
    <AuthGuard>
      <SubscriptionGuard requiredPlan="pro">
        <ShellWithIdle>
          <LazyRoute>
            <AcademyModule/>
          </LazyRoute>
        </ShellWithIdle>
      </SubscriptionGuard>
    </AuthGuard>
  );
}

export default function App(){
  useEffect(()=>{
    try{
      clearRightsCache();
      console.log("[App] Rights cache cleared on mount");
    }catch(e){
      console.warn("[App] Failed to clear caches:",e);
    }
  },[]);

  return(
    <>
      <Toaster position="top-right"/>
      <GlobalRefetchOnFocus/>

      <Routes>
        <Route path="/" element={<Navigate to="/guard" replace/>}/>

        <Route path="/marketing" element={<LazyRoute><MarketingLanding/></LazyRoute>}/>
        <Route path="/pricing" element={<LazyRoute><Pricing/></LazyRoute>}/>
        <Route path="/contact" element={<LazyRoute><Contact/></LazyRoute>}/>
        <Route path="/welcome" element={<LazyRoute><Welcome/></LazyRoute>}/>
        <Route path="/schedule" element={<LazyRoute><Schedule/></LazyRoute>}/>

        <Route path="/profile" element={<ProtectedStarterProfile/>}/>

        <Route path="/login" element={<LazyRoute><Login/></LazyRoute>}/>
        <Route path="/register" element={<LazyRoute><Register/></LazyRoute>}/>
        <Route path="/terms" element={<LazyRoute><TermsConditions/></LazyRoute>}/>
        <Route path="/verify-email" element={<LazyRoute><VerifyEmail/></LazyRoute>}/>
        <Route path="/auth/callback" element={<LazyRoute><AuthCallback/></LazyRoute>}/>

        <Route path="/update-password" element={<LazyRoute><UpdatePassword/></LazyRoute>}/>
        <Route path="/reset-password" element={<Navigate to="/update-password" replace/>}/>

        <Route path="/guard" element={<ProtectedGuardRedirect/>}/>

        <Route path="/scan" element={<LazyRoute><ScanPage/></LazyRoute>}/>
        <Route path="/equipment/:id" element={<LazyRoute><EquipmentDetail/></LazyRoute>}/>

        <Route path="/academy" element={<ProtectedAcademyOnboarding/>}/>
        <Route path="/academy/certificate" element={<ProtectedAcademyCertificate/>}/>
        <Route path="/academy/:moduleKey/assessment" element={<ProtectedAcademyAssessment/>}/>
        <Route path="/academy/:moduleKey" element={<ProtectedAcademyModule/>}/>

        <Route
          path="/dashboard/environment-investigation/:deviationUid/report-print"
          element={
            <AuthGuard>
              <SubscriptionGuard requiredPlan="starter">
                <LazyRoute>
                  <EnvironmentInvestigationReportPrint/>
                </LazyRoute>
              </SubscriptionGuard>
            </AuthGuard>
          }
        />

        <Route path="/dashboard" element={<DashboardLayout/>}>
          <Route index element={<LazyRoute fallback={<DashboardShellLoader/>}><Dashboard/></LazyRoute>}/>
          <Route path="inbound-flow" element={<LazyRoute><InboundFlowPage/></LazyRoute>}/>
          <Route path="opc-test" element={<LazyRoute><BalancePanel/></LazyRoute>}/>
          <Route path="inventory/part/:id" element={<LazyRoute><PartDetail/></LazyRoute>}/>
          <Route path="inventory/part/by-code/:code" element={<LazyRoute><PartDetail/></LazyRoute>}/>
          <Route path="procurement/purchase-order/:poId" element={<LazyRoute><PurchaseOrderDetail/></LazyRoute>}/>
          <Route path="factory-3d" element={<LazyRoute><Factory3D/></LazyRoute>}/>
          <Route path="environment-event-logbook" element={<LazyRoute><EnvironmentEventLogbook/></LazyRoute>}/>
          <Route path="environment-monitor-audit" element={<LazyRoute><EnvironmentMonitorAuditTrail/></LazyRoute>}/>
          <Route path="environment-investigation/:deviationUid" element={<LazyRoute><EnvironmentInvestigation/></LazyRoute>}/>

          <Route path="pro-flow" element={<Navigate to="/dashboard/pro-flow/weighing-balance" replace/>}/>
          <Route path="pro-flow/:flowKey" element={<LazyRoute><ProFlowConsole/></LazyRoute>}/>
          <Route path="pro-flow/learn/:flowKey/:stepKey" element={<LazyRoute><ProFlowLearnMore/></LazyRoute>}/>

          <Route
            path="warroom"
            element={
              <EntitlementRoute requiredPlan="pro">
                <LazyRoute>
                  <InspectionWarRoom/>
                </LazyRoute>
              </EntitlementRoute>
            }
          />

          <Route
            path="ai"
            element={
              <EntitlementRoute requiredPlan="pro">
                {isSmokeRun()
                  ?<SmokeAiAssistant/>
                  :<LazyRoute><AIChatPanel title="DigitizerX 🤖 AI Assistant"/></LazyRoute>}
              </EntitlementRoute>
            }
          />

          <Route
            path="ai/pallet"
            element={
              <EntitlementRoute requiredPlan="pro">
                <LazyRoute>
                  <PalletAIReport/>
                </LazyRoute>
              </EntitlementRoute>
            }
          />

          {import.meta.env.DEV&&(
            <Route
              path="agentic-tools"
              element={
                <EntitlementRoute requiredPlan="pro">
                  <LazyRoute>
                    <AgenticAssistantPanel/>
                  </LazyRoute>
                </EntitlementRoute>
              }
            />
          )}

          <Route path="user-management" element={<RequireAdmin><LazyRoute><ModuleRenderer/></LazyRoute></RequireAdmin>}/>
          <Route path="role-management" element={<RequireAdmin><LazyRoute><ModuleRenderer/></LazyRoute></RequireAdmin>}/>
          <Route path="master-modules" element={<RequireAdmin><LazyRoute><ModuleRenderer/></LazyRoute></RequireAdmin>}/>

          <Route path=":moduleKey" element={<LazyRoute><ModuleRenderer/></LazyRoute>}/>
          <Route path=":moduleKey/:submoduleKey" element={<LazyRoute><ModuleRenderer/></LazyRoute>}/>
        </Route>

        <Route path="*" element={<Navigate to="/marketing" replace/>}/>
      </Routes>

      {import.meta.env.DEV&&<DebugOverlayTamer/>}
    </>
  );
}