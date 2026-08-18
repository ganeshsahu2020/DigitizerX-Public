import React,{useState,useMemo,useCallback}from "react";
import {
  Loader2,
  Save,
  Trash2,
  Printer,
  User,
  CheckCircle,
  XCircle,
  AlertTriangle,
  FileDown,
  RefreshCw,
  Scale,
  Ruler,
  Activity,
  Percent,
  ShieldCheck,
  FileSignature,
  BadgeCheck
}from "lucide-react";
import toast from "react-hot-toast";

const getLeastCountDigits=(val)=>{
  if(val==null)return 0;
  const s=String(val).trim();
  if(!s)return 0;
  const m=s.match(/e-(\d+)$/i);
  if(m)return Number(m[1]);
  const dot=s.indexOf(".");
  return dot===-1 ? 0 : s.length-dot-1;
};

const debug=(...args)=>{
  if(import.meta?.env?.DEV){
    console.log("[VerificationSubmission]",...args);
  }
};

const FieldShell=({icon:Icon,colorClass='text-blue-600',children})=>(
  <div className="relative">
    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
      <Icon className={`h-5 w-5 ${colorClass}`} aria-hidden="true" />
    </div>
    <div className="pl-10">{children}</div>
  </div>
);

const getUserDisplayName=(u)=>{
  if(!u)return "";
  return `${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email || "";
};

const formatDateTime=(iso)=>{
  if(!iso)return "-";
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return "-";
  return d.toLocaleString();
};

const sourceBadgeClass=(source)=>{
  if(source==="Gateway"){
    return "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-blue-100 text-blue-800 border-blue-200";
  }
  if(source==="Manual"){
    return "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-100 text-amber-800 border-amber-200";
  }
  return "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-gray-100 text-gray-700 border-gray-200";
};

const StatusBadge=({status,type="default"})=>{
  const getStyles=()=>{
    if(type==="verification"){
      return status==="verified"
        ? "bg-green-100 text-green-800 border-green-200"
        : "bg-yellow-100 text-yellow-800 border-yellow-200";
    }

    switch(status){
      case "Pass":
        return "bg-green-100 text-green-800 border-green-200";
      case "Fail":
        return "bg-red-100 text-red-800 border-red-200";
      case "Saved":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "Pending":
      case "pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      default:
        return "bg-gray-100 text-gray-600 border-gray-200";
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStyles()}`}>
      {status==="Pass" && <CheckCircle size={12} />}
      {status==="Fail" && <XCircle size={12} />}
      {type==="verification" && status==="verified" && <ShieldCheck size={12} />}
      {status}
    </span>
  );
};

const SignatureCard=({title,icon:Icon,data,tone="emerald"})=>{
  const toneMap={
    emerald:"border-emerald-200 bg-emerald-50 text-emerald-900",
    blue:"border-blue-200 bg-blue-50 text-blue-900"
  };
  const toneClass=toneMap[tone] || toneMap.emerald;

  return (
    <div className={`rounded-xl border p-4 ${toneClass}`}>
      <div className="flex items-center gap-2 mb-3">
        <Icon size={16} />
        <h4 className="text-sm font-semibold">{title}</h4>
      </div>

      <div className="space-y-1.5 text-sm">
        <p><span className="font-semibold">Name:</span> {data?.name || "-"}</p>
        <p><span className="font-semibold">Initials:</span> {data?.initials || "-"}</p>
        <p><span className="font-semibold">Email:</span> {data?.email || "-"}</p>
        <p><span className="font-semibold">Reason:</span> {data?.reason || "-"}</p>
        <p><span className="font-semibold">Signed At:</span> {formatDateTime(data?.signedAt)}</p>
      </div>
    </div>
  );
};

const VerificationSubmission=({
  isSaved=false,
  isVerified=false,
  verifierUserId="",
  setVerifierUserId=()=>{},
  availableUsers=[],
  userManagement=null,
  savePrimary=()=>{},
  verifySecondary=()=>{},
  clearForm=()=>{},
  deleteLog=()=>{},
  printLogbook=()=>{},
  saveLogbookAsPDF=()=>{},
  logId=null,
  showLogbook=false,
  logbookRef={current:null},
  logData=null,
  eccentricityTest={positions:[],standard:"",overallResult:"",criteria:""},
  linearityTest={points:[],overallResult:"",criteria:""},
  repeatabilityTest={trials:[],standard:"",overallResult:"",criteria:""},
  uncertaintyTest={value:"",result:"",criteria:""},
  selectedBalance=null,
  loading=false,
  standardWeights=[],
  sourceBadgeClass:sourceBadgeClassProp=sourceBadgeClass
})=>{
  const [errorMessage,setErrorMessage]=useState("");

  const lcValue=
    selectedBalance?.least_count_digits ??
    selectedBalance?.least_count ??
    selectedBalance?.leastCount ??
    logData?.least_count_digits ??
    logData?.least_count ??
    logData?.leastCount ??
    0;

  const leastCountDigits=useMemo(()=>{
    return getLeastCountDigits(lcValue) || Number(selectedBalance?.least_count_digits ?? 3);
  },[lcValue,selectedBalance?.least_count_digits]);

  const fmt=useCallback((n)=>{
    const x=Number(n);
    if(!Number.isFinite(x))return "";
    return x.toFixed(leastCountDigits);
  },[leastCountDigits]);

  debug("Props",{
    isSaved,
    isVerified,
    verifierUserId,
    logId,
    showLogbook,
    selectedBalance,
    loading,
    lcValue,
    leastCountDigits
  });

  const handleVerify=()=>{
    debug("Handle Verify",{logId,userManagement,logData});

    if(!userManagement?.id){
      setErrorMessage("User session invalid. Please log in again.");
      toast.error("User session invalid. Please log in again.");
      return;
    }

    setErrorMessage("");
    verifySecondary();
  };

  const getStandardWeightLabel=(id)=>{
    const sw=standardWeights.find((s)=>String(s.id)===String(id));
    return sw ? `${sw.standard_weight_id} (${sw.capacity} kg)` : id;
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

  if(!isSaved || !selectedBalance){
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto mb-3" />
        <p className="text-amber-800 font-medium mb-2">
          {selectedBalance
            ? "Please save the calibration process before verification."
            : "Please select a balance and save the calibration process."}
        </p>
        <button
          onClick={savePrimary}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
          disabled={loading || isSaved}
        >
          {loading ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Save Calibration
        </button>
      </div>
    );
  }

  if(isVerified && showLogbook && logData && selectedBalance){
    debug("Rendering Logbook",{logData,selectedBalance,isVerified,showLogbook});

    return (
      <div className="space-y-6">
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
          <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
          <h3 className="text-xl font-bold text-green-800 mb-2">Verification Complete</h3>
          <p className="text-green-700">
            Calibration for Balance ID: <span className="font-semibold">{selectedBalance.balance_id}</span> is verified.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 justify-center">
          <button
            onClick={printLogbook}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
            disabled={loading}
          >
            <Printer size={18} />
            Print Logbook
          </button>
          <button
            onClick={saveLogbookAsPDF}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
            disabled={loading}
          >
            <FileDown size={18} />
            Save as PDF
          </button>
          <button
            onClick={clearForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-600 hover:bg-gray-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
            disabled={loading}
          >
            <RefreshCw size={18} />
            Clear Form
          </button>
          {logId && (
            <button
              onClick={deleteLog}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
              disabled={loading}
            >
              <Trash2 size={18} />
              Delete Log
            </button>
          )}
        </div>

        <div ref={logbookRef} className="printable-logbook bg-white border border-gray-200 rounded-xl p-6 max-w-5xl mx-auto">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-bold text-gray-900 mb-2">Monthly Calibration Logbook</h3>
            <div className="grid grid-cols-2 gap-4 text-sm border-b border-gray-200 pb-4">
              <div className="text-left">
                <p><span className="font-semibold">Balance ID:</span> {selectedBalance.balance_id || "N/A"}</p>
                <p><span className="font-semibold">Date:</span> {logData.created_at ? new Date(logData.created_at).toLocaleDateString() : "N/A"}</p>
              </div>
              <div className="text-right">
                <p><span className="font-semibold">Done by:</span> {performedSignature?.name || getUserDisplayName(logData.user) || "N/A"}</p>
                <p><span className="font-semibold">Verified by:</span> {verifiedSignature?.name || getUserDisplayName(logData.verifier) || "N/A"}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <SignatureCard title="Performed E-Sign" icon={FileSignature} data={performedSignature} tone="emerald" />
            <SignatureCard title="Verified E-Sign" icon={BadgeCheck} data={verifiedSignature} tone="blue" />
          </div>

          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Scale size={18} className="text-blue-600" />
              Eccentricity Test
            </h4>
            <p className="text-sm mb-2"><span className="font-semibold">Standard:</span> {eccentricityTest.standard || "N/A"} kg</p>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border border-gray-300 px-4 py-2 text-left">Position</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Observed (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Min (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Max (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Source</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {eccentricityTest.positions.map((pos,index)=>(
                    <tr key={index} className="hover:bg-gray-50">
                      <td className="border border-gray-300 px-4 py-2">{pos.name || "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{pos.observed ? fmt(pos.observed) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{pos.min ? fmt(pos.min) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{pos.max ? fmt(pos.max) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">
                        {pos.captureSource ? (
                          <span className={sourceBadgeClassProp(pos.captureSource)}>{pos.captureSource}</span>
                        ) : "N/A"}
                      </td>
                      <td className="border border-gray-300 px-4 py-2">
                        <StatusBadge status={pos.result} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> <StatusBadge status={eccentricityTest.overallResult} /></p>
          </div>

          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Ruler size={18} className="text-blue-600" />
              Linearity Test
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border border-gray-300 px-4 py-2 text-left">Weight %</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Standard</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Observed (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Min (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Max (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Source</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {linearityTest.points.map((point,index)=>(
                    <tr key={index} className="hover:bg-gray-50">
                      <td className="border border-gray-300 px-4 py-2">{point.weight || "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">
                        {point.standardIds?.length > 0
                          ? point.standardIds.map((id)=>getStandardWeightLabel(id)).join(" + ")
                          : point.standard || "N/A"}
                      </td>
                      <td className="border border-gray-300 px-4 py-2">{point.observed ? fmt(point.observed) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{point.min ? fmt(point.min) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{point.max ? fmt(point.max) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">
                        {point.captureSource ? (
                          <span className={sourceBadgeClassProp(point.captureSource)}>{point.captureSource}</span>
                        ) : "N/A"}
                      </td>
                      <td className="border border-gray-300 px-4 py-2">
                        <StatusBadge status={point.result} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> <StatusBadge status={linearityTest.overallResult} /></p>
          </div>

          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Activity size={18} className="text-blue-600" />
              Repeatability Test
            </h4>
            <p className="text-sm mb-2"><span className="font-semibold">Standard:</span> {repeatabilityTest.standard || "N/A"} kg</p>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="border border-gray-300 px-4 py-2 text-left">Trial</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Observed (kg)</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Source</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {repeatabilityTest.trials.map((trial,index)=>(
                    <tr key={index} className="hover:bg-gray-50">
                      <td className="border border-gray-300 px-4 py-2">{trial.trial || "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">{trial.observed ? fmt(trial.observed) : "N/A"}</td>
                      <td className="border border-gray-300 px-4 py-2">
                        {trial.captureSource ? (
                          <span className={sourceBadgeClassProp(trial.captureSource)}>{trial.captureSource}</span>
                        ) : "N/A"}
                      </td>
                      <td className="border border-gray-300 px-4 py-2">
                        <StatusBadge status={trial.result} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-3 gap-4 mt-3">
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <p className="text-xs text-gray-500 mb-1">Mean</p>
                <p className="text-sm font-semibold">{repeatabilityTest.mean ? fmt(repeatabilityTest.mean) : "N/A"} kg</p>
              </div>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <p className="text-xs text-gray-500 mb-1">SD</p>
                <p className="text-sm font-semibold">{repeatabilityTest.standardDeviation ? fmt(repeatabilityTest.standardDeviation) : "N/A"} kg</p>
              </div>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <p className="text-xs text-gray-500 mb-1">RSD</p>
                <p className="text-sm font-semibold">{repeatabilityTest.rsd ? `${Number(repeatabilityTest.rsd).toFixed(2)}%` : "N/A"}</p>
              </div>
            </div>
            <p className="text-sm mt-2"><span className="font-semibold">Overall:</span> <StatusBadge status={repeatabilityTest.overallResult} /></p>
          </div>

          <div>
            <h4 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Percent size={18} className="text-purple-600" />
              Uncertainty Test
            </h4>
            <div className="grid grid-cols-2 gap-4 max-w-md">
              <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                <p className="text-xs text-purple-600 mb-1">Value</p>
                <p className="text-base font-semibold text-purple-700">{uncertaintyTest.value ? fmt(uncertaintyTest.value) : "N/A"}</p>
              </div>
              <div className={`p-4 rounded-lg border ${
                uncertaintyTest.result==="Pass" ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
              }`}>
                <p className="text-xs text-gray-500 mb-1">Result</p>
                <StatusBadge status={uncertaintyTest.result} />
              </div>
            </div>
          </div>

          <p className="text-xs text-gray-500 text-center mt-6 pt-4 border-t border-gray-200">
            Confidential - For Internal Use Only
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 px-6 py-4 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-blue-600" />
          Verification Stage
        </h3>
      </div>

      <div className="p-6">
        <p className="text-sm text-gray-600 mb-6 text-center">
          The logged-in user will be used as verifier for this calibration.
        </p>

        {logData?.performed_by_name && (
          <div className="mb-6">
            <SignatureCard
              title="Performed E-Sign"
              icon={FileSignature}
              data={performedSignature}
              tone="emerald"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Verifier
            </label>
            <FieldShell icon={User} colorClass="text-indigo-600">
              <div className="w-full px-3 py-2.5 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-800">
                {getUserDisplayName(userManagement) || "Logged-in user"}
                {userManagement?.email ? ` (${userManagement.email})` : ""}
              </div>
            </FieldShell>
            <p className="mt-2 text-xs text-gray-500">
              The currently logged-in user will be used as verifier.
            </p>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleVerify}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={loading || isVerified}
            >
              {loading ? <Loader2 className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
              Verify Calibration
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-sm text-red-600 flex items-center gap-2">
              <AlertTriangle size={16} />
              {errorMessage}
            </p>
          </div>
        )}

        {isVerified && !showLogbook && (
          <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm text-green-600 flex items-center gap-2">
              <CheckCircle size={16} />
              Verification submitted. Awaiting logbook generation.
            </p>
          </div>
        )}

        <div className="mt-6 pt-6 border-t border-gray-200">
          <h4 className="text-sm font-medium text-gray-700 mb-3">Current Status</h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-gray-50 p-3 rounded-lg">
              <p className="text-xs text-gray-500 mb-1">Calibration Status</p>
              <StatusBadge status={isSaved ? "Saved" : "Pending"} />
            </div>
            <div className="bg-gray-50 p-3 rounded-lg">
              <p className="text-xs text-gray-500 mb-1">Verification Status</p>
              <StatusBadge status={isVerified ? "verified" : "pending"} type="verification" />
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            onClick={clearForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-600 hover:bg-gray-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
            disabled={loading}
          >
            <RefreshCw size={18} />
            Clear Form
          </button>

          {logId && (
            <button
              onClick={deleteLog}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50"
              disabled={loading}
            >
              <Trash2 size={18} />
              Delete Log
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerificationSubmission;