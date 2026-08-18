// src/components/Login.jsx
import React,{useEffect,useMemo,useState}from"react";
import {useNavigate,useLocation,Link}from"react-router-dom";
import toast from"react-hot-toast";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ShieldCheck,
  UserPlus2,
  Receipt,
  ArrowRight,
  Info,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Fingerprint,
  Key,
  Shield,
  Globe,
  ChevronRight,
  Star,
  Zap,
  BookOpen,
  Award
}from"lucide-react";

import {useAuth}from"../contexts/AuthContext";
import {supabase}from"../utils/supabaseClient";
import logo from"../assets/logo.png";

import PublicHeader from"./public/PublicHeader";
import Button from"./ui/button";
import Input from"./ui/input";
import Label from"./ui/label";
import {Card,CardContent,CardHeader,CardTitle,CardDescription}from"./ui/card";

const safeTrim=(v)=>String(v??"").trim();

const Pill=({children,variant="default",className=""})=>{
  const cls=variant==="blue"
    ?"bg-blue-50 text-blue-800 border-blue-200"
    :variant==="emerald"
      ?"bg-emerald-50 text-emerald-800 border-emerald-200"
      :variant==="amber"
        ?"bg-amber-50 text-amber-900 border-amber-200"
        :variant==="purple"
          ?"bg-purple-50 text-purple-800 border-purple-200"
          :variant==="rose"
            ?"bg-rose-50 text-rose-800 border-rose-200"
            :"bg-white text-slate-700 border-slate-200";
  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

export default function Login(){
  const navigate=useNavigate();
  const location=useLocation();
  const {session,login}=useAuth();

  const[email,setEmail]=useState("");
  const[password,setPassword]=useState("");
  const[showPwd,setShowPwd]=useState(false);
  const[error,setError]=useState("");
  const[loading,setLoading]=useState(false);
  const[resetBusy,setResetBusy]=useState(false);
  const[remember,setRemember]=useState(true);
  const[focusedField,setFocusedField]=useState(null);

  const from=useMemo(()=>{
    const s=location.state||{};
    return s?.from||"/dashboard";
  },[location.state]);

  const confirmed=useMemo(()=>{
    const sp=new URLSearchParams(location.search||"");
    return sp.get("confirmed")==="1";
  },[location.search]);

  const isRecoveryFlow=useMemo(()=>{
    const p=location.pathname;
    if(p==="/update-password"||p==="/reset-password") return true;

    const sp=new URLSearchParams(location.search||"");
    if(sp.get("type")==="recovery") return true;
    if(sp.get("code")) return true;

    const h=String(window.location.hash||"");
    if(/access_token=/.test(h)||/refresh_token=/.test(h)||/type=recovery/.test(h)) return true;

    return false;
  },[location.pathname,location.search]);

  useEffect(()=>{
    const cameFromLogout=Boolean(location.state?.fromLogout);

    if(isRecoveryFlow) return;

    if(session&&!cameFromLogout){
      navigate("/guard",{replace:true,state:{from}});
      return;
    }

    if(cameFromLogout){
      navigate(location.pathname,{replace:true,state:{}});
    }
  },[session,navigate,location.pathname,location.state,from,isRecoveryFlow]);

  const handleLogin=async(e)=>{
    e.preventDefault();
    setError("");

    const cleanEmail=safeTrim(email);
    const cleanPassword=safeTrim(password);

    if(!cleanEmail||!cleanPassword){
      const msg="Please enter both your email address and password.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    try{
      const ok=await toast.promise(
        login({email:cleanEmail,password:cleanPassword}),
        {
          loading:"Signing you in securely...",
          success:(result)=>result
            ?"Login successful. Redirecting to your dashboard..."
            :"Invalid email or password. Please try again.",
          error:(err)=>err?.message||"We could not sign you in right now. Please try again."
        }
      );

      if(ok){
        setError("");
        navigate("/guard",{replace:true,state:{from}});
        return;
      }

      setError("Invalid email or password.");
    }catch(err){
      const msg=err?.message||"Login failed. Please try again.";
      setError(msg);
    }finally{
      setLoading(false);
    }
  };

  const handleForgotPassword=async()=>{
    const em=safeTrim(email);

    if(!em){
      toast.error("Please enter your email address first.");
      return;
    }

    const redirectTo=import.meta.env.VITE_APP_URL
      ?`${import.meta.env.VITE_APP_URL}/update-password`
      :"http://localhost:5173/update-password";

    setResetBusy(true);
    try{
      await toast.promise(
        (async()=>{
          const {error:err}=await supabase.auth.resetPasswordForEmail(em,{redirectTo});
          if(err) throw err;
          return true;
        })(),
        {
          loading:"Sending your password reset link...",
          success:"Password reset email sent. Please check your inbox and spam folder.",
          error:(err)=>err?.message||"We could not send the password reset email right now."
        }
      );
    }finally{
      setResetBusy(false);
    }
  };

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Secure Login"/>

      <div className="relative overflow-hidden min-h-[calc(100vh-73px)] flex items-center">
        <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl"/>
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-96 w-96 rounded-full bg-indigo-400/10 blur-3xl"/>

        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:`url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%239C92AC' fill-opacity='0.02'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
          }}
        />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-start">
            <div className="w-full max-w-md mx-auto lg:mx-0 lg:justify-self-end">
              <Card className="w-full border-slate-200/70 shadow-2xl backdrop-blur supports-[backdrop-filter]:bg-white/80 rounded-2xl overflow-hidden">
                <div className="relative h-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600"/>

                <CardHeader className="text-center pb-2 pt-6">
                  <div className="mx-auto mb-3 relative">
                    <div className="absolute inset-0 bg-blue-500/20 blur-xl rounded-full"/>
                    <img src={logo} alt="DigitizerX logo" className="h-16 w-auto relative z-10"/>
                  </div>

                  <CardTitle className="text-3xl font-extrabold tracking-tight">
                    <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                      Welcome Back
                    </span>
                  </CardTitle>

                  <CardDescription className="mt-1 text-slate-500 text-xs">
                    Secure GMP-compliant access portal
                  </CardDescription>

                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <Pill variant="blue" className="text-[8px]">
                      <Shield className="h-2.5 w-2.5"/>
                      21 CFR Part 11
                    </Pill>
                    <Pill variant="purple" className="text-[8px]">
                      <Cpu className="h-2.5 w-2.5"/>
                      GAMP 5
                    </Pill>
                    <Pill variant="emerald" className="text-[8px]">
                      <Fingerprint className="h-2.5 w-2.5"/>
                      MFA Ready
                    </Pill>
                  </div>
                </CardHeader>

                  <CardContent className="pt-4 pb-6">
                  {confirmed?(
                    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 flex-shrink-0"/>
                      <span>Email confirmed successfully. Please sign in to continue.</span>
                    </div>
                  ):null}

                  <div className="mb-5 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/50 px-4 py-3 text-xs">
                    <div className="flex gap-3">
                      <div className="h-8 w-8 rounded-lg bg-blue-100 grid place-items-center flex-shrink-0">
                        <Info className="h-4 w-4 text-blue-700"/>
                      </div>
                      <div>
                        <span className="font-semibold text-blue-900 block mb-0.5">Secure Access</span>
                        <span className="text-blue-800/80 text-[10px] leading-relaxed">
                          Sign in with your credentials. We'll verify your subscription and role-based permissions automatically.
                        </span>
                      </div>
                    </div>
                  </div>

                  {error?(
                    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 flex-shrink-0"/>
                      <span>{error}</span>
                    </div>
                  ):null}

                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-xs font-medium text-slate-700 flex items-center justify-between">
                        <span>Email Address</span>
                        {focusedField==="email"?<span className="text-[8px] text-blue-600">required</span>:null}
                      </Label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                          <Mail className={`h-4 w-4 transition-colors ${focusedField==="email"?"text-blue-600":"text-slate-400"}`}/>
                        </div>
                        <Input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e)=>setEmail(e.target.value)}
                          onFocus={()=>setFocusedField("email")}
                          onBlur={()=>setFocusedField(null)}
                          placeholder="you@company.com"
                          autoComplete="email"
                          required
                          disabled={loading}
                          className="pl-9 border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all"
                          aria-label="Email address"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="password" className="text-xs font-medium text-slate-700 flex items-center justify-between">
                        <span>Password</span>
                        {focusedField==="password"?<span className="text-[8px] text-blue-600">min. 8 characters</span>:null}
                      </Label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                          <Lock className={`h-4 w-4 transition-colors ${focusedField==="password"?"text-blue-600":"text-slate-400"}`}/>
                        </div>
                        <Input
                          id="password"
                          type={showPwd?"text":"password"}
                          value={password}
                          onChange={(e)=>setPassword(e.target.value)}
                          onFocus={()=>setFocusedField("password")}
                          onBlur={()=>setFocusedField(null)}
                          placeholder="Enter your password"
                          autoComplete="current-password"
                          required
                          disabled={loading}
                          className="pl-9 pr-10 border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all"
                          aria-label="Password"
                        />
                        <button
                          type="button"
                          onClick={()=>setShowPwd((v)=>!v)}
                          className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600 transition-colors"
                          aria-label={showPwd?"Hide password":"Show password"}
                        >
                          {showPwd?<EyeOff size={18}/>:<Eye size={18}/>}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="inline-flex select-none items-center gap-2 text-xs text-slate-600 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e)=>setRemember(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-colors cursor-pointer"
                        />
                        <span className="group-hover:text-slate-900 transition-colors">Remember me</span>
                      </label>

                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={resetBusy}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline transition-all flex items-center gap-1 disabled:opacity-60"
                      >
                        <Key className="h-3 w-3"/>
                        {resetBusy?"Sending...":"Forgot Password?"}
                      </button>
                    </div>

                    <Button
                      type="submit"
                      disabled={loading}
                      className="group w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-white font-medium shadow-lg shadow-blue-600/20 transition-all hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl hover:shadow-blue-600/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-70"
                    >
                      {loading?(
                        <span className="flex items-center gap-2">
                          <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/>
                          Signing in...
                        </span>
                      ):(
                        <span className="flex items-center gap-2">
                          Sign In
                          <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform"/>
                        </span>
                      )}
                    </Button>

                    <div className="pt-3 flex flex-wrap items-center justify-center gap-3 text-[9px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3"/>
                        GxP Compliant
                      </span>
                      <span className="w-1 h-1 rounded-full bg-slate-300"/>
                      <span className="flex items-center gap-1">
                        <Fingerprint className="h-3 w-3"/>
                        Audit Ready
                      </span>
                      <span className="w-1 h-1 rounded-full bg-slate-300"/>
                      <span className="flex items-center gap-1">
                        <Globe className="h-3 w-3"/>
                        21 CFR Part 11
                      </span>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            <div className="w-full max-w-md mx-auto lg:mx-0 lg:justify-self-start space-y-5">
              <div className="rounded-2xl border border-slate-200/70 bg-white/90 shadow-xl backdrop-blur-sm overflow-hidden">
                <div className="p-6 bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
                  <div className="flex items-center gap-2 mb-2">
                    <Star className="h-5 w-5 text-yellow-300"/>
                    <span className="text-sm font-semibold">New to DigitizerX?</span>
                  </div>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    Join thousands of pharma professionals mastering GMP workflows with our industrial simulation platform.
                  </p>
                </div>

                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Link
                      to="/register"
                      className="group relative overflow-hidden rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 p-4 text-white hover:from-blue-700 hover:to-indigo-700 transition-all shadow-md"
                    >
                      <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full translate-x-8 -translate-y-8 group-hover:scale-150 transition-transform"/>
                      <UserPlus2 className="h-6 w-6 mb-2"/>
                      <div className="text-base font-semibold">Create Account</div>
                      <div className="text-[10px] text-white/80 mt-1">Free starter plan available</div>
                    </Link>

                    <Link
                      to="/pricing"
                      className="group rounded-xl border-2 border-slate-200 bg-white p-4 hover:border-blue-200 hover:shadow-md transition-all"
                    >
                      <Receipt className="h-6 w-6 text-slate-700 mb-2 group-hover:text-blue-600 transition-colors"/>
                      <div className="text-base font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">View Plans</div>
                      <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
                        Starter • Pro • Enterprise
                        <ChevronRight className="h-3 w-3 group-hover:translate-x-1 transition-transform"/>
                      </div>
                    </Link>
                  </div>

                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Shield className="h-3 w-3 text-blue-600"/>
                      Public preview available
                    </span>
                    <Link to="/marketing" className="text-blue-600 hover:underline flex items-center gap-1">
                      Learn more about DigitizerX
                      <ArrowRight className="h-3 w-3"/>
                    </Link>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white/80 p-4 backdrop-blur-sm">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100 mb-2">
                    <BookOpen className="h-4 w-4 text-blue-700"/>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900">Learning Mode</h3>
                  <p className="text-[9px] text-slate-500 mt-1">Step-by-step GMP tutorials for beginners</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white/80 p-4 backdrop-blur-sm">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-50 to-green-50 grid place-items-center border border-emerald-100 mb-2">
                    <Cpu className="h-4 w-4 text-emerald-700"/>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900">Simulation Mode</h3>
                  <p className="text-[9px] text-slate-500 mt-1">Real industrial scenarios with audit trails</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white/80 p-4 backdrop-blur-sm">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-50 to-orange-50 grid place-items-center border border-amber-100 mb-2">
                    <Award className="h-4 w-4 text-amber-700"/>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900">Certification</h3>
                  <p className="text-[9px] text-slate-500 mt-1">Industry-recognized GMP certifications</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white/80 p-4 backdrop-blur-sm">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-50 to-pink-50 grid place-items-center border border-purple-100 mb-2">
                    <Zap className="h-4 w-4 text-purple-700"/>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900">Role-Based Access</h3>
                  <p className="text-[9px] text-slate-500 mt-1">Tailored permissions for your role</p>
                </div>
              </div>

              <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white">
                <div className="flex items-start gap-3">
                  <Shield className="h-8 w-8 text-blue-400 flex-shrink-0"/>
                  <div>
                    <p className="text-[10px] text-slate-300 leading-relaxed">
                      "DigitizerX transformed how we train our QA team. The GMP simulations are incredibly realistic."
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-5 w-5 rounded-full bg-blue-500/20 flex items-center justify-center text-[8px] font-bold text-blue-300">
                        JD
                      </div>
                      <div>
                        <p className="text-[8px] font-semibold">Jane Doe, QA Manager</p>
                        <p className="text-[7px] text-slate-400">PharmaCorp</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 text-[9px] text-slate-400">
                <Link to="/marketing" className="hover:text-blue-600 transition-colors">Overview</Link>
                <span className="w-1 h-1 rounded-full bg-slate-300"/>
                <Link to="/pricing" className="hover:text-blue-600 transition-colors">Pricing</Link>
                <span className="w-1 h-1 rounded-full bg-slate-300"/>
                <Link to="/contact" className="hover:text-blue-600 transition-colors">Contact</Link>
                <span className="w-1 h-1 rounded-full bg-slate-300"/>
                <Link to="/terms" className="hover:text-blue-600 transition-colors">Terms</Link>
              </div>

              <div className="text-center">
                <p className="text-[8px] text-slate-400">
                  © {new Date().getFullYear()} DigitizerX Technologies • v2.1.0
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}