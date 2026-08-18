// src/pages/Register.jsx
import React,{useMemo,useState,useEffect}from"react";
import {useNavigate,Link,useLocation}from"react-router-dom";
import toast from"react-hot-toast";
import {
  Loader2,
  Mail,
  Lock,
  ArrowRight,
  User,
  Building2,
  Briefcase,
  Factory,
  ShieldCheck,
  Sparkles,
  Cpu,
  GraduationCap,
  Globe,
  Award,
  ChevronRight,
  Scale,
  FileText,
  ExternalLink,
  Fingerprint,
  Network
}from"lucide-react";

import supabase from"../utils/supabaseClient";
import PublicHeader from"../components/public/PublicHeader";

const appUrl=()=>{
  const envUrl=String(import.meta.env.VITE_APP_URL??"").trim().replace(/\/$/,"");
  const origin=String(window.location.origin||"").trim().replace(/\/$/,"");

  if(!envUrl)return origin;

  const isLocalEnv=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(envUrl);
  const isLiveOrigin=/^https:\/\/app\.digitizerx\.space$/i.test(origin);

  if(isLocalEnv&&isLiveOrigin)return origin;

  return envUrl;
};

const DESIGNATIONS=[
  "Student",
  "Operator",
  "Supervisor",
  "Manager",
  "QA Officer",
  "QC Analyst",
  "Production Chemist",
  "Engineering",
  "Warehouse",
  "IT",
  "Validation Specialist",
  "Admin"
];

const DEPARTMENTS=[
  "Production",
  "Quality Assurance",
  "Quality Control",
  "Engineering",
  "Warehouse",
  "Supply Chain",
  "HR",
  "IT",
  "Validation",
  "EHS",
  "R&D",
  "Regulatory Affairs"
];

const safeTrim=(v)=>String(v??"").trim();

const mapProfilePayload=({firstName,lastName,companyName,designation,department,email})=>({
  email:safeTrim(email)||null,
  first_name:safeTrim(firstName)||null,
  last_name:safeTrim(lastName)||null,
  company_name:safeTrim(companyName)||null,
  designation:safeTrim(designation)||null,
  department:safeTrim(department)||null
});

const fetchIpAddress=async()=>{
  try{
    const response=await fetch("https://api.ipify.org?format=json");
    const data=await response.json();
    return data.ip;
  }catch(error){
    console.warn("Could not fetch IP address:",error);
    return null;
  }
};

const getBrowserFingerprint=()=>{
  const navigatorRef=window.navigator;
  const screenRef=window.screen;

  const components=[
    navigatorRef.userAgent,
    navigatorRef.language,
    screenRef.colorDepth,
    `${screenRef.width}x${screenRef.height}`,
    new Date().getTimezoneOffset(),
    navigatorRef.hardwareConcurrency,
    navigatorRef.platform
  ];

  return components.join("||");
};

const Pill=({children,variant="default",className=""})=>{
  const cls=variant==="blue"
    ? "bg-blue-50 text-blue-800 border-blue-200"
    : variant==="emerald"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : variant==="amber"
        ? "bg-amber-50 text-amber-900 border-amber-200"
        : variant==="purple"
          ? "bg-purple-50 text-purple-800 border-purple-200"
          : "bg-white text-slate-700 border-slate-200";

  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

const FeatureBadge=({icon:Icon,text})=>(
  <div className="flex items-center gap-2 text-xs text-slate-600">
    <div className="h-5 w-5 rounded-full bg-blue-50 grid place-items-center">
      <Icon className="h-3 w-3 text-blue-700"/>
    </div>
    <span>{text}</span>
  </div>
);

const StepCard=({number,title,desc,isActive=false})=>(
  <div className={`flex items-start gap-3 p-3 rounded-xl transition-all ${isActive?"bg-blue-50 border border-blue-200":"hover:bg-slate-50"}`}>
    <div className={`h-6 w-6 rounded-full ${isActive?"bg-blue-600 text-white":"bg-slate-100 text-slate-600"} grid place-items-center text-xs font-semibold flex-shrink-0`}>
      {number}
    </div>
    <div>
      <div className={`text-xs font-medium ${isActive?"text-blue-800":"text-slate-700"}`}>{title}</div>
      <div className="text-[10px] text-slate-500 mt-0.5">{desc}</div>
    </div>
  </div>
);

export default function Register(){
  const nav=useNavigate();
  const loc=useLocation();

  const[firstName,setFirstName]=useState("");
  const[lastName,setLastName]=useState("");
  const[companyName,setCompanyName]=useState("");
  const[designation,setDesignation]=useState("Student");
  const[department,setDepartment]=useState("Production");

  const[email,setEmail]=useState("");
  const[password,setPassword]=useState("");
  const[confirm,setConfirm]=useState("");

  const[termsAccepted,setTermsAccepted]=useState(false);
  const[termsError,setTermsError]=useState(false);

  const[loading,setLoading]=useState(false);
  const[currentStep,setCurrentStep]=useState(1);
  const[ipAddress,setIpAddress]=useState(null);
  const[browserFingerprint,setBrowserFingerprint]=useState("");

  useEffect(()=>{
    const getIp=async()=>{
      const ip=await fetchIpAddress();
      setIpAddress(ip);
    };
    getIp();
    setBrowserFingerprint(getBrowserFingerprint());
  },[]);

  const valid=useMemo(()=>{
    if(!safeTrim(firstName)||!safeTrim(lastName)||!safeTrim(companyName)) return false;
    if(!safeTrim(email)||!safeTrim(password)||!safeTrim(confirm)) return false;
    if(password!==confirm) return false;
    if(String(password||"").length<8) return false;
    if(!termsAccepted) return false;
    return true;
  },[firstName,lastName,companyName,email,password,confirm,termsAccepted]);

  const passwordStrength=useMemo(()=>{
    const pwd=password||"";
    let strength=0;
    if(pwd.length>=8) strength++;
    if(/[A-Z]/.test(pwd)) strength++;
    if(/[0-9]/.test(pwd)) strength++;
    if(/[^A-Za-z0-9]/.test(pwd)) strength++;
    return strength;
  },[password]);

  const onSubmit=async(e)=>{
    e?.preventDefault?.();

    if(!termsAccepted){
      setTermsError(true);
      toast.error("Please accept the Terms & Conditions before creating your account.");
      return;
    }

    if(password!==confirm){
      toast.error("The password and confirm password fields do not match.");
      return;
    }

    if(String(password||"").length<8){
      toast.error("Your password must be at least 8 characters long.");
      return;
    }

    if(!valid){
      toast.error("Please complete all required fields before continuing.");
      return;
    }

    setLoading(true);

    try{
      const redirectTo=`${appUrl()}/auth/callback?next=${encodeURIComponent("/login?confirmed=1")}`;

      const profile=mapProfilePayload({
        firstName,
        lastName,
        companyName,
        designation,
        department,
        email
      });

      let finalIpAddress=ipAddress;
      if(!finalIpAddress){
        finalIpAddress=await fetchIpAddress();
      }

      const termsAcceptedAt=new Date().toISOString();
      const cleanEmail=safeTrim(email);

      const signupPromise=(async()=>{
        const {data,error}=await supabase.auth.signUp({
          email:cleanEmail,
          password:safeTrim(password),
          options:{
            emailRedirectTo:redirectTo,
            data:{
              first_name:profile.first_name,
              last_name:profile.last_name,
              company_name:profile.company_name,
              designation:profile.designation,
              department:profile.department,
              terms_accepted:true,
              terms_accepted_at:termsAcceptedAt,
              terms_version:"2.1.0",
              terms_ip_address:finalIpAddress,
              terms_user_agent:navigator.userAgent,
              terms_acceptance_method:"checkbox",
              terms_browser_fingerprint:browserFingerprint
            }
          }
        });

        if(error) throw error;

        return{
          data,
          email:cleanEmail,
          termsAcceptedAt
        };
      })();

      const result=await toast.promise(
        signupPromise,
        {
          loading:"Creating your DigitizerX account...",
          success:"Account created successfully. Please verify your email to continue.",
          error:(err)=>err?.message||"We could not create your account right now. Please try again."
        }
      );

      const from=loc?.state?.from||"/";
      nav("/verify-email",{
        replace:false,
        state:{
          email:result.email,
          from,
          terms_version:"2.1.0",
          terms_accepted_at:result.termsAcceptedAt
        }
      });

      return result.data;
    }catch(err){
      console.error("Registration error full object:",err);
      console.error("Registration error message:",err?.message);
      console.error("Registration error code:",err?.code);
      console.error("Registration error status:",err?.status);

      const errText=String(err?.message||"").toLowerCase();
      const isTimeout=
        err?.status===504 ||
        err?.name==="AuthRetryableFetchError" ||
        errText.includes("timed out") ||
        errText.includes("deadline exceeded");

      if(isTimeout){
        toast.success("Your signup request is still processing. Please check your email for the confirmation link in the next minute.");
        nav("/verify-email",{
          replace:false,
          state:{
            email:safeTrim(email),
            from:loc?.state?.from||"/",
            terms_version:"2.1.0",
            terms_accepted_at:new Date().toISOString()
          }
        });
        return;
      }

      toast.error(err?.message||"Registration failed.");
    }finally{
      setLoading(false);
    }
  };

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Create Account"/>

      <div className="px-4 sm:px-6 py-6 sm:py-8">
        <div className="max-w-6xl mx-auto">
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-6 w-1 bg-blue-600 rounded-full"/>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">DigitizerX Registration</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Join the GMP simulation platform</h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Complete your registration to access controlled workflows, audit-ready simulations, and role-based modules.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="border rounded-2xl bg-white shadow-sm overflow-hidden">
                <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Registration details</h2>
                      <p className="text-xs text-slate-600 mt-1">
                        All fields are required for GMP compliance tracking
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Pill variant="blue" className="text-[9px]">
                        <ShieldCheck className="h-3 w-3"/> GxP Ready
                      </Pill>
                    </div>
                  </div>
                </div>

                <form onSubmit={onSubmit} className="p-5">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">
                        Professional Information
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            First Name <span className="text-blue-600">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                              <User className="h-4 w-4"/>
                            </div>
                            <input
                              value={firstName}
                              onChange={(e)=>{
                                setFirstName(e.target.value);
                                setCurrentStep(2);
                              }}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                              placeholder="John"
                              required
                              disabled={loading}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Last Name <span className="text-blue-600">*</span>
                          </label>
                          <input
                            value={lastName}
                            onChange={(e)=>setLastName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                            placeholder="Doe"
                            required
                            disabled={loading}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Company / Institute <span className="text-blue-600">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                              <Building2 className="h-4 w-4"/>
                            </div>
                            <input
                              value={companyName}
                              onChange={(e)=>setCompanyName(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                              placeholder="Pfizer / Mumbai University / etc."
                              required
                              disabled={loading}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Designation <span className="text-blue-600">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                              <Briefcase className="h-4 w-4"/>
                            </div>
                            <select
                              value={designation}
                              onChange={(e)=>setDesignation(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all appearance-none"
                              required
                              disabled={loading}
                            >
                              {DESIGNATIONS.map((d)=>(
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Department <span className="text-blue-600">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                              <Factory className="h-4 w-4"/>
                            </div>
                            <select
                              value={department}
                              onChange={(e)=>setDepartment(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all appearance-none"
                              required
                              disabled={loading}
                            >
                              {DEPARTMENTS.map((d)=>(
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">
                        Account Credentials
                      </h3>

                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Email Address <span className="text-blue-600">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-blue-500">
                              <Mail className="h-4 w-4"/>
                            </div>
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e)=>setEmail(e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                              placeholder="you@company.com"
                              autoComplete="email"
                              disabled={loading}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1">
                            Use your work email for department routing
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Password <span className="text-blue-600">*</span>
                            </label>
                            <div className="relative">
                              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                                <Lock className="h-4 w-4"/>
                              </div>
                              <input
                                type="password"
                                required
                                value={password}
                                onChange={(e)=>setPassword(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                                placeholder="••••••••"
                                autoComplete="new-password"
                                disabled={loading}
                              />
                            </div>

                            {password?(
                              <div className="mt-1.5">
                                <div className="flex items-center gap-1">
                                  {[1,2,3,4].map((level)=>(
                                    <div
                                      key={level}
                                      className={`h-1 flex-1 rounded-full transition-colors ${
                                        level<=passwordStrength
                                          ? level<=2
                                            ? "bg-amber-500"
                                            : "bg-emerald-500"
                                          : "bg-slate-200"
                                      }`}
                                    />
                                  ))}
                                </div>
                                <p className="text-[9px] text-slate-500 mt-1">
                                  {passwordStrength===0&&"Weak"}
                                  {passwordStrength===1&&"Fair"}
                                  {passwordStrength===2&&"Good"}
                                  {passwordStrength===3&&"Strong"}
                                  {passwordStrength===4&&"Very Strong"}
                                </p>
                              </div>
                            ):null}
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Confirm Password <span className="text-blue-600">*</span>
                            </label>
                            <input
                              type="password"
                              required
                              value={confirm}
                              onChange={(e)=>setConfirm(e.target.value)}
                              className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all ${
                                confirm&&password!==confirm
                                  ? "border-rose-300 bg-rose-50/50"
                                  : confirm&&password===confirm
                                    ? "border-emerald-300 bg-emerald-50/50"
                                    : "border-slate-200"
                              }`}
                              placeholder="••••••••"
                              autoComplete="new-password"
                              disabled={loading}
                            />
                          </div>
                        </div>

                        {confirm&&password!==confirm?(
                          <p className="text-[10px] text-rose-600 flex items-center gap-1">
                            <span className="h-1 w-1 rounded-full bg-rose-600"/>
                            Passwords do not match
                          </p>
                        ):null}
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <div className={`rounded-xl border p-4 ${termsError&&!termsAccepted?"border-rose-200 bg-rose-50/50":"border-slate-200 bg-slate-50/50"}`}>
                        <div className="flex items-start gap-3">
                          <div className="flex items-center h-5 mt-0.5">
                            <input
                              type="checkbox"
                              id="terms"
                              checked={termsAccepted}
                              onChange={(e)=>{
                                setTermsAccepted(e.target.checked);
                                setTermsError(false);
                              }}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </div>

                          <div className="flex-1">
                            <label htmlFor="terms" className="text-xs text-slate-700">
                              I have read and agree to the{" "}
                              <Link
                                to="/terms"
                                target="_blank"
                                className="text-blue-700 font-medium hover:underline inline-flex items-center gap-1"
                              >
                                Terms & Conditions <ExternalLink className="h-3 w-3"/>
                              </Link>
                              {" "}and acknowledge the{" "}
                              <span className="font-medium text-slate-900">GMP compliance requirements</span>,{" "}
                              <span className="font-medium text-slate-900">data processing practices</span>, and{" "}
                              <span className="font-medium text-slate-900">audit trail provisions</span>.
                            </label>

                            <div className="mt-2 flex flex-wrap gap-2">
                              <Pill variant="blue" className="text-[9px]">
                                <FileText className="h-3 w-3"/> 21 CFR Part 11
                              </Pill>
                              <Pill variant="emerald" className="text-[9px]">
                                <Scale className="h-3 w-3"/> GAMP 5
                              </Pill>
                              <Pill variant="amber" className="text-[9px]">
                                <ShieldCheck className="h-3 w-3"/> Data Retention: 7 years
                              </Pill>
                            </div>

                            <div className="mt-2 flex items-center gap-3 text-[8px] text-slate-500">
                              {ipAddress?(
                                <span className="flex items-center gap-1">
                                  <Network className="h-3 w-3"/> IP: {ipAddress}
                                </span>
                              ):null}
                              <span className="flex items-center gap-1">
                                <Fingerprint className="h-3 w-3"/> Device fingerprint recorded
                              </span>
                            </div>

                            {termsError&&!termsAccepted?(
                              <p className="text-[10px] text-rose-600 flex items-center gap-1 mt-2">
                                <span className="h-1 w-1 rounded-full bg-rose-600"/>
                                You must accept the Terms & Conditions to register
                              </p>
                            ):null}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!valid||loading}
                      className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-3 text-sm font-medium hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 disabled:hover:from-blue-600 disabled:hover:to-indigo-600 transition-all shadow-lg shadow-blue-600/20"
                    >
                      {loading?(
                        <Loader2 className="h-4 w-4 animate-spin"/>
                      ):(
                        <Sparkles className="h-4 w-4"/>
                      )}
                      {loading?"Creating account...":"Create account & continue"}
                      <ArrowRight className="h-4 w-4"/>
                    </button>

                    <div className="text-center text-xs text-slate-600 mt-3">
                      Already have an account?{" "}
                      <Link className="text-blue-700 font-medium hover:underline" to="/login">
                        Sign in
                      </Link>
                    </div>
                  </div>
                </form>
              </div>
            </div>

            <div className="space-y-4">
              <div className="border rounded-2xl bg-white shadow-sm overflow-hidden">
                <div className="p-4 border-b bg-gradient-to-br from-slate-50 to-white">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-blue-600"/>
                    Onboarding Process
                  </h3>
                </div>
                <div className="p-4 space-y-2">
                  <StepCard
                    number={1}
                    title="Register"
                    desc="Complete your profile and accept terms"
                    isActive={currentStep===1}
                  />
                  <StepCard
                    number={2}
                    title="Verify Email"
                    desc="Click the confirmation link"
                    isActive={currentStep===2}
                  />
                  <StepCard
                    number={3}
                    title="Choose Plan"
                    desc="Starter (free) or Pro subscription"
                  />
                  <StepCard
                    number={4}
                    title="Access Dashboard"
                    desc="Start GMP simulations"
                  />
                </div>
              </div>

              <div className="border rounded-2xl bg-white shadow-sm overflow-hidden">
                <div className="p-4 border-b bg-gradient-to-br from-slate-50 to-white">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Award className="h-4 w-4 text-blue-600"/>
                    What you get
                  </h3>
                </div>
                <div className="p-4 space-y-3">
                  <FeatureBadge icon={ShieldCheck} text="21 CFR Part 11 compliant"/>
                  <FeatureBadge icon={Cpu} text="Industrial simulation access"/>
                  <FeatureBadge icon={GraduationCap} text="Role-based learning paths"/>
                  <FeatureBadge icon={Globe} text="Global GMP standards"/>
                </div>
              </div>

              <div className="border rounded-2xl bg-white shadow-sm overflow-hidden">
                <div className="p-4 border-b bg-gradient-to-br from-slate-50 to-white">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Scale className="h-4 w-4 text-blue-600"/>
                    Legal & Compliance
                  </h3>
                </div>
                <div className="p-4">
                  <Link
                    to="/terms"
                    target="_blank"
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors text-xs text-slate-700"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-slate-400"/>
                      View Terms & Conditions
                    </span>
                    <ExternalLink className="h-3 w-3 text-slate-400"/>
                  </Link>

                  <p className="text-[9px] text-slate-500 mt-2 px-2">
                    Version 2.1.0 • Last updated Feb 2026 • GMP aligned
                  </p>

                  <div className="mt-3 pt-3 border-t border-dashed">
                    <p className="text-[8px] text-slate-500 flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-blue-600"/>
                      Terms acceptance recorded in database with IP, user agent, and timestamp
                    </p>
                  </div>
                </div>
              </div>

              <div className="border rounded-2xl bg-slate-50 p-4">
                <h4 className="text-xs font-semibold text-slate-900 mb-3">Quick links</h4>
                <div className="space-y-2">
                  <Link
                    to="/pricing"
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-white transition-colors text-xs text-slate-700"
                  >
                    View pricing plans
                    <ChevronRight className="h-3 w-3 text-slate-400"/>
                  </Link>
                  <Link
                    to="/contact"
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-white transition-colors text-xs text-slate-700"
                  >
                    Contact support
                    <ChevronRight className="h-3 w-3 text-slate-400"/>
                  </Link>
                </div>
              </div>

              <div className="text-[10px] text-slate-500 p-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-3 w-3 text-blue-600 mt-0.5 flex-shrink-0"/>
                  <span>
                    GxP aligned • Controlled access • Audit-friendly workflows • User profiles auto-created via server triggers • Terms acceptance recorded in database with IP and timestamp
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}