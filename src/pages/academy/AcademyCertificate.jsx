// src/pages/academy/AcademyCertificate.jsx
import React,{useEffect,useMemo,useState,useCallback,useRef}from"react";
import {useNavigate,Link,useLocation}from"react-router-dom";
import {ArrowLeft,ArrowRight,CheckCircle2,Download,Loader2,Printer,AlertTriangle,Award,Shield,Calendar,Hash,Building2,User2,Target,CheckSquare}from"lucide-react";
import toast from"react-hot-toast";

import PublicHeader from"../../components/public/PublicHeader";
import {useAuth}from"../../contexts/AuthContext";
import {supabase}from"../../utils/supabaseClient";

const cx=(...a)=>a.filter(Boolean).join(" ");

const REQUIRED_KEYS=["gmp","alcoa","gamp5","csv","part11","gdp","gxp"];

// ✅ Brand
const LOGO_URL="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png";
const BRAND_NAME="DigitizerX";
const BRAND_DOMAIN="digitizerx.space";

const DOMAIN_LABELS={
  gmp:"GMP",
  alcoa:"ALCOA+",
  gamp5:"GAMP5",
  csv:"CSV",
  part11:"21 CFR Part 11",
  gdp:"GDP",
  gxp:"GxP",
};

async function getUid(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session?.user?.id||null;
}

async function fetchProfile(uid){
  const {data,error}=await supabase
    .from("user_profiles")
    .select("first_name,last_name,company_name,designation,department,email,employee_id")
    .eq("user_id",uid)
    .maybeSingle();
  if(error) throw error;
  return data||null;
}

async function fetchStatus(uid){
  const {data,error}=await supabase
    .from("pro_training_status")
    .select("user_id,training_completed,final_score,completed_at,updated_at")
    .eq("user_id",uid)
    .maybeSingle();
  if(error) throw error;
  return data||{user_id:uid,training_completed:false,final_score:null,completed_at:null};
}

async function fetchCertifiedCount(uid){
  const {data,error}=await supabase
    .from("pro_training_progress")
    .select("module_key,certified")
    .eq("user_id",uid)
    .in("module_key",REQUIRED_KEYS);
  if(error) throw error;

  let c=0;
  for(const r of (data||[])){
    if(r?.certified) c+=1;
  }
  return{count:c,total:REQUIRED_KEYS.length};
}

async function issueFinalIfEligible(uid){
  const {count,total}=await fetchCertifiedCount(uid);
  if(count!==total) return{eligible:false,count,total};

  const cur=await fetchStatus(uid);
  const now=new Date().toISOString();

  const finalScore=Number(cur?.final_score);
  const safeScore=Number.isFinite(finalScore)?finalScore:100;

  const {error}=await supabase
    .from("pro_training_status")
    .upsert({
      user_id:uid,
      training_completed:true,
      final_score:safeScore,
      completed_at:cur?.completed_at||now,
      updated_at:now,
    },{onConflict:"user_id"});
  if(error) throw error;

  return{eligible:true,count,total,finalScore:safeScore};
}

function shortId(uid){
  const s=String(uid||"").replace(/-/g,"");
  return s.slice(0,10).toUpperCase();
}

function fmtDateTime(iso){
  if(!iso) return"-";
  const d=new Date(iso);
  if(Number.isNaN(d.getTime())) return"-";
  return d.toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric"});
}

function formatDateForDisplay(iso){
  if(!iso) return"-";
  const d=new Date(iso);
  if(Number.isNaN(d.getTime())) return"-";
  return d.toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric"});
}

async function fetchAsDataUrl(url){
  const res=await fetch(url,{mode:"cors"});
  if(!res.ok) throw new Error("Logo fetch failed");
  const blob=await res.blob();

  return await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result||""));
    reader.onerror=()=>reject(new Error("Logo convert failed"));
    reader.readAsDataURL(blob);
  });
}

export default function AcademyCertificate(){
  const navigate=useNavigate();
  const location=useLocation();
  const {refreshEntitlements}=useAuth();

  const certRef=useRef(null);
  const printRef=useRef(null);

  const[loading,setLoading]=useState(true);
  const[profile,setProfile]=useState(null);
  const[status,setStatus]=useState(null);
  const[elig,setElig]=useState({count:0,total:REQUIRED_KEYS.length,eligible:false});
  const[issuing,setIssuing]=useState(false);

  const returnTarget=useMemo(()=>{
    const raw=location?.state?.from;
    const s=String(raw||"").trim();
    if(!s.startsWith("/")) return"/dashboard";
    if(s.startsWith("//")) return"/dashboard";
    return s;
  },[location?.state]);

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const uid=await getUid();
      if(!uid) throw new Error("Missing session");

      const[p,s,e]=await Promise.all([
        fetchProfile(uid),
        fetchStatus(uid),
        fetchCertifiedCount(uid),
      ]);

      setProfile(p);
      setStatus(s);
      setElig({eligible:e.count===e.total,count:e.count,total:e.total});
      setLoading(false);
    }catch(e){
      toast.error(e?.message||"Failed to load certificate");
      setLoading(false);
    }
  },[]);

  useEffect(()=>{load();},[load]);

  async function getImageDims(dataUrl){
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve({w:img.naturalWidth||1,h:img.naturalHeight||1});
      img.onerror=()=>reject(new Error("Image load failed"));
      img.src=dataUrl;
    });
  }

  const handlePrint=useCallback(()=>{
    const printContent=printRef.current;
    if(!printContent) return;

    const originalContents=document.body.innerHTML;

    const printStyles=`
      <style>
        @media print {
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            margin: 0;
            padding: 20px;
            background: white;
          }
          .print-only { display: block !important; }
          .no-print { display: none !important; }
          .certificate-container {
            max-width: 100%;
            page-break-after: avoid;
            page-break-inside: avoid;
            border: 2px solid #005293 !important;
          }
          .bg-gradient-to-r {
            background: #005293 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .bg-blue-600, .bg-blue-700, .bg-blue-800 {
            background: #005293 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .text-white { color: white !important; }
          .border-blue-600 { border-color: #005293 !important; }
          .border-blue-200 { border-color: #cbd5e1 !important; }
        }
      </style>
    `;

    document.body.innerHTML=printStyles+printContent.outerHTML;
    window.print();
    document.body.innerHTML=originalContents;
    window.location.reload();
  },[]);

  const canShow=!!status?.training_completed;

  const certId=useMemo(()=>{
    const uid=status?.user_id||null;
    return uid?`DX-PRO-${shortId(uid)}`:"DX-PRO";
  },[status]);

  const fullName=useMemo(()=>{
    const fn=String(profile?.first_name||"").trim();
    const ln=String(profile?.last_name||"").trim();
    return`${fn} ${ln}`.trim()||"User";
  },[profile]);

  const company=useMemo(()=>{
    return String(profile?.company_name||BRAND_NAME).trim()||BRAND_NAME;
  },[profile]);

  const metaLine=useMemo(()=>{
    const des=String(profile?.designation||"").trim();
    const dep=String(profile?.department||"").trim();
    const emp=String(profile?.employee_id||"").trim();
    const parts=[emp,des,dep].filter(Boolean);
    return parts.length?parts.join(" • "):"";
  },[profile]);

  const completedAtLabel=useMemo(()=>{
    return fmtDateTime(status?.completed_at);
  },[status]);

  const completedAtShort=useMemo(()=>{
    return formatDateForDisplay(status?.completed_at);
  },[status]);

  const domainsLabel=useMemo(()=>{
    return REQUIRED_KEYS.map((k)=>(DOMAIN_LABELS[k]||String(k).toUpperCase())).join(" • ");
  },[]);

  const scoreValue=useMemo(()=>{
    const n=Number(status?.final_score);
    return Number.isFinite(n)?String(n):"-";
  },[status]);

  const tryIssue=useCallback(async()=>{
    setIssuing(true);
    try{
      const uid=await getUid();
      if(!uid) throw new Error("Missing session");

      const r=await issueFinalIfEligible(uid);
      if(!r.eligible){
        toast.error(`Certificate locked: certified ${r.count}/${r.total} modules`);
        setElig({eligible:false,count:r.count,total:r.total});
        setIssuing(false);
        return;
      }

      try{
        const s=await fetchStatus(uid);
        setStatus(s);
      }catch{}

      try{
        await refreshEntitlements?.({force:true,poll:true,silent:true});
      }catch{}

      try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
      try{window.dispatchEvent(new Event("dx-subscription-refresh"));}catch{}
      try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
      try{window.dispatchEvent(new Event("dx-training-refresh"));}catch{}

      toast.success("Certificate issued successfully");

      setIssuing(false);
      navigate(returnTarget,{replace:true});
      return;
    }catch(e){
      toast.error(e?.message||"Issue failed");
      setIssuing(false);
    }
  },[navigate,refreshEntitlements,returnTarget]);

  const downloadPdf=useCallback(async()=>{
    try{
      const mod=await import("jspdf");
      const {jsPDF}=mod;

      const doc=new jsPDF({orientation:"portrait",unit:"pt",format:"a4"});
      const W=doc.internal.pageSize.getWidth();
      const H=doc.internal.pageSize.getHeight();

      const pad=44;
      const x=pad;
      const y=pad;
      const w=W-(pad*2);
      const h=H-(pad*2);

      const PRIMARY_BLUE=[0,82,147];
      const SECONDARY_BLUE=[0,103,184];
      const LIGHT_BLUE=[240,248,255];
      const DARK_BLUE=[0,45,85];
      const INK=[33,33,33];
      const MUTED=[100,116,139];
      const HAIR=[226,232,240];
      const PAPER=[255,255,255];
      const GOLD=[207,170,87];

      doc.setFillColor(255,255,255);
      doc.rect(0,0,W,H,"F");

      doc.setDrawColor(...PRIMARY_BLUE);
      doc.setLineWidth(1.2);
      doc.roundedRect(x,y,w,h,16,16,"S");

      doc.setDrawColor(...SECONDARY_BLUE);
      doc.setLineWidth(0.6);
      doc.roundedRect(x+6,y+6,w-12,h-12,12,12,"S");

      doc.setDrawColor(...GOLD);
      doc.setLineWidth(1.2);
      const cornerSize=24;
      doc.line(x+8,y+8,x+cornerSize,y+8);
      doc.line(x+8,y+8,x+8,y+cornerSize);
      doc.line(x+w-8,y+8,x+w-cornerSize,y+8);
      doc.line(x+w-8,y+8,x+w-8,y+cornerSize);
      doc.line(x+8,y+h-8,x+cornerSize,y+h-8);
      doc.line(x+8,y+h-8,x+8,y+h-cornerSize);
      doc.line(x+w-8,y+h-8,x+w-cornerSize,y+h-8);
      doc.line(x+w-8,y+h-8,x+w-8,y+h-cornerSize);

      doc.setTextColor(PRIMARY_BLUE[0],PRIMARY_BLUE[1],PRIMARY_BLUE[2]);
      doc.setFont("helvetica","bold");
      doc.setFontSize(48);
      if(doc.setGState){
        doc.setGState(new doc.GState({opacity:0.02}));
      }
      doc.text("GMP",W/2,H/2-30,{align:"center",angle:0,renderingMode:"fill"});
      doc.text("CERTIFIED",W/2,H/2+20,{align:"center",angle:0,renderingMode:"fill"});
      if(doc.setGState){
        doc.setGState(new doc.GState({opacity:1}));
      }

      doc.setFillColor(...PRIMARY_BLUE);
      doc.rect(x,y,w,80,"F");

      try{
        const logoDataUrl=await fetchAsDataUrl(LOGO_URL);
        const dims=await getImageDims(logoDataUrl);
        const targetH=45;
        const aspect=dims.w/dims.h;
        const targetW=Math.min(200,Math.round(targetH*aspect));
        doc.addImage(logoDataUrl,"PNG",x+20,y+18,targetW,targetH);
      }catch{
        doc.setTextColor(255,255,255);
        doc.setFont("helvetica","bold");
        doc.setFontSize(22);
        doc.text(BRAND_NAME,x+20,y+45);
      }

      doc.setTextColor(255,255,255);
      doc.setFont("helvetica","bold");
      doc.setFontSize(12);
      doc.text(certId,x+w-20,y+32,{align:"right"});

      doc.setFont("helvetica","normal");
      doc.setFontSize(9);
      doc.text("Certificate of Completion",x+w-20,y+52,{align:"right"});

      doc.setDrawColor(255,255,255,0.3);
      doc.setLineWidth(0.5);
      doc.line(x+15,y+90,x+w-15,y+90);

      let cy=y+120;

      doc.setTextColor(...PRIMARY_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(24);
      doc.text("PROFESSIONAL READINESS",x+20,cy);

      cy+=24;
      doc.setTextColor(...DARK_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(18);
      doc.text("CERTIFICATE",x+20,cy);

      cy+=28;
      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(10);
      const subtitleText="This is to certify that the individual named below has successfully completed the mandatory DigitizerX Pro Academy training program and demonstrated proficiency in GxP compliance requirements.";
      const subtitleLines=doc.splitTextToSize(subtitleText,w-40);
      doc.text(subtitleLines,x+20,cy);

      cy+=(subtitleLines.length*14)+20;

      doc.setFillColor(255,255,255);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.setLineWidth(0.6);
      doc.roundedRect(x+12,cy,w-24,90,8,8,"FD");

      doc.setTextColor(...DARK_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      doc.text("RECIPIENT DETAILS",x+24,cy+20);

      doc.setTextColor(...INK);
      doc.setFont("helvetica","bold");
      doc.setFontSize(20);
      doc.text(fullName,x+24,cy+45);

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(11);
      doc.text(company,x+24,cy+65);

      if(metaLine){
        doc.setTextColor(PRIMARY_BLUE[0],PRIMARY_BLUE[1],PRIMARY_BLUE[2]);
        doc.setFont("helvetica","italic");
        doc.setFontSize(9);
        doc.text(metaLine,x+24,cy+82);
      }

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(9);
      doc.text("Issue Date:",x+w-120,cy+25);
      doc.setTextColor(...INK);
      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      doc.text(completedAtShort,x+w-120,cy+40);

      cy+=110;

      doc.setFillColor(255,255,255);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.roundedRect(x+12,cy,w-24,110,8,8,"FD");

      doc.setTextColor(...DARK_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      doc.text("ASSESSMENT RESULTS",x+24,cy+20);

      doc.setFillColor(...LIGHT_BLUE);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.roundedRect(x+24,cy+28,90,55,6,6,"FD");

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(9);
      doc.text("Final Score",x+34,cy+43);

      doc.setTextColor(...PRIMARY_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(24);
      doc.text(`${scoreValue}%`,x+34,cy+70);

      doc.setTextColor(...DARK_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      doc.text("Domains Certified:",x+130,cy+38);

      let moduleX=x+130;
      let moduleY=cy+55;

      REQUIRED_KEYS.forEach((key,index)=>{
        const label=DOMAIN_LABELS[key]||String(key).toUpperCase();
        doc.setFillColor(255,255,255);
        doc.setDrawColor(...SECONDARY_BLUE);
        doc.roundedRect(moduleX,moduleY,80,16,3,3,"FD");

        doc.setTextColor(...PRIMARY_BLUE);
        doc.setFont("helvetica","bold");
        doc.setFontSize(8);
        doc.text(label,moduleX+8,moduleY+11);

        moduleY+=20;
        if((index+1)%4===0){
          moduleX+=85;
          moduleY=cy+55;
        }
      });

      cy+=130;

      doc.setFillColor(255,255,255);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.roundedRect(x+12,cy,w-24,60,8,8,"FD");

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","italic");
      doc.setFontSize(9);
      const complianceText="This certificate confirms compliance with GMP, GAMP5, 21 CFR Part 11, and related regulatory requirements. All training records are maintained electronically and are available for audit.";
      const complianceLines=doc.splitTextToSize(complianceText,w-60);
      doc.text(complianceLines,x+24,cy+18);

      cy+=80;

      doc.setFillColor(255,255,255);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.roundedRect(x+12,cy,w-24,70,8,8,"FD");

      doc.setDrawColor(...GOLD);
      doc.setLineWidth(1);
      doc.line(x+24,cy+30,x+160,cy+30);

      doc.setTextColor(...PRIMARY_BLUE);
      doc.setFont("times","italic");
      doc.setFontSize(16);
      doc.text("DigitizerX",x+24,cy+26);

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(8);
      doc.text("Authorized Signature",x+24,cy+40);

      doc.setFillColor(...LIGHT_BLUE);
      doc.setDrawColor(...SECONDARY_BLUE);
      doc.roundedRect(x+w-180,cy+10,140,50,6,6,"FD");

      doc.setTextColor(...DARK_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(9);
      doc.text("VERIFICATION",x+w-170,cy+25);

      doc.setTextColor(...PRIMARY_BLUE);
      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      doc.text(BRAND_DOMAIN,x+w-170,cy+40);

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(7);
      doc.text(`ID: ${certId.slice(-8)}`,x+w-170,cy+52);

      doc.setDrawColor(...SECONDARY_BLUE);
      doc.setLineWidth(0.5);
      doc.line(x+20,y+h-35,x+w-20,y+h-35);

      doc.setTextColor(...MUTED);
      doc.setFont("helvetica","normal");
      doc.setFontSize(7);
      doc.text(`${BRAND_NAME} • GMP Certified Training • ${certId} • ${completedAtShort}`,W/2,y+h-18,{align:"center"});

      doc.save(`${certId}.pdf`);
      toast.success("PDF downloaded successfully");
    }catch(e){
      console.error("PDF generation error:",e);
      toast.error("Download failed");
    }
  },[certId,completedAtShort,fullName,company,metaLine,scoreValue]);

  if(loading){
    return(
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border border-blue-200 bg-white/80 backdrop-blur p-8 flex items-center gap-3 text-blue-700 shadow-lg">
            <Loader2 className="h-6 w-6 animate-spin"/>
            <span className="text-sm font-medium">Loading certificate data...</span>
          </div>
        </div>
      </div>
    );
  }

  if(!canShow){
    return(
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border border-blue-200 bg-white/90 backdrop-blur p-8 shadow-xl">
            <div className="flex items-center gap-3 text-amber-600 mb-4">
              <AlertTriangle className="h-8 w-8"/>
              <h2 className="text-xl font-semibold text-slate-900">Certificate Locked</h2>
            </div>

            <div className="bg-blue-50 rounded-xl p-6 border border-blue-200 mb-6">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-blue-800">Training Progress</span>
                <span className="text-sm font-bold text-blue-900">{elig.count}/{elig.total} Modules</span>
              </div>
              <div className="w-full bg-blue-200 rounded-full h-2.5">
                <div
                  className="bg-blue-600 h-2.5 rounded-full transition-all duration-500"
                  style={{width:`${(elig.count/elig.total)*100}%`}}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={!elig.eligible||issuing}
                onClick={tryIssue}
                className={cx(
                  "inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-medium transition-all",
                  elig.eligible
                    ?"bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-lg hover:shadow-xl"
                    :"bg-slate-100 text-slate-500 cursor-not-allowed border border-slate-200"
                )}
              >
                {issuing?<><Loader2 className="h-4 w-4 animate-spin"/> Issuing Certificate...</>:<><Award className="h-4 w-4"/> Generate Certificate</>}
              </button>

              <button
                type="button"
                onClick={()=>navigate("/academy")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-6 py-3 text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors"
              >
                <ArrowLeft className="h-4 w-4"/> Continue Training
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-500 flex items-center gap-1">
              <Shield className="h-3 w-3"/>
              Complete all required modules to unlock your GMP-compliant certificate
            </p>
          </div>
        </div>
      </div>
    );
  }

  return(
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      <PublicHeader badge="Pro Academy"/>

      <div ref={printRef} className="print-only hidden">
        <div className="certificate-container bg-white rounded-3xl border-2 border-blue-600 overflow-hidden max-w-4xl mx-auto">
          <div className="bg-gradient-to-r from-blue-800 to-blue-600 px-8 py-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 bg-white/20 rounded-xl flex items-center justify-center">
                  <img src={LOGO_URL} alt="DigitizerX" className="h-10 w-auto" />
                </div>
                <div>
                  <h1 className="text-white text-2xl font-bold">DigitizerX</h1>
                  <p className="text-blue-100 text-sm">GMP Certified Training Program</p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-blue-200 text-xs">Certificate ID</div>
                <div className="text-white font-mono text-lg font-bold">{certId}</div>
              </div>
            </div>
          </div>

          <div className="h-1 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-400"/>

          <div className="px-8 py-10">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold text-blue-900 mb-2">PROFESSIONAL READINESS</h2>
              <h3 className="text-2xl font-semibold text-blue-700 border-b-2 border-blue-200 pb-4 inline-block px-12">
                CERTIFICATE OF COMPLETION
              </h3>
            </div>

            <div className="border border-blue-200 rounded-xl p-6 mb-6">
              <p className="text-xs text-blue-600 font-medium mb-1">Presented to</p>
              <h4 className="text-2xl font-bold text-slate-900 mb-1">{fullName}</h4>
              <p className="text-sm text-slate-600">{company}</p>
              {metaLine&&<p className="mt-2 text-xs text-blue-600">{metaLine}</p>}
              <p className="mt-2 text-sm text-slate-500">Issue Date: {completedAtShort}</p>
            </div>

            <div className="grid md:grid-cols-2 gap-6 mb-6">
              <div className="bg-blue-600 rounded-xl p-6 text-white">
                <p className="text-blue-100 text-sm mb-1">Final Assessment Score</p>
                <p className="text-4xl font-bold">{scoreValue}%</p>
              </div>

              <div className="border border-blue-200 rounded-xl p-6">
                <p className="text-sm font-medium text-blue-900 mb-3">Domains Certified</p>
                <div className="grid grid-cols-2 gap-2">
                  {REQUIRED_KEYS.map((key)=>(
                    <div key={key} className="flex items-center gap-1 text-xs">
                      <span className="text-green-600">✓</span>
                      <span className="text-slate-700">{DOMAIN_LABELS[key]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-blue-50 rounded-xl p-4 mb-6">
              <p className="text-xs text-slate-600">
                This certificate confirms compliance with GMP, GAMP5, 21 CFR Part 11 requirements.
                All training records are maintained electronically.
              </p>
            </div>

            <div className="border-t border-blue-200 pt-4">
              <div className="text-xl text-blue-800 font-serif">DigitizerX</div>
              <div className="w-48 h-0.5 bg-amber-400 mt-2 mb-1"/>
              <p className="text-xs text-slate-500">Authorized Signature</p>
            </div>
          </div>
        </div>
      </div>

      <div className="dx-no-print mx-auto max-w-5xl px-4 sm:px-6 py-10">
        <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white/90 backdrop-blur rounded-2xl border border-blue-200 p-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Award className="h-5 w-5 text-blue-600"/>
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">GMP Certificate Ready</h2>
              <p className="text-xs text-slate-600">Download or print your compliant certificate</p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-5 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors"
            >
              <Printer className="h-4 w-4"/> Print
            </button>
            <button
              type="button"
              onClick={downloadPdf}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-2.5 text-sm font-medium hover:from-blue-700 hover:to-indigo-700 shadow-md hover:shadow-lg transition-all"
            >
              <Download className="h-4 w-4"/> Download PDF
            </button>
          </div>
        </div>

        <div ref={certRef} className="bg-white rounded-3xl border-2 border-blue-600 shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-blue-800 to-blue-600 px-8 py-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 bg-white/20 rounded-xl backdrop-blur-sm flex items-center justify-center border border-white/30">
                  <img src={LOGO_URL} alt="DigitizerX" className="h-10 w-auto" />
                </div>
                <div>
                  <h1 className="text-white text-2xl font-bold tracking-tight">{BRAND_NAME}</h1>
                  <p className="text-blue-100 text-sm">GMP Certified Training Program</p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-blue-200 text-xs font-medium">Certificate ID</div>
                <div className="text-white font-mono text-lg font-bold tracking-wider">{certId}</div>
              </div>
            </div>
          </div>

          <div className="h-1 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-400"/>

          <div className="relative px-8 py-10">
            <div className="relative">
              <div className="text-center mb-8">
                <h2 className="text-3xl font-bold text-blue-900 mb-2">PROFESSIONAL READINESS</h2>
                <h3 className="text-2xl font-semibold text-blue-700 border-b-2 border-blue-200 pb-4 inline-block px-12">
                  CERTIFICATE OF COMPLETION
                </h3>
              </div>

              <div className="border border-blue-200 rounded-xl p-6 mb-6">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <User2 className="h-6 w-6 text-blue-700"/>
                  </div>
                  <div className="flex-1">
                    <p className="text-xs text-blue-600 font-medium uppercase tracking-wider mb-1">Presented to</p>
                    <h4 className="text-2xl font-bold text-slate-900 mb-1">{fullName}</h4>
                    <div className="flex items-center gap-3 text-sm text-slate-600">
                      <Building2 className="h-4 w-4"/>
                      <span>{company}</span>
                    </div>
                    {metaLine&&(
                      <p className="mt-2 text-xs text-blue-600 bg-blue-50 inline-block px-3 py-1 rounded-full">
                        {metaLine}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 flex items-center gap-1 justify-end">
                      <Calendar className="h-3 w-3"/> Issue Date
                    </p>
                    <p className="text-sm font-semibold text-blue-900">{completedAtShort}</p>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6 mb-6">
                <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl p-6 text-white shadow-lg">
                  <Target className="h-8 w-8 mb-3 opacity-80"/>
                  <p className="text-blue-100 text-sm mb-1">Final Assessment Score</p>
                  <p className="text-4xl font-bold mb-2">{scoreValue}%</p>
                  <p className="text-blue-200 text-xs">Passing Score: 80%</p>
                </div>

                <div className="border border-blue-200 rounded-xl p-6 bg-white">
                  <p className="text-sm font-medium text-blue-900 mb-3 flex items-center gap-2">
                    <CheckSquare className="h-4 w-4"/> Domains Certified
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {REQUIRED_KEYS.map((key)=>(
                      <div key={key} className="flex items-center gap-1 text-xs">
                        <CheckCircle2 className="h-3 w-3 text-green-600 flex-shrink-0"/>
                        <span className="text-slate-700">{DOMAIN_LABELS[key]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 rounded-xl p-5 border border-blue-200 mb-6">
                <div className="flex gap-3">
                  <Shield className="h-5 w-5 text-blue-700 flex-shrink-0 mt-0.5"/>
                  <div>
                    <p className="text-sm font-medium text-blue-900 mb-1">GMP Compliance Statement</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      This certificate confirms successful completion of GMP, GAMP5, 21 CFR Part 11, and related regulatory training.
                      The holder has demonstrated proficiency in quality management systems and regulatory compliance requirements.
                      All training records are maintained in accordance with ALCOA+ principles and are available for audit.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="border-t-2 border-blue-200 pt-4">
                  <div className="mb-2 font-serif text-xl text-blue-800">DigitizerX</div>
                  <div className="w-48 h-0.5 bg-amber-400 mb-2"/>
                  <p className="text-xs text-slate-500">Authorized Signature</p>
                  <p className="text-xs text-slate-400 mt-1">DigitizerX Compliance Officer</p>
                </div>

                <div className="border-l-2 border-blue-200 pl-6">
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <p className="text-xs font-medium text-blue-900 mb-2 flex items-center gap-1">
                      <Hash className="h-3 w-3"/> Verification
                    </p>
                    <p className="text-sm font-mono text-blue-700 mb-1">{BRAND_DOMAIN}</p>
                    <p className="text-xs text-slate-500">Use Certificate ID for online validation</p>
                    <p className="text-xs text-slate-400 mt-2">This certificate is electronically verified</p>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-blue-200 flex justify-between text-xs text-slate-500">
                <span>© {new Date().getFullYear()} {BRAND_NAME} - GMP Certified Training</span>
                <span className="font-mono">{certId}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row justify-between gap-3">
          <Link
            to="/academy"
            className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-5 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4"/> Back to Academy
          </Link>

          <button
            type="button"
            onClick={async()=>{
              try{
                await refreshEntitlements?.({force:true,poll:true,silent:true});
              }catch{}
              try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
              try{window.dispatchEvent(new Event("dx-subscription-refresh"));}catch{}
              try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
              navigate(returnTarget,{replace:true});
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-2.5 text-sm font-medium hover:from-blue-700 hover:to-indigo-700 shadow-md hover:shadow-lg transition-all"
          >
            Continue <ArrowRight className="h-4 w-4"/>
          </button>
        </div>
      </div>
    </div>
  );
}