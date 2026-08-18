import React,{useState,useEffect,useRef}from 'react';
import {Auth}from '@supabase/auth-ui-react';
import {ThemeSupa}from '@supabase/auth-ui-shared';
import {
  Loader2,
  Calendar,
  Scale,
  ArrowLeft,
  Printer,
  Building2,
  GitBranch,
  Layers,
  MapPin,
  Weight,
  AlertTriangle,
  CheckCircle,
  User,
  ShieldCheck,
  Ban,
  Archive,
  FileDown,
  ClipboardList,
  Gauge,
  Ruler,
  Activity,
  Percent,
  Info,
  X,
  RefreshCw,
  FileSignature,
  BadgeCheck,
  Mail,
  Clock3
}from 'lucide-react';
import toast from 'react-hot-toast';
import {ErrorBoundary}from 'react-error-boundary';
import {useReactToPrint}from 'react-to-print';
import html2pdf from 'html2pdf.js';
import {useNavigate}from 'react-router-dom';

import {supabase}from '../../../../utils/supabaseClient';

import EccentricityTest from './EccentricityTest';
import LinearityTest from './LinearityTest';
import RepeatabilityUncertaintyTest from './RepeatabilityUncertaintyTest';
import VerificationSubmission from './VerificationSubmission';
import CompleteLearningStepButton from "../../../pro/CompleteLearningStepButton";

const COMPANY_NAME='DigitizerX';
const logoSrc=new URL('../../../../assets/logo.png',import.meta.url).href;
const GATEWAY_URL=import.meta.env.VITE_GATEWAY_URL || 'http://localhost:5132';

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

const FieldShell=({icon:Icon,colorClass='text-blue-600',children})=>(
  <div className="relative">
    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
      <Icon className={`h-5 w-5 ${colorClass}`} aria-hidden="true" />
    </div>
    <div className="pl-10">{children}</div>
  </div>
);

const statusBadge=(status)=>{
  const baseClasses='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium';
  if(status==='Active'){
    return `${baseClasses} bg-green-100 text-green-800 border border-green-200`;
  }
  if(status==='Out of Service'){
    return `${baseClasses} bg-red-100 text-red-800 border border-red-200`;
  }
  if(status==='Retired'){
    return `${baseClasses} bg-gray-100 text-gray-800 border border-gray-200`;
  }
  return `${baseClasses} bg-slate-100 text-slate-800 border border-slate-200`;
};

const getUserDisplayName=(u)=>{
  if(!u)return '';
  return `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || '';
};

const getUserInitials=(u)=>{
  const first=`${u?.first_name || ''}`.trim();
  const last=`${u?.last_name || ''}`.trim();

  if(first && last)return `${first[0]}${last[0]}`.toUpperCase();
  if(first)return first.slice(0,2).toUpperCase();
  if(last)return last.slice(0,2).toUpperCase();

  const email=`${u?.email || ''}`.trim();
  if(email)return email.slice(0,2).toUpperCase();

  return 'NA';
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

const formatDateTime=(iso)=>{
  if(!iso)return '-';
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return '-';
  return d.toLocaleString();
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

const formatNum=(v,digits=3)=>{
  const n=Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : 'N/A';
};

const InstructionModal=({open,onClose})=>{
  if(!open)return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 py-6">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-blue-700 to-blue-800 text-white">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold">Monthly Calibration Instructions</h2>
            <p className="text-sm text-blue-100 mt-1">
              Read this before starting monthly calibration or using the industrial gateway capture.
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
              This screen is used to perform monthly calibration for a weighing balance. The workflow covers
              Eccentricity, Linearity, Repeatability, and Uncertainty checks. Readings may be entered manually
              or captured using the DigitizerX Industrial Gateway.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Recommended process</h3>
              <div className="space-y-2 text-sm text-gray-700">
                <p>1. Select Plant, Subplant, Department, Area, Balance, and Weightbox(es).</p>
                <p>2. Confirm the correct balance and calibration master are loaded.</p>
                <p>3. Complete Eccentricity test with selected standard weights.</p>
                <p>4. Complete Linearity test at 0%, 25%, 50%, 75%, and 100% points.</p>
                <p>5. Complete Repeatability and Uncertainty calculation.</p>
                <p>6. Save calibration with GMP e-sign confirmation.</p>
                <p>7. Secondary verifier reviews and verifies with separate GMP e-sign.</p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Gateway usage</h3>
              <div className="space-y-2 text-sm text-gray-700">
                <p>• <span className="font-medium">Read Live Weight</span> reads the current simulator/gateway value.</p>
                <p>• <span className="font-medium">Set Zero</span> resets gateway simulator weight to zero.</p>
                <p>• <span className="font-medium">Use Gateway</span> inside a test screen applies the current live value to the selected reading field.</p>
                <p>• Gateway-applied values are tagged as <span className="font-medium">Gateway</span>.</p>
                <p>• Manually typed values are tagged as <span className="font-medium">Manual</span>.</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-semibold text-amber-900 mb-2">GMP notes</h3>
            <div className="space-y-2 text-sm text-amber-800">
              <p>• Monthly calibration must be completed before the balance is released for use.</p>
              <p>• Save and Verify actions require separate GMP e-sign confirmations.</p>
              <p>• For the current public-user flow, the logged-in user may verify the same calibration.</p>
              <p>• PDF export will display performer and verifier signature details from stored DB fields.</p>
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
          ? 'Monthly calibration performed'
          : 'Monthly calibration reviewed and verified'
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
                {mode==='performed' ? 'GMP E-Sign Confirmation - Save Calibration' : 'GMP E-Sign Confirmation - Verify Calibration'}
              </h2>
              <p className="text-sm text-white/90 mt-1">Confirm identity before completing this action.</p>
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

const MonthlyCalibrationProcess=()=>{
  const navigate=useNavigate();

  const [session,setSession]=useState(null);
  const [userManagement,setUserManagement]=useState(null);
  const [availableUsers,setAvailableUsers]=useState([]);
  const [checkingSession,setCheckingSession]=useState(true);

  const [plants,setPlants]=useState([]);
  const [subplants,setSubplants]=useState([]);
  const [departments,setDepartments]=useState([]);
  const [areas,setAreas]=useState([]);
  const [areaNames,setAreaNames]=useState({});
  const [balances,setBalances]=useState([]);
  const [weightboxes,setWeightboxes]=useState([]);
  const [standardWeights,setStandardWeights]=useState([]);

  const [selectedPlant,setSelectedPlant]=useState('');
  const [selectedSubplant,setSelectedSubplant]=useState('');
  const [selectedDepartment,setSelectedDepartment]=useState('');
  const [selectedArea,setSelectedArea]=useState('');
  const [selectedBalance,setSelectedBalance]=useState(null);
  const [selectedWeightboxes,setSelectedWeightboxes]=useState([]);

  const [calibrationMaster,setCalibrationMaster]=useState(null);

  const [leastCountDigits,setLeastCountDigits]=useState(3);
  const [isSaved,setIsSaved]=useState(false);
  const [isVerified,setIsVerified]=useState(false);
  const [verifierUserId,setVerifierUserId]=useState('');
  const [showLogbook,setShowLogbook]=useState(false);
  const [errorMessage,setErrorMessage]=useState('');
  const [loading,setLoading]=useState(false);
  const [currentStage,setCurrentStage]=useState('eccentricity');

  const [logId,setLogId]=useState(null);
  const [selectedDate,setSelectedDate]=useState(new Date().toISOString().split('T')[0]);
  const [logData,setLogData]=useState(null);
  const logbookRef=useRef(null);
  const [standardWeightsForLog,setStandardWeightsForLog]=useState([]);

  const [showInstructions,setShowInstructions]=useState(false);
  const [showPerformedESign,setShowPerformedESign]=useState(false);
  const [showVerifiedESign,setShowVerifiedESign]=useState(false);
  const [signSubmitting,setSignSubmitting]=useState(false);

  const [gatewayLive,setGatewayLive]=useState({
    weight:'',
    stable:0,
    status:0,
    loading:false,
    error:''
  });
  const [zeroingGateway,setZeroingGateway]=useState(false);

  const [eccentricityTest,setEccentricityTest]=useState({
    positions:[
      {name:'Center',observed:'',min:'',max:'',result:'',captureSource:''},
      {name:'Front Left',observed:'',min:'',max:'',result:'',captureSource:''},
      {name:'Front Right',observed:'',min:'',max:'',result:'',captureSource:''},
      {name:'Back Left',observed:'',min:'',max:'',result:'',captureSource:''},
      {name:'Back Right',observed:'',min:'',max:'',result:'',captureSource:''}
    ],
    standardIds:[],
    standard:'',
    validationMessage:'',
    overallResult:'',
    criteria:'All positions must be within ±0.1% of standard weight'
  });

  const [linearityTest,setLinearityTest]=useState({
    points:[
      {weight:'0%',standardIds:[],standard:'0',observed:'',min:'0',max:'0',result:'',validationMessage:'',captureSource:''},
      {weight:'25%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
      {weight:'50%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
      {weight:'75%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
      {weight:'100%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''}
    ],
    overallResult:'',
    criteria:'All points must be within ±0.1% of standard weight'
  });

  const [repeatabilityTest,setRepeatabilityTest]=useState({
    trials:Array(10).fill().map((_,i)=>({trial:i+1,observed:'',standard:'',result:'',captureSource:''})),
    standardIds:[],
    standard:'',
    validationMessage:'',
    mean:'',
    standardDeviation:'',
    rsd:'',
    overallResult:'',
    criteria:'RSD must be ≤0.05%'
  });

  const [uncertaintyTest,setUncertaintyTest]=useState({
    value:'',
    result:'',
    criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
  });

  useEffect(()=>{
    const testConnection=async()=>{
      const {error}=await supabase.from('plant_master').select('id,description').limit(1);
      if(error){
        setErrorMessage(`Connection failed: ${error.message}`);
      }
    };

    const fetchData=async(currentUser)=>{
      setLoading(true);
      try{
        const {data:plantData}=await supabase
          .from('plant_master')
          .select('id,description')
          .eq('status','Active');
        setPlants(plantData || []);

        const {data:wbmData}=await supabase
          .from('weighing_balance_master')
          .select('id,balance_id,description,balance_type,capacity,model,status,least_count_digits,area_uid')
          .eq('status','Active');
        setBalances(wbmData || []);

        const {data:areaData}=await supabase
          .from('area_master')
          .select('id,area_name')
          .eq('status','Active');
        const map=(areaData || []).reduce((acc,a)=>({...acc,[a.id]:a.area_name}),{});
        setAreaNames(map);

        const baseUsers=supabase
          .from('user_management')
          .select('id,email,first_name,last_name,role,status,role_array,roles')
          .eq('status','Active');
        const query=currentUser?.id ? baseUsers.neq('id',currentUser.id) : baseUsers;
        const {data:users}=await query;
        setAvailableUsers(users || []);
      }catch{
        setErrorMessage('Failed to load data. Check console for details.');
      }finally{
        setLoading(false);
      }
    };

    const fetchInitialData=async()=>{
      setCheckingSession(true);
      await testConnection();
      try{
        const {data:{session}}=await supabase.auth.getSession();
        setSession(session);
        if(session?.user?.id){
          const {data:userData,error}=await supabase
            .from('user_management')
            .select('id,first_name,last_name,email,auth_uid,role,status,role_array,roles')
            .eq('auth_uid',session.user.id)
            .single();

          if(error){
            setErrorMessage(`User not found in user_management for auth_uid ${session.user.id}. Please contact admin to register your account.`);
          }else{
            setUserManagement(userData);
            await fetchData(userData);
          }
        }
      }catch{
        setErrorMessage('Failed to load initial data. Check console for details.');
      }finally{
        setCheckingSession(false);
      }
    };

    fetchInitialData();

    const {data:authListener}=supabase.auth.onAuthStateChange((event,session)=>{
      setSession(session);
      if(session?.user?.id){
        supabase
          .from('user_management')
          .select('id,first_name,last_name,email,auth_uid,role,status,role_array,roles')
          .eq('auth_uid',session.user.id)
          .single()
          .then(async({data,error})=>{
            if(error){
              setErrorMessage(`User not found in user_management for auth_uid ${session.user.id}. Please contact admin to register your account.`);
            }else{
              setUserManagement(data);
              const baseUsers=supabase
                .from('user_management')
                .select('id,email,first_name,last_name,role,status,role_array,roles')
                .eq('status','Active');
              const query=data?.id ? baseUsers.neq('id',data.id) : baseUsers;
              const {data:users}=await query;
              setAvailableUsers(users || []);
            }
          });
      }else{
        setUserManagement(null);
      }
    });

    return()=>{
      authListener.subscription.unsubscribe();
    };
  },[]);

  const fetchSubplants=async(plantId)=>{
    if(!plantId)return;
    try{
      const {data}=await supabase
        .from('subplant_master')
        .select('id,subplant_name')
        .eq('plant_uid',plantId)
        .eq('status','Active');
      setSubplants(data || []);
      setSelectedSubplant('');
      setDepartments([]);
      setAreas([]);
      setBalances([]);
      setWeightboxes([]);
      setSelectedWeightboxes([]);
      setStandardWeights([]);
      setCalibrationMaster(null);
      setSelectedBalance(null);
    }catch{
      setErrorMessage('Failed to fetch subplants.');
    }
  };

  const fetchDepartments=async(subplantId)=>{
    if(!subplantId)return;
    try{
      const {data}=await supabase
        .from('department_master')
        .select('id,department_name')
        .eq('subplant_uid',subplantId)
        .eq('status','Active');
      setDepartments(data || []);
      setSelectedDepartment('');
      setAreas([]);
      setBalances([]);
      setWeightboxes([]);
      setSelectedWeightboxes([]);
      setStandardWeights([]);
      setCalibrationMaster(null);
      setSelectedBalance(null);
    }catch{
      setErrorMessage('Failed to fetch departments.');
    }
  };

  const fetchAreas=async(departmentId)=>{
    if(!departmentId)return;
    try{
      const {data}=await supabase
        .from('area_master')
        .select('id,area_name')
        .eq('department_uid',departmentId)
        .eq('status','Active');
      setAreas(data || []);
      setSelectedArea('');
      setBalances([]);
      setWeightboxes([]);
      setSelectedWeightboxes([]);
      setStandardWeights([]);
      setCalibrationMaster(null);
      setSelectedBalance(null);
    }catch{
      setErrorMessage('Failed to fetch areas.');
    }
  };

  const fetchBalances=async(areaId)=>{
    if(!areaId)return;
    try{
      const {data}=await supabase
        .from('weighing_balance_master')
        .select('id,balance_id,description,balance_type,capacity,model,status,least_count_digits,area_uid')
        .eq('area_uid',areaId)
        .eq('status','Active');
      setBalances(data || []);
      setSelectedBalance(null);
      setCalibrationMaster(null);
      setLeastCountDigits(3);
      if((data || []).length===0){
        setWeightboxes([]);
        setSelectedWeightboxes([]);
        setStandardWeights([]);
      }
    }catch{
      setErrorMessage('Failed to fetch balances.');
    }
  };

  const fetchWeightboxes=async(areaId)=>{
    if(!areaId)return;
    try{
      const {data}=await supabase
        .from('weightbox_master')
        .select('id,weightbox_id,weightbox_type')
        .eq('area_uid',areaId)
        .eq('status','Active');
      setWeightboxes(data || []);
      setSelectedWeightboxes([]);
      setStandardWeights([]);
    }catch{
      setErrorMessage('Failed to fetch weightboxes.');
    }
  };

  const fetchStandardWeights=async(weightboxIds)=>{
    if(!weightboxIds || !weightboxIds.length){
      setStandardWeights([]);
      return;
    }
    try{
      const {data}=await supabase
        .from('standard_weight_master')
        .select('id,standard_weight_id,capacity,weightbox_uid')
        .in('weightbox_uid',weightboxIds)
        .eq('status','Active')
        .order('capacity',{ascending:true});
      setStandardWeights(data || []);
    }catch{
      setErrorMessage('Failed to fetch standard weights.');
    }
  };

  const initializeCalibrationTests=()=>{
    setEccentricityTest({
      positions:[
        {name:'Center',observed:'',min:'',max:'',result:'',captureSource:''},
        {name:'Front Left',observed:'',min:'',max:'',result:'',captureSource:''},
        {name:'Front Right',observed:'',min:'',max:'',result:'',captureSource:''},
        {name:'Back Left',observed:'',min:'',max:'',result:'',captureSource:''},
        {name:'Back Right',observed:'',min:'',max:'',result:'',captureSource:''}
      ],
      standardIds:[],
      standard:'',
      validationMessage:'',
      overallResult:'',
      criteria:'All positions must be within ±0.1% of standard weight'
    });

    setLinearityTest({
      points:[
        {weight:'0%',standardIds:[],standard:'0',observed:'',min:'0',max:'0',result:'',validationMessage:'',captureSource:''},
        {weight:'25%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
        {weight:'50%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
        {weight:'75%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''},
        {weight:'100%',standardIds:[],standard:'',observed:'',min:'',max:'',result:'',validationMessage:'',captureSource:''}
      ],
      overallResult:'',
      criteria:'All points must be within ±0.1% of standard weight'
    });

    setRepeatabilityTest({
      trials:Array(10).fill().map((_,i)=>({trial:i+1,observed:'',standard:'',result:'',captureSource:''})),
      standardIds:[],
      standard:'',
      validationMessage:'',
      mean:'',
      standardDeviation:'',
      rsd:'',
      overallResult:'',
      criteria:'RSD must be ≤0.05%'
    });

    setUncertaintyTest({
      value:'',
      result:'',
      criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
    });
  };

  const autoResumePendingMonthly=async(calibrationId)=>{
    try{
      const now=new Date();
      const startOfMonth=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1,0,0,0,0));
      const endOfMonth=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,0,23,59,59,999));

      const {data,error}=await supabase
        .from('balance_monthly_calibration_log')
        .select('id,created_at,verification_status,performed_by_name,performed_by_initials,performed_by_email,performed_sign_reason,performed_signed_at')
        .eq('balance_calibration_id',calibrationId)
        .eq('verification_status','pending')
        .gte('created_at',startOfMonth.toISOString())
        .lte('created_at',endOfMonth.toISOString())
        .order('created_at',{ascending:false})
        .limit(1);

      if(error)return;

      if(data && data.length){
        const pending=data[0];
        setLogId(pending.id);
        setIsSaved(true);
        setIsVerified(false);
        setShowLogbook(false);
        setLogData(pending);
        if(pending.created_at){
          setSelectedDate(pending.created_at.split('T')[0]);
        }
        setCurrentStage('verification');
        toast.success('Pending monthly calibration found for this month. Proceed to verification.');
      }
    }catch{}
  };

  const fetchCalibrationMaster=async(balanceId)=>{
    try{
      const {data,error}=await supabase
        .from('balance_monthly_calibration')
        .select('*')
        .eq('balance_uid',balanceId)
        .single();

      if(error || !data){
        setErrorMessage('No calibration master data found for this balance.');
        setCalibrationMaster(null);
        return;
      }

      setCalibrationMaster(data);
      initializeCalibrationTests();
      await autoResumePendingMonthly(data.id);
    }catch{
      setErrorMessage('Failed to fetch calibration master.');
    }
  };

  const handlePlantSelect=(e)=>{
    const v=e.target.value;
    setSelectedPlant(v);
    fetchSubplants(v);
  };

  const handleSubplantSelect=(e)=>{
    const v=e.target.value;
    setSelectedSubplant(v);
    fetchDepartments(v);
  };

  const handleDepartmentSelect=(e)=>{
    const v=e.target.value;
    setSelectedDepartment(v);
    fetchAreas(v);
  };

  const handleAreaSelect=(e)=>{
    const v=e.target.value;
    setSelectedArea(v);
    fetchBalances(v);
    fetchWeightboxes(v);
  };

  const handleBalanceSelect=(e)=>{
    const idFromEvent=e.target.value;
    const balance=balances.find((b)=>String(b.id)===String(idFromEvent)) || null;
    setSelectedBalance(balance);
    setIsSaved(false);
    setIsVerified(false);
    setShowLogbook(false);
    setLogId(null);
    setLogData(null);
    setStandardWeightsForLog([]);
    setSelectedWeightboxes([]);
    setStandardWeights([]);
    if(balance){
      setLeastCountDigits(Number(balance.least_count_digits ?? 3));
      fetchCalibrationMaster(balance.id);
    }
  };

  const handleWeightboxSelect=(e)=>{
    const selectedOptions=Array.from(e.target.selectedOptions,(o)=>o.value);
    setSelectedWeightboxes(selectedOptions);
    fetchStandardWeights(selectedOptions);

    setEccentricityTest((prev)=>({
      ...prev,
      standardIds:[],
      standard:'',
      validationMessage:'',
      positions:(prev.positions || []).map((p)=>({...p,min:'',max:'',result:'',captureSource:''}))
    }));

    setLinearityTest((prev)=>({
      ...prev,
      points:(prev.points || []).map((p,i)=>i===0 ? p : {...p,standardIds:[],standard:'',min:'',max:'',validationMessage:'',result:'',captureSource:''})
    }));

    setRepeatabilityTest((prev)=>({
      ...prev,
      standardIds:[],
      standard:'',
      validationMessage:'',
      mean:'',
      standardDeviation:'',
      rsd:'',
      overallResult:'',
      trials:(prev.trials || []).map((t)=>({...t,standard:'',result:'',captureSource:'',observed:''}))
    }));

    setUncertaintyTest((prev)=>({...prev,value:'',result:''}));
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
      toast.success('Live weight read from gateway.');
    }catch(err){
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
        reason:'Monthly calibration set zero',
        equipmentId:selectedBalance.id,
        tagKey:'BALANCE_NET_WEIGHT'
      };

      const res=await fetch(`${GATEWAY_URL}/api/Plc/write`,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });

      const data=await parseGatewayBody(res);

      if(!res.ok){
        throw new Error(data?.error || data?.message || `Set zero failed: ${res.status}`);
      }

      setGatewayLive((prev)=>({...prev,weight:'0',error:''}));
      toast.success('Gateway/simulator set to zero.');
      await fetchGatewayLive();
    }catch(err){
      toast.error(err?.message || 'Failed to set zero on gateway.');
    }finally{
      setZeroingGateway(false);
    }
  };

  const applyGatewayToEccentricity=(index)=>{
    const weight=Number(gatewayLive.weight);
    if(!Number.isFinite(weight)){
      toast.error('Read a valid live gateway weight first.');
      return;
    }

    setEccentricityTest((prev)=>{
      const updated={...prev,positions:[...(prev.positions || [])]};
      const pos={...(updated.positions[index] || {})};

      pos.observed=weight.toFixed(leastCountDigits);
      pos.captureSource='Gateway';

      const min=parseFloat(pos.min);
      const max=parseFloat(pos.max);
      const boundsValid=Number.isFinite(min) && Number.isFinite(max);
      pos.result=boundsValid && weight>=min && weight<=max ? 'Pass' : 'Fail';

      updated.positions[index]=pos;
      updated.overallResult=(updated.positions || []).length>0 && updated.positions.every((p)=>p.result==='Pass') ? 'Pass' : 'Fail';
      return updated;
    });

    toast.success('Gateway value applied to eccentricity point.');
  };

  const applyGatewayToLinearity=(index)=>{
    const weight=Number(gatewayLive.weight);
    if(!Number.isFinite(weight)){
      toast.error('Read a valid live gateway weight first.');
      return;
    }

    setLinearityTest((prev)=>{
      const updated={...prev,points:[...(prev.points || [])]};
      const point={...(updated.points[index] || {})};

      point.observed=weight.toFixed(leastCountDigits);
      point.captureSource='Gateway';

      const min=parseFloat(point.min);
      const max=parseFloat(point.max);
      const boundsValid=Number.isFinite(min) && Number.isFinite(max);
      point.result=boundsValid && weight>=min && weight<=max ? 'Pass' : 'Fail';

      updated.points[index]=point;
      updated.overallResult=updated.points.every((p)=>p.result==='Pass') ? 'Pass' : 'Fail';
      return updated;
    });

    toast.success('Gateway value applied to linearity point.');
  };

  const applyGatewayToRepeatability=(index)=>{
    const weight=Number(gatewayLive.weight);
    if(!Number.isFinite(weight)){
      toast.error('Read a valid live gateway weight first.');
      return;
    }

    setRepeatabilityTest((prev)=>{
      const updated={...prev,trials:[...(prev.trials || [])]};
      const trial={...(updated.trials[index] || {})};

      trial.observed=weight.toFixed(leastCountDigits);
      trial.captureSource='Gateway';

      const standard=parseFloat(prev.standard);
      const min=Number.isFinite(standard) ? standard-(0.001*standard) : NaN;
      const max=Number.isFinite(standard) ? standard+(0.001*standard) : NaN;
      const boundsValid=Number.isFinite(min) && Number.isFinite(max);
      trial.result=boundsValid && weight>=min && weight<=max ? 'Pass' : 'Fail';

      updated.trials[index]=trial;

      if(updated.trials.every((t)=>t.observed!=='' && t.observed!=null)){
        const observations=updated.trials.map((t)=>parseFloat(t.observed));
        const mean=observations.reduce((sum,v)=>sum+v,0)/observations.length;
        const variance=observations.reduce((sum,v)=>sum+Math.pow(v-mean,2),0)/observations.length;
        const stdDev=Math.sqrt(variance);
        const rsd=mean!==0 ? (stdDev/mean)*100 : 0;

        updated.mean=mean.toFixed(leastCountDigits);
        updated.standardDeviation=stdDev.toFixed(leastCountDigits);
        updated.rsd=rsd.toFixed(2);
        updated.overallResult=rsd<=0.05 ? 'Pass' : 'Fail';

        if(mean!==0){
          const uncertaintyValue=(2*stdDev/mean).toFixed(leastCountDigits);
          setUncertaintyTest({
            value:uncertaintyValue,
            result:parseFloat(uncertaintyValue)<=0.001 ? 'Pass' : 'Fail',
            criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
          });
        }
      }

      return updated;
    });

    toast.success('Gateway value applied to repeatability trial.');
  };

  const buildEccentricitySources=()=>(eccentricityTest.positions || []).map((p)=>p.captureSource || '');
  const buildLinearitySources=()=>(linearityTest.points || []).map((p)=>p.captureSource || '');
  const buildRepeatabilitySources=()=>(repeatabilityTest.trials || []).map((t)=>t.captureSource || '');

  const validateBeforeSave=()=>{
    if(!userManagement){
      setErrorMessage('User not found in user_management. Please ensure your account is registered.');
      return false;
    }
    if(!isOperationalUser(userManagement)){
      setErrorMessage('Only internal operational users can sign monthly calibration.');
      toast.error('Only internal operational users can sign monthly calibration.');
      return false;
    }
    if(userManagement?.status!=='Active'){
      setErrorMessage('Only active users can sign monthly calibration.');
      toast.error('Only active users can sign monthly calibration.');
      return false;
    }
    if(!selectedBalance){
      setErrorMessage('Please select a balance.');
      return false;
    }
    if(!selectedWeightboxes.length){
      setErrorMessage('Please select at least one weightbox.');
      return false;
    }

    if(
      eccentricityTest.validationMessage ||
      linearityTest.points.slice(1).some((p)=>p.validationMessage) ||
      repeatabilityTest.validationMessage
    ){
      setErrorMessage('Please resolve all weight selection validation issues.');
      return false;
    }

    if(
      eccentricityTest.overallResult!=='Pass' ||
      linearityTest.overallResult!=='Pass' ||
      repeatabilityTest.overallResult!=='Pass' ||
      uncertaintyTest.result!=='Pass'
    ){
      setErrorMessage('All tests must pass before saving.');
      return false;
    }

    if(
      !eccentricityTest.standardIds.length ||
      linearityTest.points.slice(1).some((p)=>!p.standardIds.length) ||
      !repeatabilityTest.standardIds.length
    ){
      setErrorMessage('Please select standard weights for all tests.');
      return false;
    }

    setErrorMessage('');
    return true;
  };

  const openPerformedESign=()=>{
    if(!validateBeforeSave())return;
    setShowPerformedESign(true);
  };

  const savePrimary=async(esign)=>{
    try{
      const {data:masterData,error:masterError}=await supabase
        .from('balance_monthly_calibration')
        .select('id')
        .eq('balance_uid',selectedBalance.id)
        .single();

      if(masterError || !masterData){
        setErrorMessage('No master calibration data found for this balance.');
        return;
      }

      const balanceCalibrationId=masterData.id;
      const standardWeightUid=eccentricityTest.standardIds[0] || null;
      const primaryWeightboxUid=selectedWeightboxes[0] || null;

      setLoading(true);
      setSignSubmitting(true);

      const payload={
        balance_calibration_id:balanceCalibrationId,
        weightbox_uid:primaryWeightboxUid,
        standard_weight_uid:standardWeightUid,
        p1_center:eccentricityTest.positions[0].observed,
        p2_front_left:eccentricityTest.positions[1].observed,
        p3_front_right:eccentricityTest.positions[2].observed,
        p4_back_left:eccentricityTest.positions[3].observed,
        p5_back_right:eccentricityTest.positions[4].observed,
        ecc_acceptance:eccentricityTest.overallResult==='Pass',
        ecc_standard_weight_id:eccentricityTest.standardIds.join(','),
        ecc_standard:eccentricityTest.standard,
        linearity_0:linearityTest.points[0].observed,
        linearity_25:linearityTest.points[1].observed,
        linearity_50:linearityTest.points[2].observed,
        linearity_75:linearityTest.points[3].observed,
        linearity_100:linearityTest.points[4].observed,
        linearity_acceptance:linearityTest.overallResult==='Pass',
        linearity_25_standard_weight_id:linearityTest.points[1].standardIds.join(','),
        linearity_50_standard_weight_id:linearityTest.points[2].standardIds.join(','),
        linearity_75_standard_weight_id:linearityTest.points[3].standardIds.join(','),
        linearity_100_standard_weight_id:linearityTest.points[4].standardIds.join(','),
        linearity_25_standard:linearityTest.points[1].standard,
        linearity_50_standard:linearityTest.points[2].standard,
        linearity_75_standard:linearityTest.points[3].standard,
        linearity_100_standard:linearityTest.points[4].standard,
        repeatability_1:repeatabilityTest.trials[0]?.observed || null,
        repeatability_2:repeatabilityTest.trials[1]?.observed || null,
        repeatability_3:repeatabilityTest.trials[2]?.observed || null,
        repeatability_4:repeatabilityTest.trials[3]?.observed || null,
        repeatability_5:repeatabilityTest.trials[4]?.observed || null,
        repeatability_6:repeatabilityTest.trials[5]?.observed || null,
        repeatability_7:repeatabilityTest.trials[6]?.observed || null,
        repeatability_8:repeatabilityTest.trials[7]?.observed || null,
        repeatability_9:repeatabilityTest.trials[8]?.observed || null,
        repeatability_10:repeatabilityTest.trials[9]?.observed || null,
        sd_value:repeatabilityTest.standardDeviation,
        mean_value:repeatabilityTest.mean,
        rsd_value:repeatabilityTest.rsd,
        repeatability_standard_weight_id:repeatabilityTest.standardIds.join(','),
        repeatability_standard:repeatabilityTest.standard,
        uncertainty_value:uncertaintyTest.value,
        created_at:new Date().toISOString(),
        updated_at:new Date().toISOString(),
        user_id:userManagement.id,
        verification_status:'pending',
        performed_by_name:esign.name,
        performed_by_initials:esign.initials,
        performed_by_email:esign.email,
        performed_sign_reason:esign.reason,
        performed_signed_at:new Date().toISOString(),
        gateway_live_weight:gatewayLive.weight !== '' ? Number(gatewayLive.weight) : null,
        eccentricity_capture_sources:buildEccentricitySources(),
        linearity_capture_sources:buildLinearitySources(),
        repeatability_capture_sources:buildRepeatabilitySources()
      };

      const {data,error}=await supabase
        .from('balance_monthly_calibration_log')
        .insert(payload)
        .select()
        .single();

      if(error)throw new Error(`Save failed: ${error.message || 'Unknown error'}`);
      if(!data?.id)throw new Error('No ID returned after insert');

      setLogId(data.id);
      setLogData(data);
      setIsSaved(true);
      setCurrentStage('verification');
      setShowPerformedESign(false);
      toast.success('Calibration data saved successfully.');
    }catch(error){
      setErrorMessage(`Failed to save calibration data: ${error.message}`);
      toast.error(`Failed to save calibration data: ${error.message}`);
    }finally{
      setLoading(false);
      setSignSubmitting(false);
    }
  };

  const validateBeforeVerify=()=>{
    if(!userManagement){
      setErrorMessage('User not found in user_management.');
      return false;
    }
    if(!isOperationalUser(userManagement)){
      setErrorMessage('Only internal operational users can verify monthly calibration.');
      toast.error('Only internal operational users can verify monthly calibration.');
      return false;
    }
    if(userManagement?.status!=='Active'){
      setErrorMessage('Only active users can verify monthly calibration.');
      toast.error('Only active users can verify monthly calibration.');
      return false;
    }
    if(!selectedBalance || !calibrationMaster?.id){
      setErrorMessage('Please select a balance and ensure calibration master data is loaded.');
      return false;
    }
    if(!logId){
      setErrorMessage('Save calibration first before verification.');
      return false;
    }

    setVerifierUserId(userManagement.id);
    setErrorMessage('');
    return true;
  };

  const openVerifiedESign=()=>{
    if(!validateBeforeVerify())return;
    setShowVerifiedESign(true);
  };

  const verifySecondary=async(esign)=>{
    setLoading(true);
    setSignSubmitting(true);
    try{
      const {data,error}=await supabase
        .from('balance_monthly_calibration_log')
        .update({
          secondary_verifier_id:userManagement.id,
          verification_status:'verified',
          updated_at:new Date().toISOString(),
          verified_by_name:esign.name,
          verified_by_initials:esign.initials,
          verified_by_email:esign.email,
          verified_sign_reason:esign.reason,
          verified_signed_at:new Date().toISOString()
        })
        .eq('id',logId)
        .select();

      if(error)throw new Error(`Verification failed: ${error.message || 'Unknown error'}`);
      if(data.length===0)throw new Error('No pending calibration found or data already verified.');

      setShowVerifiedESign(false);
      await fetchLogByDate(data[0].id);
      setIsVerified(true);
      setShowLogbook(true);
      toast.success('Monthly Calibration Verified Successfully.');
    }catch(error){
      setErrorMessage(`Failed to verify calibration: ${error.message}`);
      toast.error(`Failed to verify calibration: ${error.message}`);
    }finally{
      setLoading(false);
      setSignSubmitting(false);
    }
  };

  const fetchLogByDate=async(specificLogId=null)=>{
    if(!selectedBalance || !calibrationMaster?.id){
      setErrorMessage('Please select a balance and ensure calibration master data is loaded.');
      return;
    }
    setLoading(true);
    try{
      let query=supabase
        .from('balance_monthly_calibration_log')
        .select(`
          *,
          user:user_id (first_name,last_name,email),
          verifier:secondary_verifier_id (first_name,last_name,email)
        `)
        .eq('balance_calibration_id',calibrationMaster.id);

      const startOfDay=new Date(selectedDate);
      startOfDay.setUTCHours(0,0,0,0);
      const endOfDay=new Date(selectedDate);
      endOfDay.setUTCHours(23,59,59,999);

      if(specificLogId){
        query=query.eq('id',specificLogId);
      }else{
        query=query
          .gte('created_at',startOfDay.toISOString())
          .lte('created_at',endOfDay.toISOString())
          .eq('verification_status','verified');
      }

      const {data,error}=await query.order('created_at',{ascending:false}).limit(1);
      if(error)throw error;

      if(data.length>0){
        const log=data[0];
        setLogData(log);
        setLogId(log.id);

        const eccSources=Array.isArray(log.eccentricity_capture_sources) ? log.eccentricity_capture_sources : [];
        const linSources=Array.isArray(log.linearity_capture_sources) ? log.linearity_capture_sources : [];
        const repSources=Array.isArray(log.repeatability_capture_sources) ? log.repeatability_capture_sources : [];

        const eccStandard=parseFloat(log.ecc_standard || '0');
        const eccTol=0.001*eccStandard;
        const eccMin=(eccStandard-eccTol).toFixed(leastCountDigits);
        const eccMax=(eccStandard+eccTol).toFixed(leastCountDigits);

        setEccentricityTest({
          positions:[
            {name:'Center',observed:log.p1_center || '',min:eccMin,max:eccMax,result:log.ecc_acceptance ? 'Pass' : 'Fail',captureSource:eccSources[0] || ''},
            {name:'Front Left',observed:log.p2_front_left || '',min:eccMin,max:eccMax,result:log.ecc_acceptance ? 'Pass' : 'Fail',captureSource:eccSources[1] || ''},
            {name:'Front Right',observed:log.p3_front_right || '',min:eccMin,max:eccMax,result:log.ecc_acceptance ? 'Pass' : 'Fail',captureSource:eccSources[2] || ''},
            {name:'Back Left',observed:log.p4_back_left || '',min:eccMin,max:eccMax,result:log.ecc_acceptance ? 'Pass' : 'Fail',captureSource:eccSources[3] || ''},
            {name:'Back Right',observed:log.p5_back_right || '',min:eccMin,max:eccMax,result:log.ecc_acceptance ? 'Pass' : 'Fail',captureSource:eccSources[4] || ''}
          ],
          standardIds:log.ecc_standard_weight_id ? log.ecc_standard_weight_id.split(',').filter(Boolean) : [],
          standard:log.ecc_standard || '0',
          validationMessage:'',
          overallResult:log.ecc_acceptance ? 'Pass' : 'Fail',
          criteria:'All positions must be within ±0.1% of standard weight'
        });

        const mkMin=(v)=>v!=='' ? (parseFloat(v)-0.001*parseFloat(v)).toFixed(leastCountDigits) : '';
        const mkMax=(v)=>v!=='' ? (parseFloat(v)+0.001*parseFloat(v)).toFixed(leastCountDigits) : '';

        setLinearityTest({
          points:[
            {weight:'0%',standardIds:[],standard:'0',observed:log.linearity_0 || '',min:'0',max:'0',result:log.linearity_acceptance ? 'Pass' : 'Fail',validationMessage:'',captureSource:linSources[0] || ''},
            {
              weight:'25%',
              standardIds:log.linearity_25_standard_weight_id ? log.linearity_25_standard_weight_id.split(',').filter(Boolean) : [],
              standard:log.linearity_25_standard || '',
              observed:log.linearity_25 || '',
              min:mkMin(log.linearity_25_standard),
              max:mkMax(log.linearity_25_standard),
              result:log.linearity_acceptance ? 'Pass' : 'Fail',
              validationMessage:'',
              captureSource:linSources[1] || ''
            },
            {
              weight:'50%',
              standardIds:log.linearity_50_standard_weight_id ? log.linearity_50_standard_weight_id.split(',').filter(Boolean) : [],
              standard:log.linearity_50_standard || '',
              observed:log.linearity_50 || '',
              min:mkMin(log.linearity_50_standard),
              max:mkMax(log.linearity_50_standard),
              result:log.linearity_acceptance ? 'Pass' : 'Fail',
              validationMessage:'',
              captureSource:linSources[2] || ''
            },
            {
              weight:'75%',
              standardIds:log.linearity_75_standard_weight_id ? log.linearity_75_standard_weight_id.split(',').filter(Boolean) : [],
              standard:log.linearity_75_standard || '',
              observed:log.linearity_75 || '',
              min:mkMin(log.linearity_75_standard),
              max:mkMax(log.linearity_75_standard),
              result:log.linearity_acceptance ? 'Pass' : 'Fail',
              validationMessage:'',
              captureSource:linSources[3] || ''
            },
            {
              weight:'100%',
              standardIds:log.linearity_100_standard_weight_id ? log.linearity_100_standard_weight_id.split(',').filter(Boolean) : [],
              standard:log.linearity_100_standard || '',
              observed:log.linearity_100 || '',
              min:mkMin(log.linearity_100_standard),
              max:mkMax(log.linearity_100_standard),
              result:log.linearity_acceptance ? 'Pass' : 'Fail',
              validationMessage:'',
              captureSource:linSources[4] || ''
            }
          ],
          overallResult:log.linearity_acceptance ? 'Pass' : 'Fail',
          criteria:'All points must be within ±0.1% of standard weight'
        });

        const repeatabilityObservations=[
          log.repeatability_1 || '',
          log.repeatability_2 || '',
          log.repeatability_3 || '',
          log.repeatability_4 || '',
          log.repeatability_5 || '',
          log.repeatability_6 || '',
          log.repeatability_7 || '',
          log.repeatability_8 || '',
          log.repeatability_9 || '',
          log.repeatability_10 || ''
        ];

        setRepeatabilityTest({
          trials:Array(10).fill().map((_,i)=>({
            trial:i+1,
            observed:repeatabilityObservations[i] || '',
            standard:log.repeatability_standard ? Number(log.repeatability_standard).toFixed(leastCountDigits) : '',
            result:log.rsd_value!=null && log.rsd_value!=='' && parseFloat(log.rsd_value)<=0.05 ? 'Pass' : 'Fail',
            captureSource:repSources[i] || ''
          })),
          standardIds:log.repeatability_standard_weight_id ? log.repeatability_standard_weight_id.split(',').filter(Boolean) : [],
          standard:log.repeatability_standard || '0',
          validationMessage:'',
          mean:log.mean_value || '0',
          standardDeviation:log.sd_value || '0',
          rsd:log.rsd_value || '0',
          overallResult:log.rsd_value!=null && log.rsd_value!=='' && parseFloat(log.rsd_value)<=0.05 ? 'Pass' : 'Fail',
          criteria:'RSD must be ≤0.05%'
        });

        setUncertaintyTest({
          value:log.uncertainty_value || '0',
          result:log.uncertainty_value!=null && log.uncertainty_value!=='' && parseFloat(log.uncertainty_value)<=0.001 ? 'Pass' : 'Fail',
          criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
        });

        const idsFromCSV=(csv)=>csv ? csv.split(',').map((s)=>s.trim()).filter(Boolean) : [];
        const allIds=[
          ...idsFromCSV(log.ecc_standard_weight_id),
          ...idsFromCSV(log.linearity_25_standard_weight_id),
          ...idsFromCSV(log.linearity_50_standard_weight_id),
          ...idsFromCSV(log.linearity_75_standard_weight_id),
          ...idsFromCSV(log.linearity_100_standard_weight_id),
          ...idsFromCSV(log.repeatability_standard_weight_id)
        ];
        const uniqIds=[...new Set(allIds)];
        if(uniqIds.length){
          const {data:swData}=await supabase
            .from('standard_weight_master')
            .select('id,standard_weight_id,capacity')
            .in('id',uniqIds);
          setStandardWeightsForLog(swData || []);
        }else{
          setStandardWeightsForLog([]);
        }

        setGatewayLive((prev)=>({
          ...prev,
          weight:log.gateway_live_weight ?? '',
          error:''
        }));

        setShowLogbook(true);
        setIsVerified(log.verification_status==='verified');
        toast.success('Calibration log loaded successfully.');
      }else{
        setErrorMessage('No verified calibration log found for the selected date or log ID.');
        setShowLogbook(false);
        setLogData(null);
        toast.error('No verified calibration log found.');
      }
    }catch(error){
      setErrorMessage(`Failed to fetch log: ${error.message}`);
      toast.error(`Failed to fetch log: ${error.message}`);
    }finally{
      setLoading(false);
    }
  };

  const clearForm=()=>{
    if(!window.confirm('Are you sure you want to clear the form? This will reset all data.'))return;
    setLoading(true);
    try{
      setSelectedPlant('');
      setSelectedSubplant('');
      setSelectedDepartment('');
      setSelectedArea('');
      setSelectedBalance(null);
      setSelectedWeightboxes([]);
      setWeightboxes([]);
      setStandardWeights([]);
      setCalibrationMaster(null);
      setStandardWeightsForLog([]);
      initializeCalibrationTests();
      setIsSaved(false);
      setIsVerified(false);
      setShowLogbook(false);
      setLogId(null);
      setLogData(null);
      setErrorMessage('');
      setCurrentStage('eccentricity');
      setGatewayLive({
        weight:'',
        stable:0,
        status:0,
        loading:false,
        error:''
      });
      toast.success('Form cleared successfully.');
    }catch{
      toast.error('Failed to clear form.');
    }finally{
      setLoading(false);
    }
  };

  const deleteLog=async()=>{
    if(!logId){
      setErrorMessage('No calibration log selected for deletion.');
      return;
    }
    setLoading(true);
    try{
      const {error}=await supabase
        .from('balance_monthly_calibration_log')
        .delete()
        .eq('id',logId);
      if(error)throw error;
      setLogId(null);
      setIsSaved(false);
      setIsVerified(false);
      setShowLogbook(false);
      setLogData(null);
      setErrorMessage('');
      toast.success('Calibration log deleted successfully.');
    }catch(error){
      setErrorMessage(`Failed to delete log: ${error.message}`);
      toast.error(`Failed to delete log: ${error.message}`);
    }finally{
      setLoading(false);
    }
  };

  const triggerPrint=useReactToPrint({
    content:()=>logbookRef.current,
    documentTitle:`Monthly Calibration Log - ${selectedBalance?.balance_id || ''}`,
    pageStyle:`
      @page { size: A4; margin: 10mm; }
      @media print {
        .no-print { display: none !important; }
        .printable-logbook { font-size: 12px; line-height: 1.35; }
        .printable-logbook table { width: 100%; border-collapse: collapse; }
        .printable-logbook thead { display: table-header-group; }
        .printable-logbook tr { page-break-inside: avoid; }
      }
    `,
    removeAfterPrint:true
  });

  const printLogbook=()=>{
    if(!logbookRef.current){
      toast.error('Logbook not ready for printing.');
      return;
    }
    setTimeout(()=>triggerPrint && triggerPrint(),50);
  };

  const saveLogbookAsPDF=()=>{
    const el=logbookRef.current;
    if(!el){
      toast.error('Logbook not ready for saving.');
      return;
    }
    el.classList.add('pdf-safe');
    html2pdf()
      .set({
        margin:[10,10,10,10],
        filename:`Monthly_Calibration_Log_${selectedBalance?.balance_id || 'unknown'}_${new Date().toISOString().split('T')[0]}.pdf`,
        html2canvas:{scale:1.6,background:'#fff',useCORS:true,logging:false},
        jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
        pagebreak:{mode:['css'],avoid:['.avoid-break'],before:['.break-before'],after:['.break-after']}
      })
      .from(el)
      .save()
      .catch(()=>{
        toast.error('Failed to generate PDF.');
      })
      .finally(()=>{
        el.classList.remove('pdf-safe');
      });
  };

  const nextStage=()=>{
    if(currentStage==='eccentricity' && eccentricityTest.overallResult==='Pass'){
      setCurrentStage('linearity');
    }else if(currentStage==='linearity' && linearityTest.overallResult==='Pass'){
      setCurrentStage('repeatability');
    }else if(currentStage==='repeatability' && repeatabilityTest.overallResult==='Pass' && uncertaintyTest.result==='Pass'){
      setCurrentStage('verification');
    }else{
      setErrorMessage('Please ensure all tests pass before proceeding to the next stage.');
      toast.error('All tests must pass to proceed.');
    }
  };

  const prevStage=()=>{
    if(currentStage==='linearity')setCurrentStage('eccentricity');
    else if(currentStage==='repeatability')setCurrentStage('linearity');
    else if(currentStage==='verification')setCurrentStage('repeatability');
  };

  const getSWLabelById=(id)=>{
    const sw=standardWeightsForLog.find((s)=>String(s.id)===String(id)) ||
      standardWeights.find((s)=>String(s.id)===String(id));
    return sw ? `${sw.standard_weight_id} - ${sw.capacity} Kg` : 'N/A';
  };

  const getStageIcon=(stage)=>{
    switch(stage){
      case 'eccentricity': return Gauge;
      case 'linearity': return Ruler;
      case 'repeatability': return Activity;
      case 'verification': return CheckCircle;
      default: return Scale;
    }
  };

  const performedSignature=logData ? {
    name:logData.performed_by_name,
    initials:logData.performed_by_initials,
    email:logData.performed_by_email,
    reason:logData.performed_sign_reason,
    signedAt:logData.performed_signed_at
  } : null;

  const verifiedSignature=logData ? {
    name:logData.verified_by_name,
    initials:logData.verified_by_initials,
    email:logData.verified_by_email,
    reason:logData.verified_sign_reason,
    signedAt:logData.verified_signed_at
  } : null;

  if(checkingSession){
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 bg-white/20 animate-pulse rounded-lg" />
              <div className="space-y-2">
                <div className="h-4 w-48 bg-white/20 animate-pulse rounded" />
                <div className="h-3 w-24 bg-white/20 animate-pulse rounded" />
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="h-12 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-12 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-12 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-12 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-12 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-28 bg-gray-200 animate-pulse rounded-lg" />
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
            <h1 className="text-xl sm:text-2xl font-semibold">Monthly Calibration Log</h1>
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
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <style>{`
        .pdf-safe, .pdf-safe * {
          color: #111 !important;
          background: #fff !important;
          border-color: #333 !important;
          box-shadow: none !important;
          text-shadow: none !important;
        }
        .pdf-safe table { border-color: #333 !important; }
        .pdf-safe th, .pdf-safe td { border-color: #333 !important; }
        .printable-logbook h3, .printable-logbook h4, .printable-logbook p { margin: 4px 0; }
      `}</style>

      <div className="min-h-screen bg-gray-50 font-sans">
        <InstructionModal open={showInstructions} onClose={()=>setShowInstructions(false)} />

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
              <div className="flex items-center gap-3">
                <Scale className="h-6 w-6 text-blue-200" />
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Monthly Calibration Log</h1>
              </div>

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
                    stepId="monthly-calibration-log"
                  />
                )}

                <button
                  type="button"
                  onClick={()=>navigate("/dashboard")}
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
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800">
                  <AlertTriangle className="inline h-4 w-4 mr-1" />
                  The weighing balance shall not be used for any operational activities unless its monthly calibration has been successfully
                  completed and documented. Calibration must be performed at least once per month.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Plant</label>
                  <FieldShell icon={Building2} colorClass="text-indigo-500">
                    <select
                      value={selectedPlant}
                      onChange={handlePlantSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={currentStage!=='eccentricity' || isSaved || isVerified}
                    >
                      <option value="">Select Plant</option>
                      {plants.map((plant)=>(
                        <option key={plant.id} value={plant.id}>{plant.description}</option>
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
                      disabled={currentStage!=='eccentricity' || !selectedPlant || isSaved || isVerified}
                    >
                      <option value="">Select Subplant</option>
                      {subplants.map((sp)=>(
                        <option key={sp.id} value={sp.id}>{sp.subplant_name}</option>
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
                      disabled={currentStage!=='eccentricity' || !selectedSubplant || isSaved || isVerified}
                    >
                      <option value="">Select Department</option>
                      {departments.map((dept)=>(
                        <option key={dept.id} value={dept.id}>{dept.department_name}</option>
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
                      disabled={currentStage!=='eccentricity' || !selectedDepartment || isSaved || isVerified}
                    >
                      <option value="">Select Area</option>
                      {areas.map((a)=>(
                        <option key={a.id} value={a.id}>{a.area_name}</option>
                      ))}
                    </select>
                  </FieldShell>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Balance</label>
                  <FieldShell icon={Scale} colorClass="text-blue-500">
                    <select
                      value={selectedBalance ? String(selectedBalance.id) : ''}
                      onChange={handleBalanceSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                      disabled={currentStage!=='eccentricity' || !selectedArea || isSaved || isVerified}
                    >
                      <option value="">Select Balance</option>
                      {balances.map((b)=>(
                        <option key={b.id} value={String(b.id)}>
                          {b.description} ({b.balance_id})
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
                  <label className="block text-sm font-medium text-gray-700">Weightbox(es)</label>
                  <FieldShell icon={Weight} colorClass="text-purple-500">
                    <select
                      multiple
                      value={selectedWeightboxes}
                      onChange={handleWeightboxSelect}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500 min-h-[120px]"
                      disabled={currentStage!=='eccentricity' || !weightboxes.length || isSaved || isVerified}
                      size={4}
                    >
                      {weightboxes.length===0 && (
                        <option value="" disabled>No active weightboxes</option>
                      )}
                      {weightboxes.map((wb)=>(
                        <option key={wb.id} value={wb.id}>
                          {wb.weightbox_id} ({wb.weightbox_type})
                        </option>
                      ))}
                    </select>
                  </FieldShell>
                  <p className="text-xs text-gray-500 mt-1">
                    You can select multiple weightboxes; all their standard weights will be available in the tests.
                  </p>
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
                      onClick={()=>fetchLogByDate()}
                      className="sm:w-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={loading || !selectedBalance}
                    >
                      <Calendar size={16} />
                      <span className="hidden sm:inline">Fetch Log</span>
                      <span className="sm:hidden">Fetch</span>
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
                        Save and verify require GMP e-sign. For the current public-user flow, the logged-in user can also verify this calibration.
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-indigo-800">
                      <User size={16} />
                      <span>{userManagement.email}</span>
                    </div>
                  </div>
                </div>
              )}

              {selectedBalance && !showLogbook && (
                <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-blue-900">DigitizerX Industrial Gateway - Live Balance</h3>
                      <p className="text-xs text-blue-700 mt-1">
                        Read live simulator / gateway weight and apply it to calibration fields inside test stages.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={fetchGatewayLive}
                        disabled={gatewayLive.loading}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
                      >
                        <RefreshCw size={16} className={gatewayLive.loading ? 'animate-spin' : ''} />
                        {gatewayLive.loading ? 'Reading...' : 'Read Live Weight'}
                      </button>

                      <button
                        type="button"
                        onClick={zeroBalanceOnGateway}
                        disabled={zeroingGateway}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-sm font-medium disabled:opacity-60"
                      >
                        {zeroingGateway ? 'Setting Zero...' : 'Set Zero'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Live Weight</div>
                      <div className="text-lg font-semibold text-gray-900">
                        {gatewayLive.weight !== '' && gatewayLive.weight !== null
                          ? `${Number(gatewayLive.weight).toFixed(leastCountDigits)} kg`
                          : '-'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Stable</div>
                      <div className={`text-lg font-semibold ${isGatewayStable(gatewayLive.stable) ? 'text-green-600' : 'text-amber-600'}`}>
                        {isGatewayStable(gatewayLive.stable) ? 'Yes' : 'No'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white border border-blue-100 p-3">
                      <div className="text-xs text-gray-500">Gateway Status</div>
                      <div className="text-lg font-semibold text-gray-900">{gatewayLive.status}</div>
                    </div>
                  </div>

                  {gatewayLive.error && (
                    <p className="mt-3 text-sm text-red-600">{gatewayLive.error}</p>
                  )}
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

              {selectedBalance && !showLogbook && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <h3 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <ClipboardList size={18} className="text-blue-600" />
                    Balance Details
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 text-sm">
                    <div>
                      <span className="text-gray-500 block">Balance ID:</span>
                      <span className="font-medium">{selectedBalance.balance_id}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Description:</span>
                      <span className="font-medium">{selectedBalance.description}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Capacity:</span>
                      <span className="font-medium">{selectedBalance.capacity} kg</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Model:</span>
                      <span className="font-medium">{selectedBalance.model}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Least Count:</span>
                      <span className="font-medium">{leastCountDigits} digits</span>
                    </div>
                  </div>

                  {calibrationMaster && (
                    <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div>
                        <span className="text-gray-500 block">Eccentricity Limit:</span>
                        <span className="font-medium">{calibrationMaster.eccentricity_limit}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 block">Linearity Limit:</span>
                        <span className="font-medium">{calibrationMaster.linearity_limit}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 block">Repeatability Limit:</span>
                        <span className="font-medium">{calibrationMaster.repeatability_limit}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 block">Uncertainty Limit:</span>
                        <span className="font-medium">{calibrationMaster.uncertainty_limit}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedBalance && !showLogbook && (
                <div className="mt-6">
                  <div className="border-b border-gray-200">
                    <nav className="flex -mb-px space-x-6 overflow-x-auto pb-1">
                      {['eccentricity','linearity','repeatability','verification'].map((stage)=>{
                        const StageIcon=getStageIcon(stage);
                        const isActive=currentStage===stage;
                        let isCompleted=false;

                        if(stage==='eccentricity' && eccentricityTest.overallResult==='Pass')isCompleted=true;
                        if(stage==='linearity' && linearityTest.overallResult==='Pass')isCompleted=true;
                        if(stage==='repeatability' && repeatabilityTest.overallResult==='Pass' && uncertaintyTest.result==='Pass')isCompleted=true;

                        return (
                          <button
                            key={stage}
                            onClick={()=>{
                              if(stage==='eccentricity')setCurrentStage('eccentricity');
                              else if(stage==='linearity' && eccentricityTest.overallResult==='Pass')setCurrentStage('linearity');
                              else if(stage==='repeatability' && linearityTest.overallResult==='Pass')setCurrentStage('repeatability');
                              else if(stage==='verification' && repeatabilityTest.overallResult==='Pass' && uncertaintyTest.result==='Pass')setCurrentStage('verification');
                              else toast.error('Complete previous stages first');
                            }}
                            className={`group inline-flex items-center px-1 py-3 border-b-2 font-medium text-sm capitalize ${
                              isActive
                                ? 'border-blue-600 text-blue-600'
                                : isCompleted
                                  ? 'border-green-500 text-green-600'
                                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                          >
                            <StageIcon className={`mr-2 h-4 w-4 ${
                              isActive ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-gray-400'
                            }`} />
                            {stage}
                            {isCompleted && <CheckCircle className="ml-2 h-4 w-4 text-green-600" />}
                          </button>
                        );
                      })}
                    </nav>
                  </div>
                </div>
              )}

              {selectedBalance && !showLogbook && (
                <div className="mt-6">
                  {currentStage==='eccentricity' && (
                    <EccentricityTest
                      eccentricityTest={eccentricityTest}
                      setEccentricityTest={setEccentricityTest}
                      standardWeights={standardWeights}
                      selectedBalance={selectedBalance}
                      leastCountDigits={leastCountDigits}
                      isSaved={isSaved}
                      isVerified={isVerified}
                      gatewayLive={gatewayLive}
                      fetchGatewayLive={fetchGatewayLive}
                      applyGatewayToEccentricity={applyGatewayToEccentricity}
                    />
                  )}

                  {currentStage==='linearity' && (
                    <LinearityTest
                      linearityTest={linearityTest}
                      setLinearityTest={setLinearityTest}
                      standardWeights={standardWeights}
                      selectedBalance={selectedBalance}
                      leastCountDigits={leastCountDigits}
                      isSaved={isSaved}
                      isVerified={isVerified}
                      gatewayLive={gatewayLive}
                      fetchGatewayLive={fetchGatewayLive}
                      applyGatewayToLinearity={applyGatewayToLinearity}
                    />
                  )}

                  {currentStage==='repeatability' && (
                    <RepeatabilityUncertaintyTest
                      repeatabilityTest={repeatabilityTest}
                      setRepeatabilityTest={setRepeatabilityTest}
                      uncertaintyTest={uncertaintyTest}
                      setUncertaintyTest={setUncertaintyTest}
                      standardWeights={standardWeights}
                      selectedBalance={selectedBalance}
                      leastCountDigits={leastCountDigits}
                      isSaved={isSaved}
                      isVerified={isVerified}
                      gatewayLive={gatewayLive}
                      fetchGatewayLive={fetchGatewayLive}
                      applyGatewayToRepeatability={applyGatewayToRepeatability}
                    />
                  )}

                  {currentStage==='verification' && (
                    <VerificationSubmission
                      isSaved={isSaved}
                      isVerified={isVerified}
                      verifierUserId={verifierUserId}
                      setVerifierUserId={setVerifierUserId}
                      availableUsers={availableUsers}
                      userManagement={userManagement}
                      savePrimary={openPerformedESign}
                      verifySecondary={openVerifiedESign}
                      clearForm={clearForm}
                      deleteLog={deleteLog}
                      printLogbook={printLogbook}
                      saveLogbookAsPDF={saveLogbookAsPDF}
                      logId={logId}
                      showLogbook={showLogbook}
                      logbookRef={logbookRef}
                      logData={logData}
                      eccentricityTest={eccentricityTest}
                      linearityTest={linearityTest}
                      repeatabilityTest={repeatabilityTest}
                      uncertaintyTest={uncertaintyTest}
                      selectedBalance={selectedBalance}
                      loading={loading}
                      standardWeights={standardWeights}
                    />
                  )}

                  <div className="mt-6 flex justify-between no-print">
                    {currentStage!=='eccentricity' && (
                      <button
                        onClick={prevStage}
                        className="px-4 py-2.5 bg-gray-600 hover:bg-gray-700 text-white rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150 disabled:opacity-50"
                        disabled={loading}
                      >
                        <ArrowLeft size={16} />
                        Previous
                      </button>
                    )}

                    {currentStage!=='verification' && (
                      <button
                        onClick={nextStage}
                        className="ml-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150 disabled:opacity-50"
                        disabled={loading || (currentStage==='eccentricity' && !selectedBalance)}
                      >
                        Next
                        <ArrowLeft size={16} className="rotate-180" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {showLogbook && logData && (
                <>
                  <div className="mt-6 flex flex-wrap gap-3 justify-end no-print">
                    <button
                      onClick={printLogbook}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                    >
                      <Printer size={18} />
                      Print / Preview
                    </button>
                    <button
                      onClick={saveLogbookAsPDF}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150"
                    >
                      <FileDown size={18} />
                      Save as PDF
                    </button>
                  </div>

                  <div ref={logbookRef} className="mt-6 printable-logbook bg-white border border-gray-200 rounded-xl p-4 sm:p-6">
                    <div className="flex items-center justify-center gap-3 mb-4 avoid-break">
                      <img
                        src={logoSrc}
                        alt="Company Logo"
                        className="h-12 w-auto"
                        crossOrigin="anonymous"
                        onError={(e)=>{e.currentTarget.style.display='none';}}
                      />
                      <div className="text-center">
                        <h3 className="text-xl font-bold text-gray-900">{COMPANY_NAME}</h3>
                        <h3 className="text-lg font-semibold text-gray-700">Monthly Calibration Logbook</h3>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-sm border-b border-gray-200 pb-4 mb-4">
                      <div>
                        <p><span className="font-semibold">Balance ID:</span> {selectedBalance.balance_id || 'N/A'}</p>
                        <p><span className="font-semibold">Date:</span> {logData.created_at ? new Date(logData.created_at).toLocaleDateString() : 'N/A'}</p>
                      </div>
                      <div className="text-right">
                        <p><span className="font-semibold">Done by:</span> {performedSignature?.name || 'N/A'}</p>
                        <p><span className="font-semibold">Verified by:</span> {verifiedSignature?.name || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                      <SignatureCard title="Performed E-Sign" icon={FileSignature} data={performedSignature} tone="emerald" />
                      <SignatureCard title="Verified E-Sign" icon={BadgeCheck} data={verifiedSignature} tone="blue" />
                    </div>

                    <div className="section mb-6">
                      <h4 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
                        <Gauge size={18} className="text-blue-600" />
                        Eccentricity Test
                      </h4>
                      <p className="text-sm mb-1"><span className="font-semibold">Standard:</span> {eccentricityTest.standard || 'N/A'}</p>
                      <p className="text-sm mb-2">
                        <span className="font-semibold">Weights used:</span>{' '}
                        {eccentricityTest.standardIds?.length
                          ? eccentricityTest.standardIds.map((id)=>getSWLabelById(id)).join(' + ')
                          : 'N/A'}
                      </p>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-gray-300 text-sm">
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="border border-gray-300 px-3 py-2 text-left">Position</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Observed</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Min</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Max</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Source</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {eccentricityTest.positions.map((pos,idx)=>(
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="border border-gray-300 px-3 py-2">{pos.name || 'N/A'}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(pos.observed,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(pos.min,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(pos.max,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">
                                  {pos.captureSource ? <span className={sourceBadgeClass(pos.captureSource)}>{pos.captureSource}</span> : 'N/A'}
                                </td>
                                <td className="border border-gray-300 px-3 py-2">{pos.result || 'N/A'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> {eccentricityTest.overallResult || 'N/A'}</p>
                    </div>

                    <div className="section mb-6">
                      <h4 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
                        <Ruler size={18} className="text-blue-600" />
                        Linearity Test
                      </h4>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-gray-300 text-sm">
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="border border-gray-300 px-3 py-2 text-left">Weight %</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Standard / Weights</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Observed</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Min</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Max</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Source</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {linearityTest.points.map((point,idx)=>(
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="border border-gray-300 px-3 py-2">{point.weight || 'N/A'}</td>
                                <td className="border border-gray-300 px-3 py-2">
                                  {point.standardIds?.length
                                    ? point.standardIds.map((id)=>getSWLabelById(id)).join(' + ')
                                    : (point.standard || 'N/A')}
                                </td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(point.observed,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(point.min,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(point.max,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">
                                  {point.captureSource ? <span className={sourceBadgeClass(point.captureSource)}>{point.captureSource}</span> : 'N/A'}
                                </td>
                                <td className="border border-gray-300 px-3 py-2">{point.result || 'N/A'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> {linearityTest.overallResult || 'N/A'}</p>
                    </div>

                    <div className="section mb-6">
                      <h4 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
                        <Activity size={18} className="text-blue-600" />
                        Repeatability Test
                      </h4>
                      <p className="text-sm mb-1"><span className="font-semibold">Standard:</span> {repeatabilityTest.standard || 'N/A'}</p>
                      <p className="text-sm mb-2">
                        <span className="font-semibold">Weights used:</span>{' '}
                        {repeatabilityTest.standardIds?.length
                          ? repeatabilityTest.standardIds.map((id)=>getSWLabelById(id)).join(' + ')
                          : 'N/A'}
                      </p>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse border border-gray-300 text-sm">
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="border border-gray-300 px-3 py-2 text-left">Trial</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Observed</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Source</th>
                              <th className="border border-gray-300 px-3 py-2 text-left">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {repeatabilityTest.trials.map((trial,idx)=>(
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="border border-gray-300 px-3 py-2">{trial.trial || 'N/A'}</td>
                                <td className="border border-gray-300 px-3 py-2">{formatNum(trial.observed,leastCountDigits)}</td>
                                <td className="border border-gray-300 px-3 py-2">
                                  {trial.captureSource ? <span className={sourceBadgeClass(trial.captureSource)}>{trial.captureSource}</span> : 'N/A'}
                                </td>
                                <td className="border border-gray-300 px-3 py-2">{trial.result || 'N/A'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid grid-cols-3 gap-4 mt-3">
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                          <p className="text-xs text-gray-500 mb-1">Mean</p>
                          <p className="text-sm font-semibold">{repeatabilityTest.mean ? Number(repeatabilityTest.mean).toFixed(leastCountDigits) : 'N/A'} kg</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                          <p className="text-xs text-gray-500 mb-1">SD</p>
                          <p className="text-sm font-semibold">{repeatabilityTest.standardDeviation ? Number(repeatabilityTest.standardDeviation).toFixed(leastCountDigits) : 'N/A'} kg</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                          <p className="text-xs text-gray-500 mb-1">RSD</p>
                          <p className="text-sm font-semibold">{repeatabilityTest.rsd ? `${Number(repeatabilityTest.rsd).toFixed(2)}%` : 'N/A'}</p>
                        </div>
                      </div>

                      <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> {repeatabilityTest.overallResult || 'N/A'}</p>
                    </div>

                    <div className="section mb-4">
                      <h4 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
                        <Percent size={18} className="text-purple-600" />
                        Uncertainty Test
                      </h4>
                      <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
                        <div className="bg-gray-50 p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-500">Value</p>
                          <p className="text-base font-medium">{uncertaintyTest.value !== '' ? Number(uncertaintyTest.value).toFixed(leastCountDigits) : 'N/A'}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded-lg text-center">
                          <p className="text-xs text-gray-500">Result</p>
                          <p className="text-base font-medium">{uncertaintyTest.result || 'N/A'}</p>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-gray-500 text-center mt-6 pt-4 border-t border-gray-200">
                      Confidential - For Internal Use Only
                    </p>
                  </div>
                </>
              )}

              {loading && (
                <div className="mt-4 flex items-center justify-center">
                  <Loader2 className="animate-spin mr-2 text-blue-600" />
                  <span className="text-sm text-gray-600">Loading...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
};

export default MonthlyCalibrationProcess;