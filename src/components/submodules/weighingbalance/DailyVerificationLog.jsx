// ✅ File: src/components/submodules/weighingbalance/DailyVerificationLog.jsx
import React,{useEffect,useRef,useState}from 'react';
import {Auth}from '@supabase/auth-ui-react';
import {ThemeSupa}from '@supabase/auth-ui-shared';
import {
  ArrowLeft,
  Building2,
  GitBranch,
  Layers,
  MapPin,
  Scale,
  Calendar,
  Save,
  Trash2,
  CheckCircle,
  User,
  ShieldCheck,
  Ban,
  Archive,
  ClipboardList,
  FileDown,
  Weight,
  Sigma,
  AlertTriangle,
  RefreshCw,
  Info,
  X,
  BadgeCheck,
  FileSignature,
  Mail,
  Clock3
}from 'lucide-react';
import toast from 'react-hot-toast';
import {ErrorBoundary}from 'react-error-boundary';
import {useNavigate,useLocation}from 'react-router-dom';
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";
import {supabase}from '../../../utils/supabaseClient.js';
import logo from '../../../assets/logo.png';

/* ─────────────────────────────   Config   ───────────────────────────── */

const WEIGHTS_TABLE_NAME=
  import.meta.env.VITE_WEIGHTS_TABLE ?? 'vw_standard_weight_master';

const GATEWAY_URL=import.meta.env.VITE_GATEWAY_URL || 'http://localhost:5132';

/* ─────────────────────────────   Constants / helpers   ───────────────────────────── */

const BACK_TARGET='/dashboard';

const todayYMD=()=>
  new Date(Date.now()-new Date().getTimezoneOffset()*60000)
    .toISOString()
    .slice(0,10);

const asNum=(v,def=0)=>{
  const n=parseFloat(v);
  return Number.isFinite(n)?n:def;
};

const asFixed=(v,d)=>
  Number.isFinite(Number(v))?Number(v).toFixed(d):Number(0).toFixed(d);

const stepFromDigits=(d)=>(d>0?`0.${'0'.repeat(Math.max(d-1,0))}1`:'1');

const sum=(arr)=>
  (arr || []).reduce((acc,x)=>acc+(Number.isFinite(+x)?+x:0),0);

const formatLocalTime=(iso)=>{
  if(!iso)return '';
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return '';
  return d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
};

const formatDateTime=(iso)=>{
  if(!iso)return '-';
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return '-';
  return d.toLocaleString();
};

const parseGatewayBody=async(res)=>{
  const text=await res.text();
  if(!text)return {};
  try{
    return JSON.parse(text);
  }catch{
    return {message:text};
  }
};

const isGatewayStable=(v)=>{
  const s=`${v ?? ''}`.trim().toLowerCase();
  return s==='1' || s==='true';
};

const statusBadge=(status)=>{
  const baseClasses='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium';
  if(status==='Active')
    return `${baseClasses} bg-green-100 text-green-800 border border-green-200`;
  if(status==='Out of Service')
    return `${baseClasses} bg-red-100 text-red-800 border border-red-200`;
  if(status==='Retired')
    return `${baseClasses} bg-gray-100 text-gray-800 border border-gray-200`;
  return `${baseClasses} bg-slate-100 text-slate-800 border border-slate-200`;
};

const sourceBadgeClass=(source)=>{
  if(source==='Gateway'){
    return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-blue-100 text-blue-800 border-blue-200';
  }
  if(source==='Manual'){
    return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-100 text-amber-800 border-amber-200';
  }
  return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-gray-100 text-gray-700 border-gray-200';
};

const roleListFromUser=(u)=>{
  const roles=Array.isArray(u?.roles) && u.roles.length
    ? u.roles
    : Array.isArray(u?.role_array) && u.role_array.length
      ? u.role_array
      : `${u?.role || ''}`.split(',').map((x)=>x.trim()).filter(Boolean);

  return roles.map((r)=>`${r}`.trim().toLowerCase());
};

const isOperationalUser=(u)=>{
  const roles=roleListFromUser(u);
  if(!roles.length)return false;
  return roles.some((r)=>r!=='public');
};

const getUserDisplayName=(u)=>{
  if(!u)return '';
  return `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || '';
};

const getUserInitials=(u)=>{
  const first=`${u?.first_name || ''}`.trim();
  const last=`${u?.last_name || ''}`.trim();

  if(first && last){
    return `${first[0]}${last[0]}`.toUpperCase();
  }

  if(first){
    const clean=first.replace(/\s+/g,' ').trim();
    if(clean.length>=2)return clean.slice(0,2).toUpperCase();
    return clean.slice(0,1).toUpperCase();
  }

  if(last){
    const clean=last.replace(/\s+/g,' ').trim();
    if(clean.length>=2)return clean.slice(0,2).toUpperCase();
    return clean.slice(0,1).toUpperCase();
  }

  const email=`${u?.email || ''}`.trim();
  if(email){
    return email.slice(0,2).toUpperCase();
  }

  return 'NA';
};

const buildSignaturePayload=(u,reason)=>({
  name:getUserDisplayName(u),
  initials:getUserInitials(u),
  email:u?.email || '',
  reason:`${reason || ''}`.trim(),
  signedAt:new Date().toISOString()
});

/* ─────────────────────────────   Small UI bits   ───────────────────────────── */

const Skeleton=({className=''})=>(
  <div className={`animate-pulse bg-slate-200 rounded ${className}`} role="status" aria-label="loading" />
);

const FieldShell=({icon:Icon,colorClass='text-blue-600',children})=>(
  <div className="relative">
    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
      <Icon className={`h-5 w-5 ${colorClass}`} aria-hidden="true" />
    </div>
    <div className="pl-10">{children}</div>
  </div>
);

const ErrorFallback=({error,resetErrorBoundary})=>(
  <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
    <div className="bg-white rounded-lg shadow-sm p-6 border-l-4 border-red-500">
      <h2 className="text-lg md:text-xl font-semibold text-red-700 mb-2">Something went wrong!</h2>
      <p className="text-sm md:text-base text-gray-600 mb-4">{error?.message || 'Unknown error'}</p>
      <button
        onClick={resetErrorBoundary}
        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors duration-150"
      >
        Try Again
      </button>
    </div>
  </div>
);

const InstructionModal=({open,onClose,leastCountDigits})=>{
  if(!open)return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 py-6">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-blue-700 to-blue-800 text-white">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold">Daily Verification Instructions</h2>
            <p className="text-sm text-blue-100 mt-1">
              Read this before starting balance verification or using the industrial gateway capture.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 p-2 transition-colors"
            aria-label="Close instructions"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto max-h-[calc(90vh-76px)] px-5 py-5 space-y-5">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <h3 className="text-sm font-semibold text-blue-900 mb-2">Purpose</h3>
            <p className="text-sm text-blue-800 leading-6">
              This screen is used to perform daily balance verification before operational use. The operator confirms
              checklist readiness, selects the required standard weights, records the observed weight, and completes the
              verification workflow. Captured values can come from manual entry or directly from the industrial gateway.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Step-by-step process</h3>
              <div className="space-y-2 text-sm text-gray-700">
                <p>1. Select Plant, Subplant, Department, Area, and Weighing Balance.</p>
                <p>2. Review the balance status and ensure the correct equipment is selected.</p>
                <p>3. Complete every pre-verification checklist item as <span className="font-medium">OK</span>.</p>
                <p>4. For each verification level, select weight box and standard weights within the operating range.</p>
                <p>5. Record the observed weight either by manual entry or with gateway capture.</p>
                <p>6. Confirm each level result becomes <span className="font-medium">Pass</span>.</p>
                <p>7. Save the verification record with GMP e-sign confirmation.</p>
                <p>8. Complete secondary verification with a separate GMP e-sign confirmation.</p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Gateway usage</h3>
              <div className="space-y-2 text-sm text-gray-700">
                <p>• <span className="font-medium">Read Live Weight</span> fetches the current gateway/simulator value.</p>
                <p>• <span className="font-medium">Set Zero</span> writes zero to the simulator/gateway flow for testing and setup.</p>
                <p>• <span className="font-medium">Capture</span> stores the live gateway value into the selected verification row.</p>
                <p>• Captured values are rounded using the configured least count digits, for example {asFixed(0,leastCountDigits || 3)}.</p>
                <p>• Gateway-captured rows are tagged as <span className="font-medium">Source: Gateway</span>.</p>
                <p>• Manually typed rows are tagged as <span className="font-medium">Source: Manual</span>.</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-semibold text-amber-900 mb-2">Important GMP / operational notes</h3>
            <div className="space-y-2 text-sm text-amber-800">
              <p>• Balance pan, chamber, and surrounding area must be clean before verification.</p>
              <p>• Ensure the balance is level, stable, warmed up, and free from vibration or air draft.</p>
              <p>• Selected standard weights must align with the expected operating range for each level.</p>
              <p>• If any reading is outside tolerance, do not proceed until rechecked or recalibrated as per procedure.</p>
              <p>• Use remarks to document abnormal observations, corrective actions, or deviations.</p>
              <p>• Save and Verify actions now require e-sign confirmation with full name, initials, and reason.</p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Recommended verification sequence</h3>
            <div className="space-y-2 text-sm text-gray-700">
              <p>1. Complete checklist</p>
              <p>2. Click <span className="font-medium">Set Zero</span></p>
              <p>3. Click <span className="font-medium">Read Live Weight</span></p>
              <p>4. Place standard weights as required</p>
              <p>5. Click <span className="font-medium">Read Live Weight</span> again</p>
              <p>6. Click <span className="font-medium">Capture</span> for the correct row</p>
              <p>7. Click <span className="font-medium">Save Verification</span> and confirm e-sign</p>
              <p>8. Click <span className="font-medium">Complete Verification</span> and confirm e-sign</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const ESignModal=({open,onClose,onConfirm,user,mode='performed',submitting=false})=>{
  const [fullName,setFullName]=useState('');
  const [initials,setInitials]=useState('');
  const [reason,setReason]=useState('');

  useEffect(()=>{
    if(open){
      setFullName('');
      setInitials('');
      setReason(
        mode==='performed'
          ? 'Daily verification performed'
          : 'Daily verification reviewed and verified'
      );
    }
  },[open,mode]);

  if(!open || !user)return null;

  const expectedName=getUserDisplayName(user);
  const expectedInitials=getUserInitials(user);
  const currentTime=new Date().toLocaleString();

  const handleSubmit=()=>{
    const typedName=`${fullName || ''}`.trim();
    const typedInitials=`${initials || ''}`.trim().toUpperCase();
    const typedReason=`${reason || ''}`.trim();

    if(!typedName || !typedInitials || !typedReason){
      toast.error('Please complete full name, initials, and reason.');
      return;
    }

    if(typedName!==expectedName){
      toast.error('Full name does not match the logged-in user.');
      return;
    }

    if(typedInitials!==expectedInitials){
      toast.error('Initials do not match the logged-in user.');
      return;
    }

    onConfirm({
      name:expectedName,
      initials:expectedInitials,
      email:user.email || '',
      reason:typedReason
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 px-4 py-6">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className={`px-5 py-4 text-white ${
          mode==='performed'
            ? 'bg-gradient-to-r from-emerald-600 to-green-700'
            : 'bg-gradient-to-r from-blue-700 to-indigo-800'
        }`}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <FileSignature size={18} />
                {mode==='performed' ? 'GMP E-Sign Confirmation - Save' : 'GMP E-Sign Confirmation - Verify'}
              </h2>
              <p className="text-sm text-white/90 mt-1">
                Confirm identity before completing this action.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 p-2 transition-colors"
              aria-label="Close e-sign modal"
              disabled={submitting}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500">Expected Full Name</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{expectedName || '-'}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500">Expected Initials</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{expectedInitials || '-'}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <Mail size={12} />
                Email
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900 break-all">{user.email || '-'}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <Clock3 size={12} />
                Signature Time
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{currentTime}</div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Please type the exact full name and initials of the logged-in user to confirm this GMP action.
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e)=>setFullName(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                placeholder={expectedName}
                disabled={submitting}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type Initials</label>
              <input
                type="text"
                value={initials}
                onChange={(e)=>setInitials(e.target.value.toUpperCase())}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm uppercase"
                placeholder={expectedInitials}
                maxLength={4}
                disabled={submitting}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
              <textarea
                value={reason}
                onChange={(e)=>setReason(e.target.value)}
                rows={3}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm resize-none"
                placeholder="Enter reason for this action"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-medium disabled:opacity-60 ${
                mode==='performed'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <BadgeCheck size={16} />
              {submitting ? 'Submitting...' : 'Confirm E-Sign'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SignatureCard=({title,icon:Icon,data,tone='emerald'})=>{
  const toneMap={
    emerald:'border-emerald-200 bg-emerald-50 text-emerald-900',
    blue:'border-blue-200 bg-blue-50 text-blue-900'
  };
  const toneClass=toneMap[tone] || toneMap.emerald;

  return (
    <div className={`rounded-xl border p-4 ${toneClass}`}>
      <div className="flex items-center gap-2 mb-3">
        <Icon size={16} />
        <h4 className="text-sm font-semibold">{title}</h4>
      </div>

      <div className="space-y-1.5 text-sm">
        <p><span className="font-semibold">Name:</span> {data?.name || '-'}</p>
        <p><span className="font-semibold">Initials:</span> {data?.initials || '-'}</p>
        <p><span className="font-semibold">Email:</span> {data?.email || '-'}</p>
        <p><span className="font-semibold">Reason:</span> {data?.reason || '-'}</p>
        <p><span className="font-semibold">Signed At:</span> {formatDateTime(data?.signedAt)}</p>
      </div>
    </div>
  );
};

/* ─────────────────────────────   Normalizers   ───────────────────────────── */

const normBox=(r)=>({
  id:r.id,
  code:r.weightbox_id,
  type:r.weightbox_type,
  status:r.status
});

/* ─────────────────────────────   Component   ───────────────────────────── */

const DailyVerificationLog=()=>{
  const navigate=useNavigate();
  const location=useLocation();

  // auth/session
  const [session,setSession]=useState(null);
  const [checkingSession,setCheckingSession]=useState(true);
  const [userManagement,setUserManagement]=useState(null);
  const authSubRef=useRef(null);

  // masters
  const [plants,setPlants]=useState([]);
  const [subplants,setSubplants]=useState([]);
  const [departments,setDepartments]=useState([]);
  const [areas,setAreas]=useState([]);
  const [balances,setBalances]=useState([]);
  const [areaNames,setAreaNames]=useState({});

  // weight boxes + weights
  const [boxes,setBoxes]=useState([]);
  const [boxesById,setBoxesById]=useState({});

  // selections
  const [selectedPlant,setSelectedPlant]=useState('');
  const [selectedSubplant,setSelectedSubplant]=useState('');
  const [selectedDepartment,setSelectedDepartment]=useState('');
  const [selectedArea,setSelectedArea]=useState('');
  const [selectedBalance,setSelectedBalance]=useState(null);

  // verification
  const [leastCountDigits,setLeastCountDigits]=useState(3);
  const [checklist,setChecklist]=useState([]);
  const [verificationLevels,setVerificationLevels]=useState([]);
  const [bdvData,setBdvData]=useState([]);
  const [isSaved,setIsSaved]=useState(false);
  const [isVerified,setIsVerified]=useState(false);
  const [isResumedPending,setIsResumedPending]=useState(false);
  const [resumedMeta,setResumedMeta]=useState(null);
  const [logData,setLogData]=useState(null);
  const [logId,setLogId]=useState(null);
  const [selectedDate,setSelectedDate]=useState(todayYMD());
  const [loading,setLoading]=useState(false);
  const [errorMessage,setErrorMessage]=useState('');
  const [showLogbook,setShowLogbook]=useState(false);
  const [exporting,setExporting]=useState(false);
  const [showInstructions,setShowInstructions]=useState(false);

  // e-sign
  const [showPerformedESign,setShowPerformedESign]=useState(false);
  const [showVerifiedESign,setShowVerifiedESign]=useState(false);
  const [signSubmitting,setSignSubmitting]=useState(false);

  // gateway
  const [gatewayLive,setGatewayLive]=useState({
    weight:'',
    stable:0,
    status:0,
    loading:false,
    error:''
  });
  const [capturingIndex,setCapturingIndex]=useState(null);
  const [zeroingGateway,setZeroingGateway]=useState(false);

  const logbookRef=useRef(null);

  const checklistItems=[
    'Visual inspection for damage',
    'Cleanliness of balance, pan, and chamber',
    'Stable placement and environmental conditions',
    'Leveling adjustment',
    'Power stability and warm-up completion',
    'Zero/tare function check',
    'Internal calibration (if applicable)'
  ];

  /* ───── bootstrapping auth and static data ───── */

  useEffect(()=>{
    const init=async()=>{
      const {
        data:{session:ses}
      }=await supabase.auth.getSession();
      setSession(ses || null);

      if(ses?.user?.id){
        const {data:um}=await supabase
          .from('user_management')
          .select('id,employee_id,first_name,last_name,email,auth_uid,role,status,role_array,roles')
          .eq('auth_uid',ses.user.id)
          .single();

        if(um){
          setUserManagement(um);
          await loadStatic();
        }else{
          setErrorMessage('User not found in user_management. Contact admin.');
        }
      }

      setCheckingSession(false);
    };

    init();

    const {data:sub}=supabase.auth.onAuthStateChange(async(_e,newSession)=>{
      setSession(newSession || null);

      if(newSession?.user?.id){
        const {data:um}=await supabase
          .from('user_management')
          .select('id,employee_id,first_name,last_name,email,auth_uid,role,status,role_array,roles')
          .eq('auth_uid',newSession.user.id)
          .single();

        if(um){
          setUserManagement(um);
          await loadStatic();
        }
      }else{
        setUserManagement(null);
      }
    });

    authSubRef.current=sub;

    return()=>{
      try{
        authSubRef.current?.subscription?.unsubscribe?.();
      }catch{}
    };
  },[]);

  const resetGatewayState=()=>{
    setGatewayLive({
      weight:'',
      stable:0,
      status:0,
      loading:false,
      error:''
    });
    setCapturingIndex(null);
    setZeroingGateway(false);
  };

  const loadWeightBoxes=async()=>{
    const baseSelect='id,weightbox_id,weightbox_type,status';

    let {data,error}=await supabase
      .from('weightbox_master')
      .select(baseSelect)
      .eq('status','Active')
      .order('weightbox_id',{ascending:true});

    if(error){
      ({data,error}=await supabase
        .from('weightbox_master')
        .select(baseSelect)
        .eq('status','Active'));
    }

    if(error){
      console.warn('weightbox_master load failed:',error.message || error);
      toast.error('Unable to load Weight Boxes (check columns/policies).');
      return [];
    }
    return data || [];
  };

  const loadStatic=async()=>{
    try{
      setLoading(true);

      await toast.promise(
        (async()=>{
          const [{data:plantData},{data:areaAll}]=await Promise.all([
            supabase.from('plant_master').select('id,description').eq('status','Active'),
            supabase.from('area_master').select('id,area_name').eq('status','Active')
          ]);
          setPlants(plantData || []);
          setAreaNames((areaAll || []).reduce((acc,a)=>({...acc,[a.id]:a.area_name}),{}));

          const {data:bdv}=await supabase
            .from('balance_daily_verification')
            .select(
              'id,balance_uid,std_weight_no,standard_weight,set_limit,operating_range_kg,min_operating_range,max_operating_range'
            );

          setBdvData(bdv || []);

          const rawBoxes=await loadWeightBoxes();
          const nb=(rawBoxes || []).map(normBox);
          setBoxes(nb);
          setBoxesById(nb.reduce((m,b)=>((m[b.id]=b),m),{}));
        })(),
        {success:'Ready',error:'Load failed'}
      );
    }finally{
      setLoading(false);
    }
  };

  const handlePlantSelect=async(e)=>{
    const id=`${e.target.value || ''}`.trim();
    setSelectedPlant(id);

    setSelectedSubplant('');
    setSelectedDepartment('');
    setSelectedArea('');
    setSelectedBalance(null);

    setSubplants([]);
    setDepartments([]);
    setAreas([]);
    setBalances([]);

    setIsResumedPending(false);
    setResumedMeta(null);
    resetGatewayState();

    if(id)await fetchSubplants(id);
  };

  const handleSubplantSelect=async(e)=>{
    const id=`${e.target.value || ''}`.trim();
    setSelectedSubplant(id);

    setSelectedDepartment('');
    setSelectedArea('');
    setSelectedBalance(null);

    setDepartments([]);
    setAreas([]);
    setBalances([]);

    setIsResumedPending(false);
    setResumedMeta(null);
    resetGatewayState();

    if(id)await fetchDepartments(id);
  };

  const handleDepartmentSelect=async(e)=>{
    const id=`${e.target.value || ''}`.trim();
    setSelectedDepartment(id);

    setSelectedArea('');
    setSelectedBalance(null);

    setAreas([]);
    setBalances([]);

    setIsResumedPending(false);
    setResumedMeta(null);
    resetGatewayState();

    if(id)await fetchAreas(id);
  };

  const handleAreaSelect=(e)=>{
    const id=`${e.target.value || ''}`.trim();
    setSelectedArea(id);
    setSelectedBalance(null);
    setBalances([]);

    setIsResumedPending(false);
    setResumedMeta(null);
    resetGatewayState();

    if(id)fetchBalances(id);
  };

  const fetchSubplants=async(plantId)=>{
    try{
      let {data,error}=await supabase
        .from('subplant_master')
        .select('id,subplant_name')
        .eq('plant_uid',plantId)
        .eq('status','Active')
        .order('subplant_name',{ascending:true});

      if(error){
        ({data,error}=await supabase
          .from('subplant_master')
          .select('id,subplant_name')
          .eq('plant_uid',plantId)
          .order('subplant_name',{ascending:true}));
      }

      if(error)throw error;
      setSubplants(data || []);
    }catch(err){
      console.warn('fetchSubplants:',err?.message || err);
      setSubplants([]);
    }
  };

  const fetchDepartments=async(subplantId)=>{
    try{
      let {data,error}=await supabase
        .from('department_master')
        .select('id,department_name')
        .eq('subplant_uid',subplantId)
        .eq('status','Active')
        .order('department_name',{ascending:true});

      if(error){
        ({data,error}=await supabase
          .from('department_master')
          .select('id,department_name')
          .eq('subplant_uid',subplantId)
          .order('department_name',{ascending:true}));
      }

      if(error)throw error;
      setDepartments(data || []);
    }catch(err){
      console.warn('fetchDepartments:',err?.message || err);
      setDepartments([]);
    }
  };

  const fetchAreas=async(deptId)=>{
    try{
      let {data,error}=await supabase
        .from('area_master')
        .select('id,area_name')
        .eq('department_uid',deptId)
        .eq('status','Active')
        .order('area_name',{ascending:true});

      if(error){
        ({data,error}=await supabase
          .from('area_master')
          .select('id,area_name')
          .eq('department_uid',deptId)
          .order('area_name',{ascending:true}));
      }

      if(error)throw error;
      setAreas(data || []);
    }catch(err){
      console.warn('fetchAreas:',err?.message || err);
      setAreas([]);
    }
  };

  const fetchBalances=async(areaId)=>{
    if(!areaId)return;

    await toast.promise(
      (async()=>{
        const {data}=await supabase
          .from('weighing_balance_master')
          .select(
            'id,balance_id,description,balance_type,capacity,model,status,min_operating_capacity,max_operating_capacity,least_count_digits,area_uid'
          )
          .eq('area_uid',areaId)
          .eq('status','Active');
        setBalances(data || []);
      })(),
      {success:'Balances ready',error:'Failed to fetch balances',loading:'Loading balances…'}
    );
  };

  const handleBalanceSelect=(e)=>{
    const bid=e.target.value;
    const bal=balances.find((x)=>x.balance_id===bid) || null;
    setSelectedBalance(bal);
    setLeastCountDigits(asNum(bal?.least_count_digits,3));

    setIsSaved(false);
    setIsVerified(false);
    setIsResumedPending(false);
    setResumedMeta(null);
    setShowLogbook(false);
    setLogId(null);
    setLogData(null);
    resetGatewayState();

    seedLevels(bal);
  };

  const isUuid=(v)=>{
    const s=`${v || ''}`.trim();
    return /^[0-9a-fA-F-]{36}$/.test(s);
  };

  const resolveBoxIds=async(rawKeys=[])=>{
    const uuids=[];
    const codes=[];
    for(const k of rawKeys || []){
      const v=`${k || ''}`.trim();
      if(!v)continue;
      if(isUuid(v)){
        uuids.push(v);
      }else{
        codes.push(v);
      }
    }

    if(codes.length){
      const {data,error}=await supabase
        .from('weightbox_master')
        .select('id,weightbox_id')
        .in('weightbox_id',codes);

      if(error){
        console.warn('resolveBoxIds weightbox_master error:',error.message || error);
      }else{
        for(const row of (data || [])){
          if(row.id && !uuids.includes(row.id)){
            uuids.push(row.id);
          }
        }
      }
    }

    return uuids;
  };

  const fetchWeightsForBoxes=async(boxKeys=[])=>{
    const boxIds=await resolveBoxIds(boxKeys);
    if(!boxIds?.length)return [];

    const {data,error}=await supabase
      .from(WEIGHTS_TABLE_NAME)
      .select('id,standard_weight_id,capacity,uom,weightbox_uid,status')
      .eq('status','Active')
      .in('weightbox_uid',boxIds);

    if(error){
      console.warn('weights fetch failed:',error.message || error);
      toast.error('Unable to load Standard Weights for the selected box(es).');
      return [];
    }

    const byCode=new Map();
    for(const w of (data || [])){
      const code=`${w.standard_weight_id}`.trim();
      if(!byCode.has(code))byCode.set(code,w);
    }
    return Array.from(byCode.values()).sort((a,b)=>asNum(a.capacity)-asNum(b.capacity));
  };

  const seedLevels=async(bal)=>{
    const initials=getUserInitials(userManagement);

    setChecklist(checklistItems.map((cp)=>({checkpoint:cp,status:'',remarks:'',initials})));
    setIsResumedPending(false);
    setResumedMeta(null);

    if(!bal)return;

    await toast.promise(
      (async()=>{
        const today=todayYMD();

        const {data:rows,error:pendingErr}=await supabase
          .from('daily_verification_log')
          .select('*')
          .eq('balance_id',bal.id)
          .eq('verification_status','pending')
          .eq('date',today)
          .order('created_at',{ascending:false})
          .limit(1);

        if(pendingErr){
          console.warn('seedLevels pending log load error:',pendingErr.message || pendingErr);
        }

        if(rows?.length){
          const log=rows[0];
          setLogId(log.id);

          setChecklist(JSON.parse(log.checklist || '[]') || []);

          const vr=JSON.parse(log.verification_results || '[]') || [];
          const enriched=await Promise.all(
            vr.map(async(v)=>{
              const selectedBoxIds=v.selectedWeightBoxes || [];
              const availableWeights=await fetchWeightsForBoxes(selectedBoxIds);
              const selectedWeights=v.selectedWeights || [];
              const selectedTotal=sum(
                availableWeights
                  .filter((w)=>selectedWeights.includes(w.standard_weight_id))
                  .map((w)=>asNum(w.capacity,0))
              );

              return {
                ...v,
                selectedBoxIds,
                selectedWeights,
                availableWeights,
                selectedTotal
              };
            })
          );

          setVerificationLevels(
            enriched.map((v)=>({
              ...v,
              captureSource:v.captureSource || '',
              result:v.result || '',
              remarks:v.remarks || ''
            }))
          );
          setIsSaved(true);
          setIsResumedPending(true);
          setLogData(log);

          const timeLabel=formatLocalTime(log.created_at);
          setResumedMeta({
            balanceId:bal.balance_id,
            createdAt:log.created_at,
            timeLabel
          });

          toast(`Resumed pending log for ${bal.balance_id} from ${timeLabel || 'earlier today'}`,{icon:'⏱️'});
        }else{
          let levels=(bdvData || []).filter((d)=>d.balance_uid===bal.id);

          if(!levels.length){
            const cap=asNum(bal.capacity,0);
            if(cap){
              levels=[
                {
                  standard_weight:0.001*cap,
                  min_operating_range:asNum(bal.min_operating_capacity,0),
                  max_operating_range:asNum(bal.max_operating_capacity,0)
                },
                {
                  standard_weight:0.3*cap,
                  min_operating_range:0.3*cap-0.1*cap*0.001,
                  max_operating_range:0.3*cap+0.1*cap*0.001
                },
                {
                  standard_weight:0.8*cap,
                  min_operating_range:0.8*cap-0.1*cap*0.001,
                  max_operating_range:0.8*cap+0.1*cap*0.001
                }
              ].filter((l)=>Number.isFinite(l.standard_weight));
            }
          }

          setVerificationLevels(
            (levels || []).map((l)=>({
              ...l,
              standard_weight:asNum(l.standard_weight,0),
              min_operating_range:asNum(l.min_operating_range,0),
              max_operating_range:asNum(l.max_operating_range,0),
              selectedBoxIds:[],
              availableWeights:[],
              selectedWeights:[],
              selectedTotal:0,
              capturedWeight:'',
              captureSource:'',
              result:'',
              remarks:''
            }))
          );
          setIsResumedPending(false);
          setResumedMeta(null);
          setLogData(null);
        }
      })(),
      {success:'Ready to record',error:'Failed to initialize verification',loading:'Preparing…'}
    );
  };

  const updateChecklist=(idx,field,val)=>{
    const next=[...checklist];
    next[idx][field]=val;
    setChecklist(next);

    if(field==='status' && val==='Not OK')setErrorMessage('Checklist item not OK. Resolve before proceeding.');
    else setErrorMessage('');
  };

  const handleSelectBoxes=async(levelIdx,e)=>{
    const selectedBoxIds=Array.from(e.target.options)
      .filter((o)=>o.selected)
      .map((o)=>o.value);

    const next=[...verificationLevels];
    next[levelIdx].selectedBoxIds=selectedBoxIds;
    const weights=await fetchWeightsForBoxes(selectedBoxIds);
    next[levelIdx].availableWeights=weights;
    const validCodes=new Set(weights.map((w)=>w.standard_weight_id));
    next[levelIdx].selectedWeights=(next[levelIdx].selectedWeights || []).filter((c)=>validCodes.has(c));
    next[levelIdx].selectedTotal=sum(
      weights.filter((w)=>next[levelIdx].selectedWeights.includes(w.standard_weight_id)).map((w)=>asNum(w.capacity,0))
    );
    setVerificationLevels(next);
  };

  const handleSelectWeights=(levelIdx,e)=>{
    const selected=Array.from(e.target.options)
      .filter((o)=>o.selected)
      .map((o)=>o.value);

    const next=[...verificationLevels];
    next[levelIdx].selectedWeights=selected;

    const weights=next[levelIdx].availableWeights || [];
    next[levelIdx].selectedTotal=sum(
      weights.filter((w)=>selected.includes(w.standard_weight_id)).map((w)=>asNum(w.capacity,0))
    );

    setVerificationLevels(next);
  };

  const updateLevel=(idx,field,val)=>{
    const next=[...verificationLevels];
    next[idx][field]=val;

    if(field==='capturedWeight'){
      next[idx].captureSource='Manual';
      const w=asNum(val,null);
      const min=asNum(next[idx].min_operating_range,null);
      const max=asNum(next[idx].max_operating_range,null);

      next[idx].result=w!==null && min!==null && max!==null && w>=min && w<=max?'Pass':'Fail';

      if(next[idx].result==='Fail')toast.error('Reading out of tolerance. Recheck or recalibrate.');
    }

    setVerificationLevels(next);
  };

  const fetchGatewayLive=async()=>{
    if(!selectedBalance){
      toast.error('Select a balance first.');
      return;
    }

    setGatewayLive((prev)=>({...prev,loading:true,error:''}));

    try{
      const res=await fetch(`${GATEWAY_URL}/api/Balance/live`);
      if(!res.ok){
        throw new Error(`Gateway live read failed: ${res.status}`);
      }

      const data=await res.json();

      setGatewayLive({
        weight:data?.weight ?? '',
        stable:data?.stable ?? 0,
        status:data?.status ?? 0,
        loading:false,
        error:''
      });
    }catch(err){
      console.error(err);
      setGatewayLive({
        weight:'',
        stable:0,
        status:0,
        loading:false,
        error:err?.message || 'Failed to read live balance.'
      });
      toast.error(err?.message || 'Failed to read live balance.');
    }
  };

  const zeroBalanceOnGateway=async()=>{
    if(!selectedBalance?.id){
      toast.error('Select a balance first.');
      return;
    }

    setZeroingGateway(true);

    try{
      const payload={
        tag:'BALANCE_NET_WEIGHT',
        value:0,
        reason:'Daily verification set zero',
        equipmentId:selectedBalance.id,
        tagKey:'BALANCE_NET_WEIGHT'
      };

      const res=await fetch(`${GATEWAY_URL}/api/Plc/write`,{
        method:'POST',
        headers:{
          'Content-Type':'application/json'
        },
        body:JSON.stringify(payload)
      });

      const data=await parseGatewayBody(res);

      if(!res.ok){
        throw new Error(data?.error || data?.message || `Set zero failed: ${res.status}`);
      }

      setGatewayLive((prev)=>({
        ...prev,
        weight:asFixed(0,leastCountDigits || 3),
        error:''
      }));

      toast.success(`Balance set to ${asFixed(0,leastCountDigits || 3)} kg in gateway simulator.`);
      await fetchGatewayLive();
    }catch(err){
      console.error(err);
      toast.error(err?.message || 'Failed to set zero on gateway.');
    }finally{
      setZeroingGateway(false);
    }
  };

  const captureFromGateway=async(levelIdx)=>{
    if(!selectedBalance?.id){
      toast.error('Select a balance first.');
      return;
    }

    setCapturingIndex(levelIdx);

    try{
      const res=await fetch(`${GATEWAY_URL}/api/Balance/capture`,{
        method:'POST',
        headers:{
          'Content-Type':'application/json'
        },
        body:JSON.stringify({
          equipmentId:selectedBalance.id,
          batchNo:`DV-${todayYMD()}`
        })
      });

      const data=await parseGatewayBody(res);

      if(!res.ok){
        throw new Error(data?.error || data?.message || `Capture failed: ${res.status}`);
      }

      const weight=Number(data?.weight);
      if(!Number.isFinite(weight)){
        throw new Error('Gateway returned invalid weight.');
      }

      const next=[...verificationLevels];
      next[levelIdx].capturedWeight=asFixed(weight,leastCountDigits || 3);
      next[levelIdx].captureSource='Gateway';

      const min=asNum(next[levelIdx].min_operating_range,null);
      const max=asNum(next[levelIdx].max_operating_range,null);

      next[levelIdx].result=
        min!==null && max!==null && weight>=min && weight<=max?'Pass':'Fail';

      setVerificationLevels(next);
      setGatewayLive((prev)=>({
        ...prev,
        weight:asFixed(weight,leastCountDigits || 3),
        stable:1,
        error:''
      }));

      toast.success(`Captured ${asFixed(weight,leastCountDigits || 3)} kg from gateway.`);
    }catch(err){
      console.error(err);
      toast.error(err?.message || 'Failed to capture weight from gateway.');
    }finally{
      setCapturingIndex(null);
    }
  };

  const validatePreSave=()=>{
    if(!userManagement){
      setErrorMessage('User not found in user_management.');
      return false;
    }
    if(!isOperationalUser(userManagement)){
      const msg='Only internal operational users can sign this verification record.';
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    }
    if(userManagement?.status!=='Active'){
      const msg='Only active users can sign this verification record.';
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    }
    if(!selectedBalance){
      setErrorMessage('Select a balance.');
      return false;
    }
    if(checklist.some((i)=>i.status!=='OK')){
      toast.error('All checklist items must be OK.');
      return false;
    }

    const badTotals=verificationLevels.some((l)=>{
      const min=asNum(l.min_operating_range,0);
      const max=asNum(l.max_operating_range,0);
      const tot=asNum(l.selectedTotal,0);
      return !(tot>=min && tot<=max);
    });
    if(badTotals){
      toast.error('For each level, the total of selected standard weights must be within the operating range.');
      return false;
    }

    if(verificationLevels.some((l)=>!l.capturedWeight || l.result!=='Pass')){
      toast.error('All weight checks must pass.');
      return false;
    }

    return true;
  };

  const openPerformedESign=()=>{
    if(!validatePreSave())return;
    setShowPerformedESign(true);
  };

  const savePrimary=async(esign)=>{
    if(!esign)return;

    setSignSubmitting(true);

    await toast.promise(
      (async()=>{
        const payload={
          balance_id:selectedBalance.id,
          department:selectedDepartment,
          area:selectedArea,
          date:todayYMD(),
          user_id:userManagement.id,
          checklist:JSON.stringify(checklist),
          initial_reading:null,
          tare_reading:null,
          standard_weights:JSON.stringify(
            verificationLevels.map((v)=>({
              selectedWeightBoxes:v.selectedBoxIds || [],
              selectedWeights:v.selectedWeights || [],
              selectedTotal:asNum(v.selectedTotal,0)
            }))
          ),
          verification_results:JSON.stringify(
            verificationLevels.map((v)=>({
              standard_weight:v.standard_weight,
              capturedWeight:v.capturedWeight || '',
              captureSource:v.captureSource || '',
              selectedWeightBoxes:v.selectedBoxIds || [],
              selectedWeights:v.selectedWeights || [],
              selectedTotal:asNum(v.selectedTotal,0),
              result:v.result,
              remarks:v.remarks || '',
              min_operating_range:v.min_operating_range,
              max_operating_range:v.max_operating_range
            }))
          ),
          verification_status:'pending',
          performed_by_name:esign.name,
          performed_by_initials:esign.initials,
          performed_by_email:esign.email,
          performed_sign_reason:esign.reason,
          performed_signed_at:new Date().toISOString()
        };

        const {data,error}=await supabase
          .from('daily_verification_log')
          .insert(payload)
          .select()
          .single();

        if(error)throw error;

        setLogId(data.id);
        setLogData(data);
        setIsSaved(true);
        setIsResumedPending(false);
        setResumedMeta(null);
        setShowPerformedESign(false);
      })(),
      {success:'Saved. Awaiting secondary verification.',error:'Save failed',loading:'Saving…'}
    ).finally(()=>{
      setSignSubmitting(false);
    });
  };

  const validateBeforeVerify=()=>{
    if(!userManagement){
      setErrorMessage('User not found in user_management.');
      return false;
    }
    if(!isOperationalUser(userManagement)){
      const msg='Only internal operational users can sign secondary verification.';
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    }
    if(userManagement?.status!=='Active'){
      const msg='Only active users can sign secondary verification.';
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    }
    if(!selectedBalance){
      setErrorMessage('Select a balance first.');
      return false;
    }
    if(!logId){
      toast.error('Save the verification record first.');
      return false;
    }

    return true;
  };

  const openVerifiedESign=()=>{
    if(!validateBeforeVerify())return;
    setShowVerifiedESign(true);
  };

  const verifySecondary=async(esign)=>{
    if(!esign)return;

    setSignSubmitting(true);

    await toast.promise(
      (async()=>{
        let id=logId;

        if(!id){
          const {data:rows,error:pendingError}=await supabase
            .from('daily_verification_log')
            .select('id')
            .eq('balance_id',selectedBalance.id)
            .eq('verification_status','pending')
            .order('created_at',{ascending:false})
            .limit(1);

          if(pendingError)throw pendingError;
          if(!rows?.length)throw new Error('No pending verification found.');
          id=rows[0].id;
        }

        const updatePayload={
          secondary_verifier_id:userManagement.id,
          verification_status:'verified',
          updated_at:new Date().toISOString(),
          verified_by_name:esign.name,
          verified_by_initials:esign.initials,
          verified_by_email:esign.email,
          verified_sign_reason:esign.reason,
          verified_signed_at:new Date().toISOString()
        };

        const {data:updated,error:updateError}=await supabase
          .from('daily_verification_log')
          .update(updatePayload)
          .eq('id',id)
          .eq('verification_status','pending')
          .select('*')
          .single();

        if(updateError)throw updateError;

        const savedChecklist=JSON.parse(updated.checklist || '[]') || [];
        const vr=JSON.parse(updated.verification_results || '[]') || [];

        const [{data:userRow},{data:verRows}]=await Promise.all([
          supabase.from('user_management').select('first_name,last_name,email').eq('id',updated.user_id).limit(1),
          supabase.from('user_management').select('first_name,last_name,email').eq('id',updated.secondary_verifier_id).limit(1)
        ]);

        setChecklist(savedChecklist);

        const rebuilt=await Promise.all(
          (vr || []).map(async(v)=>{
            const selectedBoxIds=v.selectedWeightBoxes || [];
            const availableWeights=await fetchWeightsForBoxes(selectedBoxIds);
            const selectedWeights=v.selectedWeights || [];
            const selectedTotal=sum(
              availableWeights
                .filter((w)=>selectedWeights.includes(w.standard_weight_id))
                .map((w)=>asNum(w.capacity,0))
            );
            return {
              ...v,
              selectedBoxIds,
              availableWeights,
              selectedWeights,
              selectedTotal
            };
          })
        );

        setVerificationLevels(
          rebuilt.map((v)=>({
            ...v,
            captureSource:v.captureSource || ''
          }))
        );

        setIsVerified(true);
        setShowLogbook(true);
        setIsResumedPending(false);
        setResumedMeta(null);
        setLogData({...updated,user:userRow?.[0] || {},verifier:verRows?.[0] || null});
        setLogId(id);
        setShowVerifiedESign(false);
      })(),
      {success:'Verification complete.',error:'Verification failed',loading:'Verifying…'}
    ).finally(()=>{
      setSignSubmitting(false);
    });
  };

  const deleteLog=async()=>{
    if(!logId)return;

    await toast.promise(
      (async()=>{
        const {error}=await supabase.from('daily_verification_log').delete().eq('id',logId);
        if(error)throw error;
        clearForm();
      })(),
      {success:'Log deleted.',error:'Delete failed',loading:'Deleting…'}
    );
  };

  const clearForm=()=>{
    setSelectedPlant('');
    setSelectedSubplant('');
    setSelectedDepartment('');
    setSelectedArea('');

    setSubplants([]);
    setDepartments([]);
    setAreas([]);
    setBalances([]);

    setSelectedBalance(null);

    setChecklist([]);
    setVerificationLevels([]);

    setIsSaved(false);
    setIsVerified(false);
    setIsResumedPending(false);
    setResumedMeta(null);
    setShowLogbook(false);
    setLogData(null);
    setLogId(null);

    setSelectedDate(todayYMD());
    setErrorMessage('');
    setShowPerformedESign(false);
    setShowVerifiedESign(false);
    setSignSubmitting(false);
    resetGatewayState();

    window.scrollTo({top:0,behavior:'smooth'});
  };

  const fetchLogByDate=async()=>{
    if(!selectedBalance){
      const msg='Please select a balance first.';
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setIsResumedPending(false);
    setResumedMeta(null);

    try{
      const {data,error}=await supabase
        .from('daily_verification_log')
        .select(`
          *,
          user:user_id(first_name,last_name,email),
          verifier:secondary_verifier_id(first_name,last_name,email)
        `)
        .eq('balance_id',selectedBalance.id)
        .eq('date',selectedDate)
        .eq('verification_status','verified')
        .order('created_at',{ascending:false})
        .limit(1);

      if(error)throw error;

      if(!data?.length){
        setChecklist([]);
        setVerificationLevels([]);
        setLogData(null);
        setShowLogbook(false);
        setIsVerified(false);
        setIsSaved(false);
        setIsResumedPending(false);
        setResumedMeta(null);

        const msg=`No verified log found for ${selectedDate}.`;
        setErrorMessage(msg);
        toast(msg,{icon:'ℹ️'});
        return;
      }

      const log=data[0];

      setChecklist(JSON.parse(log.checklist || '[]') || []);

      const vr=JSON.parse(log.verification_results || '[]') || [];
      const rebuilt=await Promise.all(
        (vr || []).map(async(v)=>{
          const selectedBoxIds=v.selectedWeightBoxes || [];
          const availableWeights=await fetchWeightsForBoxes(selectedBoxIds);
          const selectedWeights=v.selectedWeights || [];
          const selectedTotal=sum(
            availableWeights
              .filter((w)=>selectedWeights.includes(w.standard_weight_id))
              .map((w)=>asNum(w.capacity,0))
          );
          return {
            ...v,
            selectedBoxIds,
            availableWeights,
            selectedWeights,
            selectedTotal
          };
        })
      );

      setVerificationLevels(
        rebuilt.map((v)=>({
          ...v,
          captureSource:v.captureSource || ''
        }))
      );
      setLogData(log);
      setShowLogbook(true);
      setIsVerified(true);
      setIsSaved(false);
      setIsResumedPending(false);
      setResumedMeta(null);
      toast.success('Log loaded.');
    }catch(err){
      console.error('fetchLogByDate error:',err);
      const msg=err?.message || 'Failed to fetch log.';
      setErrorMessage(msg);
      toast.error(msg);
      setShowLogbook(false);
      setIsVerified(false);
      setIsSaved(false);
      setIsResumedPending(false);
      setResumedMeta(null);
    }finally{
      setLoading(false);
    }
  };

  const exportToPdf=async()=>{
    if(exporting)return;
    if(!logbookRef.current){
      toast.error('Nothing to export');
      return;
    }

    setExporting(true);

    try{
      const [{default:jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);

      const toDataURL=(src)=>
        new Promise((resolve,reject)=>{
          const img=new Image();
          img.crossOrigin='anonymous';
          img.onload=()=>{
            try{
              const c=document.createElement('canvas');
              c.width=img.naturalWidth || img.width;
              c.height=img.naturalHeight || img.height;
              c.getContext('2d').drawImage(img,0,0);
              resolve(c.toDataURL('image/png'));
            }catch{
              resolve(null);
            }
          };
          img.onerror=reject;
          img.src=src;
        });

      const logoData=await toDataURL(logo).catch(()=>null);
      const doc=new jsPDF('p','mm','a4');
      const pageW=doc.internal.pageSize.getWidth();
      const margin=10;

      if(logoData)doc.addImage(logoData,'PNG',margin,10,10,10);
      doc.setFont('helvetica','bold');
      doc.setFontSize(16);
      doc.text('DigitizerX',margin+(logoData?14:0)+6,18);
      doc.setFontSize(13);
      doc.text('Daily Verification Log',pageW/2,22,{align:'center'});

      doc.setFont('helvetica','bold');
      doc.setFontSize(10);
      const metaX=pageW-margin;
      doc.text('Document No: WBL-VER-XXX',metaX,12,{align:'right'});
      doc.text('Version: 1.0',metaX,17,{align:'right'});
      doc.text(`Effective Date: ${selectedDate}`,metaX,22,{align:'right'});

      doc.setFont('helvetica','bold');
      doc.setFontSize(11);
      let y=30;

      const line=(label,val,x)=>{
        doc.setFont('helvetica','bold');
        doc.text(`${label}`,x,y);
        doc.setFont('helvetica','normal');
        doc.text(` ${val ?? '-'}`,x+doc.getTextWidth(label),y);
      };

      line('Balance ID:',selectedBalance?.balance_id || '-',margin);
      line('Model:',selectedBalance?.model || '-',pageW/2);
      y+=6;

      line('Area:',areaNames?.[selectedArea] || selectedArea || '-',margin);
      line('Capacity:',`${selectedBalance?.capacity ?? '-'} kg`,pageW/2);
      y+=6;

      line('Date:',selectedDate,margin);
      y+=4;

      const checklistBody=(checklist || []).map((c,i)=>[
        String(i+1),
        c.checkpoint || '',
        c.status || '',
        c.remarks || '',
        c.initials || ''
      ]);

      autoTable(doc,{
        startY:y,
        head:[['Sr. No.','Checkpoint','OK/Not OK','Remarks','Initials']],
        body:checklistBody,
        styles:{font:'helvetica',fontSize:9,halign:'center',valign:'middle',cellPadding:2},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:'center'},
        columnStyles:{1:{halign:'left'}},
        theme:'grid',
        margin:{left:margin,right:margin}
      });

      const tY=(doc.lastAutoTable?.finalY || y)+6;
      const fmt=(v)=>{
        const n=parseFloat(v);
        return Number.isFinite(n)?n.toFixed(leastCountDigits || 0):'';
      };

      const weightBody=(verificationLevels || []).map((v,i)=>{
        const boxCodes=(v.selectedBoxIds || []).map((id)=>boxesById[id]?.code || 'N/A').join(', ');
        const swDesc=(v.selectedWeights || [])
          .map((code)=>{
            const found=(v.availableWeights || []).find((w)=>w.standard_weight_id===code);
            if(!found)return code;
            return `${found.standard_weight_id} - ${asFixed(found.capacity,leastCountDigits)} ${found.uom}`;
          })
          .join(', ');

        return [
          String(i+1),
          fmt(v.standard_weight),
          boxCodes || 'N/A',
          swDesc || 'N/A',
          v.capturedWeight?fmt(v.capturedWeight):'',
          v.captureSource || '',
          v.result || '',
          v.result || ''
        ];
      });

      autoTable(doc,{
        startY:tY,
        head:[
          ['Sr. No.','Standard Weight (kg)','Weight Box','Standard Weight','Captured Weight','Source','Result','Status']
        ],
        body:weightBody,
        styles:{font:'helvetica',fontSize:9,halign:'center',valign:'middle',cellPadding:2},
        headStyles:{fillColor:[243,244,246],textColor:[15,23,42],halign:'center'},
        columnStyles:{2:{halign:'left'},3:{halign:'left'}},
        theme:'grid',
        margin:{left:margin,right:margin}
      });

      const sY=(doc.lastAutoTable?.finalY || tY)+8;

      const performedName=logData?.performed_by_name || '-';
      const performedInitials=logData?.performed_by_initials || '-';
      const performedEmail=logData?.performed_by_email || '-';
      const performedSignedAt=formatDateTime(logData?.performed_signed_at);

      const verifiedName=logData?.verified_by_name || '-';
      const verifiedInitials=logData?.verified_by_initials || '-';
      const verifiedEmail=logData?.verified_by_email || '-';
      const verifiedSignedAt=formatDateTime(logData?.verified_signed_at);

      doc.setFont('helvetica','bold');
      doc.setFontSize(11);
      doc.text('E-Signature Summary',margin,sY);

      doc.setFont('helvetica','normal');
      doc.setFontSize(9);

      const sigLines=[
        `Done By: ${performedName}`,
        `Initials: ${performedInitials}`,
        `Email: ${performedEmail}`,
        `Signed At: ${performedSignedAt}`,
        `Verified By: ${verifiedName}`,
        `Initials: ${verifiedInitials}`,
        `Email: ${verifiedEmail}`,
        `Signed At: ${verifiedSignedAt}`
      ];

      let sigY=sY+6;
      sigLines.forEach((lineText)=>{
        doc.text(lineText,margin,sigY);
        sigY+=5;
      });

      doc.text('Confidential - For Internal Use Only',pageW/2,sigY+4,{align:'center'});

      doc.save(`DigitizerX_DailyVerification_${selectedDate}.pdf`);
      toast.success('PDF saved.');
    }catch(err){
      console.error(err);
      toast.error('PDF export failed. See console for details.');
    }finally{
      setExporting(false);
    }
  };

  const handleBack=()=>{
    clearForm();
    try{
      authSubRef.current?.subscription?.unsubscribe?.();
    }catch{}
    requestAnimationFrame(()=>navigate(BACK_TARGET));
  };

  if(checkingSession){
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if(!session){
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 lg:px-8 py-5">
          <div className="max-w-7xl mx-auto">
            <h1 className="text-xl sm:text-2xl font-semibold">Daily Verification Log</h1>
          </div>
        </div>
        <div className="max-w-md mx-auto px-4 py-8 sm:py-12">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h2 className="text-2xl font-bold mb-6 text-center text-gray-900">Login Required</h2>
            <Auth
              supabaseClient={supabase}
              appearance={{theme:ThemeSupa}}
              providers={['google','github']}
              redirectTo={window.location.origin}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback} resetKeys={[location.pathname]}>
      <div className="min-h-screen bg-gray-50 font-sans">
        <InstructionModal
          open={showInstructions}
          onClose={()=>setShowInstructions(false)}
          leastCountDigits={leastCountDigits}
        />

        <ESignModal
          open={showPerformedESign}
          onClose={()=>setShowPerformedESign(false)}
          onConfirm={savePrimary}
          user={userManagement}
          mode="performed"
          submitting={signSubmitting}
        />

        <ESignModal
          open={showVerifiedESign}
          onClose={()=>setShowVerifiedESign(false)}
          onConfirm={verifySecondary}
          user={userManagement}
          mode="verified"
          submitting={signSubmitting}
        />

        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white sticky top-0 z-10 shadow-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Daily Verification Log</h1>

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={()=>setShowInstructions(true)}
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-150"
                >
                  <Info size={18} />
                  Instructions
                </button>

                {isVerified && (
                  <CompleteLearningStepButton
                    flowKey="weighing-balance"
                    stepId="daily-verification-log"
                  />
                )}

                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-150"
                >
                  <ArrowLeft size={18} />
                  Back
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-4 sm:p-6 lg:p-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Plant</label>
                  <FieldShell icon={Building2} colorClass="text-indigo-500">
                    <select
                      value={selectedPlant}
                      onChange={handlePlantSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    >
                      <option value="">Select Plant</option>
                      {plants.map((p)=>(
                        <option key={p.id} value={p.id}>
                          {p.description}
                        </option>
                      ))}
                    </select>
                  </FieldShell>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Subplant</label>
                  <FieldShell icon={GitBranch} colorClass="text-emerald-500">
                    <select
                      value={selectedSubplant}
                      onChange={handleSubplantSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={!selectedPlant}
                    >
                      <option value="">Select Subplant</option>
                      {subplants.map((sp)=>(
                        <option key={sp.id} value={sp.id}>
                          {sp.subplant_name}
                        </option>
                      ))}
                    </select>
                  </FieldShell>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Department</label>
                  <FieldShell icon={Layers} colorClass="text-cyan-500">
                    <select
                      value={selectedDepartment}
                      onChange={handleDepartmentSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={!selectedSubplant}
                    >
                      <option value="">Select Department</option>
                      {departments.map((d)=>(
                        <option key={d.id} value={d.id}>
                          {d.department_name}
                        </option>
                      ))}
                    </select>
                  </FieldShell>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Area</label>
                  <FieldShell icon={MapPin} colorClass="text-rose-500">
                    <select
                      value={selectedArea}
                      onChange={handleAreaSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={!selectedDepartment}
                    >
                      <option value="">Select Area</option>
                      {areas.map((a)=>(
                        <option key={a.id} value={a.id}>
                          {a.area_name}
                        </option>
                      ))}
                    </select>
                  </FieldShell>
                </div>

                <div className="space-y-1.5 lg:col-span-1">
                  <label className="block text-sm font-medium text-gray-700">Weighing Balance</label>
                  <FieldShell icon={Scale} colorClass="text-blue-500">
                    <select
                      value={selectedBalance?.balance_id || ''}
                      onChange={handleBalanceSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={!selectedArea}
                    >
                      <option value="">Select Balance</option>
                      {balances
                        .filter((b)=>!selectedArea || b.area_uid===selectedArea)
                        .map((b)=>(
                          <option key={b.id} value={b.balance_id}>
                            {b.balance_id} - {b.description} ({b.capacity} kg)
                          </option>
                        ))}
                    </select>
                  </FieldShell>

                  {selectedBalance && (
                    <div className="mt-2 flex items-center gap-2">
                      <ClipboardList size={16} className="text-gray-400" />
                      <span className={statusBadge(selectedBalance.status)}>
                        {selectedBalance.status==='Active' && <ShieldCheck size={14} />}
                        {selectedBalance.status==='Out of Service' && <Ban size={14} />}
                        {selectedBalance.status==='Retired' && <Archive size={14} />}
                        <span>{selectedBalance.status}</span>
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 lg:col-span-1">
                  <label className="block text-sm font-medium text-gray-700">View by Date</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <FieldShell icon={Calendar} colorClass="text-violet-500">
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e)=>setSelectedDate(e.target.value)}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                        />
                      </FieldShell>
                    </div>
                    <button
                      onClick={fetchLogByDate}
                      className="sm:w-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150"
                    >
                      <Calendar size={16} />
                      <span className="hidden sm:inline">View Log</span>
                      <span className="sm:hidden">View</span>
                    </button>
                  </div>
                </div>
              </div>

              {selectedBalance && userManagement && (
                <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-indigo-900">Logged-in User</p>
                      <p className="text-sm text-indigo-800 mt-1">{getUserDisplayName(userManagement)}</p>
                      <p className="text-xs text-indigo-700 mt-1">
                        Initials: <span className="font-semibold">{getUserInitials(userManagement)}</span> •
                        E-sign available only for internal operational users.
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-indigo-800">
                      <User size={16} />
                      <span>{userManagement.email}</span>
                    </div>
                  </div>
                </div>
              )}

              {isResumedPending && !isVerified && (
                <div className="mt-6 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm">
                  <AlertTriangle size={20} className="text-amber-500 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium text-amber-800">
                      Resumed pending verification for Balance{' '}
                      {resumedMeta?.balanceId || selectedBalance?.balance_id || '-'} for {todayYMD()}
                    </p>
                    <p className="text-amber-700 mt-1">
                      Started at {resumedMeta?.timeLabel || 'earlier today'}. Please review all checklist items and
                      weight checks carefully before secondary verification.
                    </p>
                  </div>
                </div>
              )}

              {selectedBalance && !loading && (
                <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-blue-900">Industrial Gateway - Live Balance</h3>
                      <p className="text-xs text-blue-700 mt-1">
                        Optional hardware/simulator read for daily verification. Manual entry remains available below.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={fetchGatewayLive}
                        disabled={gatewayLive.loading}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
                      >
                        <RefreshCw size={16} className={gatewayLive.loading?'animate-spin':''} />
                        {gatewayLive.loading?'Reading...':'Read Live Weight'}
                      </button>

                      <button
                        type="button"
                        onClick={zeroBalanceOnGateway}
                        disabled={zeroingGateway}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-sm font-medium disabled:opacity-60"
                        title="For simulator/testing now. Later this can map to a true tare/zero command."
                      >
                        {zeroingGateway?'Setting Zero...':'Set Zero'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Live Weight</div>
                      <div className="text-lg font-semibold text-gray-900">
                        {gatewayLive.weight !== '' && gatewayLive.weight !== null
                          ? `${asFixed(gatewayLive.weight,leastCountDigits || 3)} kg`
                          : '-'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Stable</div>
                      <div className={`text-lg font-semibold ${isGatewayStable(gatewayLive.stable)?'text-green-600':'text-amber-600'}`}>
                        {isGatewayStable(gatewayLive.stable)?'Yes':'No'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Gateway Status</div>
                      <div className="text-lg font-semibold text-gray-900">
                        {gatewayLive.status}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-600">
                    Tip: click <span className="font-semibold">Set Zero</span> before starting if you want the simulator to show {asFixed(0,leastCountDigits || 3)} kg.
                  </div>

                  {gatewayLive.error && (
                    <p className="mt-3 text-sm text-red-600">{gatewayLive.error}</p>
                  )}
                </div>
              )}

              {loading && (
                <div className="mt-8 flex justify-center">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 rounded-lg">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    <span>Loading...</span>
                  </div>
                </div>
              )}

              {selectedBalance && !loading && (
                <>
                  <div className="mt-8">
                    <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <ClipboardList size={20} className="text-blue-600" />
                      Pre-Verification Checklist
                    </h2>

                    <div className="block sm:hidden space-y-3">
                      {checklist.map((item,index)=>(
                        <div key={index} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                          <div className="text-sm font-medium text-gray-900 mb-2">
                            {index+1}. {item.checkpoint}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs text-gray-500 mb-1">Status</label>
                              <select
                                value={item.status}
                                onChange={(e)=>updateChecklist(index,'status',e.target.value)}
                                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                              >
                                <option value="">Select</option>
                                <option value="OK">OK</option>
                                <option value="Not OK">Not OK</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs text-gray-500 mb-1">Initials</label>
                              <input
                                type="text"
                                value={item.initials}
                                readOnly
                                className="w-full px-2 py-1.5 text-sm bg-gray-100 border border-gray-300 rounded uppercase"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-xs text-gray-500 mb-1">Remarks</label>
                              <input
                                type="text"
                                value={item.remarks}
                                onChange={(e)=>updateChecklist(index,'remarks',e.target.value)}
                                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                placeholder="Optional remarks"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-gray-50">
                            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Sr. No.</th>
                            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Checkpoint</th>
                            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">OK/Not OK</th>
                            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Remarks</th>
                            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Initials</th>
                          </tr>
                        </thead>
                        <tbody>
                          {checklist.map((item,index)=>(
                            <tr key={index} className="hover:bg-gray-50 transition-colors">
                              <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">{index+1}</td>
                              <td className="border border-gray-200 px-4 py-3 text-sm text-gray-900">{item.checkpoint}</td>
                              <td className="border border-gray-200 px-4 py-3">
                                <select
                                  value={item.status}
                                  onChange={(e)=>updateChecklist(index,'status',e.target.value)}
                                  className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                >
                                  <option value="">Select</option>
                                  <option value="OK">OK</option>
                                  <option value="Not OK">Not OK</option>
                                </select>
                              </td>
                              <td className="border border-gray-200 px-4 py-3">
                                <input
                                  type="text"
                                  value={item.remarks}
                                  onChange={(e)=>updateChecklist(index,'remarks',e.target.value)}
                                  className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                  placeholder="Remarks"
                                />
                              </td>
                              <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600 uppercase">{item.initials}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="mt-8">
                    <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <Weight size={20} className="text-blue-600" />
                      Weight Verification Checks
                    </h2>

                    <div className="space-y-6">
                      {verificationLevels.map((level,index)=>{
                        const min=asNum(level.min_operating_range,0);
                        const max=asNum(level.max_operating_range,0);
                        const total=asNum(level.selectedTotal,0);
                        const totalOK=total>=min && total<=max;

                        return (
                          <div key={index} className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-3 border-b border-gray-200">
                              <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                                <Weight size={18} className="text-blue-600" />
                                Level {index+1}: Standard Weight {asFixed(level.standard_weight,leastCountDigits)} kg
                              </h3>
                            </div>

                            <div className="p-4 sm:p-5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                <div className="sm:col-span-2 lg:col-span-1">
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Weight Boxes (multiple)
                                  </label>
                                  <FieldShell icon={Scale} colorClass="text-green-600">
                                    <select
                                      multiple
                                      value={level.selectedBoxIds || []}
                                      onChange={(e)=>handleSelectBoxes(index,e)}
                                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                      size={4}
                                    >
                                      {boxes.map((b)=>(
                                        <option key={b.id} value={b.id}>
                                          {b.code}
                                        </option>
                                      ))}
                                    </select>
                                  </FieldShell>
                                  <p className="mt-1 text-xs text-gray-500">
                                    Selected: {(level.selectedBoxIds || []).map((id)=>boxesById[id]?.code).join(', ') || 'None'}
                                  </p>
                                </div>

                                <div className="sm:col-span-2 lg:col-span-1">
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Standard Weights
                                  </label>
                                  <FieldShell icon={Sigma} colorClass="text-amber-600">
                                    <select
                                      multiple
                                      value={level.selectedWeights || []}
                                      onChange={(e)=>handleSelectWeights(index,e)}
                                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                      size={4}
                                    >
                                      {(level.availableWeights || []).map((w)=>(
                                        <option key={w.id || w.standard_weight_id} value={w.standard_weight_id}>
                                          {w.standard_weight_id} - {Number(w.capacity).toFixed(leastCountDigits)} {w.uom}
                                        </option>
                                      ))}
                                    </select>
                                  </FieldShell>
                                  <p className="mt-1 text-xs">
                                    <span className="text-gray-500">Total: </span>
                                    <span className={totalOK?'text-green-600 font-medium':'text-red-600 font-medium'}>
                                      {asFixed(level.selectedTotal,leastCountDigits)} {level.availableWeights?.[0]?.uom || 'Kg'}
                                    </span>
                                    <span className="text-gray-500 ml-1">
                                      (Range: {asFixed(min,leastCountDigits)} - {asFixed(max,leastCountDigits)})
                                    </span>
                                  </p>
                                  {!totalOK && (
                                    <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                                      <AlertTriangle size={12} />
                                      Adjust weights to fit range
                                    </p>
                                  )}
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Min Range (kg)
                                  </label>
                                  <input
                                    type="number"
                                    value={asFixed(level.min_operating_range,leastCountDigits)}
                                    readOnly
                                    className="w-full px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm"
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Max Range (kg)
                                  </label>
                                  <input
                                    type="number"
                                    value={asFixed(level.max_operating_range,leastCountDigits)}
                                    readOnly
                                    className="w-full px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm"
                                  />
                                </div>

                                <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Captured Weight (kg)
                                  </label>

                                  <div className="flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="number"
                                      step={stepFromDigits(leastCountDigits)}
                                      value={level.capturedWeight || ''}
                                      onChange={(e)=>updateLevel(index,'capturedWeight',e.target.value)}
                                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                    />

                                    <button
                                      type="button"
                                      onClick={()=>captureFromGateway(index)}
                                      disabled={capturingIndex===index}
                                      className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap disabled:opacity-60"
                                    >
                                      {capturingIndex===index?'Capturing...':'Capture'}
                                    </button>
                                  </div>

                                  <p className="mt-1 text-xs text-gray-500">
                                    Manual entry is allowed, or use Capture to pull the live value from gateway.
                                  </p>

                                  {level.captureSource && (
                                    <div className="mt-2">
                                      <span className={sourceBadgeClass(level.captureSource)}>
                                        Source: {level.captureSource}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Result
                                  </label>
                                  <div className={`px-3 py-2 rounded-lg text-sm font-medium text-center ${
                                    level.result==='Pass'
                                      ? 'bg-green-100 text-green-800 border border-green-200'
                                      : level.result==='Fail'
                                        ? 'bg-red-100 text-red-800 border border-red-200'
                                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                                  }`}>
                                    {level.result || 'Pending'}
                                  </div>
                                </div>

                                <div className="sm:col-span-2 lg:col-span-1">
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Remarks
                                  </label>
                                  <input
                                    type="text"
                                    value={level.remarks || ''}
                                    onChange={(e)=>updateLevel(index,'remarks',e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                    placeholder="Optional remarks"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-6 flex flex-wrap gap-3">
                      <button
                        onClick={openPerformedESign}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                      >
                        <Save size={18} />
                        Save Verification
                      </button>

                      <button
                        onClick={clearForm}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                      >
                        <Trash2 size={18} />
                        Clear Form
                      </button>
                    </div>
                  </div>
                </>
              )}

              {isSaved && (
                <div className="mt-8 pt-6 border-t border-gray-200">
                  <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4">Secondary Verification</h2>

                  <div className="max-w-2xl rounded-xl border border-blue-200 bg-blue-50 p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-blue-900">Checked By</p>
                        <p className="text-sm text-blue-800 mt-1">
                          {getUserDisplayName(userManagement) || 'Logged-in user'}
                        </p>
                        <p className="text-xs text-blue-700 mt-1">
                          Secondary verification uses a separate GMP e-sign confirmation.
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-blue-900">
                        <User size={16} />
                        <span>{userManagement?.email || '-'}</span>
                      </div>
                    </div>
                  </div>

                  {logData?.performed_by_name && (
                    <div className="mt-4">
                      <SignatureCard
                        title="Performed By E-Sign"
                        icon={FileSignature}
                        tone="emerald"
                        data={{
                          name:logData?.performed_by_name,
                          initials:logData?.performed_by_initials,
                          email:logData?.performed_by_email,
                          reason:logData?.performed_sign_reason,
                          signedAt:logData?.performed_signed_at
                        }}
                      />
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={openVerifiedESign}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                    >
                      <CheckCircle size={18} />
                      Complete Verification
                    </button>

                    <button
                      onClick={deleteLog}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                    >
                      <Trash2 size={18} />
                      Delete Log
                    </button>
                  </div>
                </div>
              )}

              {showLogbook && logData && (
                <div className="mt-8 pt-6 border-t border-gray-200">
                  <div className="flex justify-end mb-4">
                    <button
                      onClick={exportToPdf}
                      disabled={exporting}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <FileDown size={18} />
                      {exporting?'Generating PDF...':'Export to PDF'}
                    </button>
                  </div>

                  <div ref={logbookRef} className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-gray-200">
                      <div className="space-y-2">
                        <p className="text-sm"><span className="font-semibold text-gray-700">Balance ID:</span> {selectedBalance?.balance_id}</p>
                        <p className="text-sm"><span className="font-semibold text-gray-700">Area:</span> {areaNames[selectedArea] || selectedArea}</p>
                        <p className="text-sm"><span className="font-semibold text-gray-700">Date:</span> {logData.date}</p>
                      </div>
                      <div className="sm:text-right space-y-2">
                        <p className="text-sm"><span className="font-semibold text-gray-700">Model:</span> {selectedBalance?.model}</p>
                        <p className="text-sm"><span className="font-semibold text-gray-700">Capacity:</span> {selectedBalance?.capacity} kg</p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <h3 className="text-base font-semibold text-gray-900 mb-3">Checklist</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="border border-gray-200 px-3 py-2 text-left">Sr. No.</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Checkpoint</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Status</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Remarks</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Initials</th>
                            </tr>
                          </thead>
                          <tbody>
                            {checklist.map((item,index)=>(
                              <tr key={index} className="hover:bg-gray-50">
                                <td className="border border-gray-200 px-3 py-2">{index+1}</td>
                                <td className="border border-gray-200 px-3 py-2">{item.checkpoint}</td>
                                <td className="border border-gray-200 px-3 py-2">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                    item.status==='OK'?'bg-green-100 text-green-800':
                                    item.status==='Not OK'?'bg-red-100 text-red-800':'bg-gray-100 text-gray-800'
                                  }`}>
                                    {item.status || 'N/A'}
                                  </span>
                                </td>
                                <td className="border border-gray-200 px-3 py-2">{item.remarks || '-'}</td>
                                <td className="border border-gray-200 px-3 py-2 uppercase">{item.initials || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="mt-6">
                      <h3 className="text-base font-semibold text-gray-900 mb-3">Weight Verification Results</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="border border-gray-200 px-3 py-2 text-left">Sr.</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Std Weight (kg)</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Weight Box</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Weights Used</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Captured (kg)</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Source</th>
                              <th className="border border-gray-200 px-3 py-2 text-left">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {verificationLevels.map((lvl,idx)=>{
                              const boxCodes=(lvl.selectedBoxIds || []).map((id)=>boxesById[id]?.code || 'N/A').join(', ');
                              const swDesc=(lvl.selectedWeights || [])
                                .map((code)=>{
                                  const found=(lvl.availableWeights || []).find((w)=>w.standard_weight_id===code);
                                  return found?`${found.standard_weight_id} (${asFixed(found.capacity,leastCountDigits)} ${found.uom})`:code;
                                })
                                .join(', ');
                              return (
                                <tr key={idx} className="hover:bg-gray-50">
                                  <td className="border border-gray-200 px-3 py-2">{idx+1}</td>
                                  <td className="border border-gray-200 px-3 py-2">{asFixed(lvl.standard_weight,leastCountDigits)}</td>
                                  <td className="border border-gray-200 px-3 py-2">{boxCodes || 'N/A'}</td>
                                  <td className="border border-gray-200 px-3 py-2">{swDesc || 'N/A'}</td>
                                  <td className="border border-gray-200 px-3 py-2">{lvl.capturedWeight?asFixed(lvl.capturedWeight,leastCountDigits):'-'}</td>
                                  <td className="border border-gray-200 px-3 py-2">
                                    {lvl.captureSource ? (
                                      <span className={sourceBadgeClass(lvl.captureSource)}>
                                        {lvl.captureSource}
                                      </span>
                                    ):'-'}
                                  </td>
                                  <td className="border border-gray-200 px-3 py-2">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                      lvl.result==='Pass'?'bg-green-100 text-green-800':
                                      lvl.result==='Fail'?'bg-red-100 text-red-800':'bg-gray-100 text-gray-800'
                                    }`}>
                                      {lvl.result || 'N/A'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-gray-200">
                      <SignatureCard
                        title="Done By E-Sign"
                        icon={FileSignature}
                        tone="emerald"
                        data={{
                          name:logData?.performed_by_name,
                          initials:logData?.performed_by_initials,
                          email:logData?.performed_by_email,
                          reason:logData?.performed_sign_reason,
                          signedAt:logData?.performed_signed_at
                        }}
                      />

                      <SignatureCard
                        title="Verified By E-Sign"
                        icon={BadgeCheck}
                        tone="blue"
                        data={{
                          name:logData?.verified_by_name,
                          initials:logData?.verified_by_initials,
                          email:logData?.verified_by_email,
                          reason:logData?.verified_sign_reason,
                          signedAt:logData?.verified_signed_at
                        }}
                      />
                    </div>

                    <p className="text-xs text-gray-500 text-center mt-4">Confidential - For Internal Use Only</p>
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-600 flex items-center gap-2">
                    <AlertTriangle size={16} />
                    {errorMessage}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
};

export default DailyVerificationLog;