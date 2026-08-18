import React,{useMemo}from"react";
import useEnvironmentLatestStatus from "../../hooks/useEnvironmentLatestStatus";
import {
  getAlertLabel,
  getAlertSeverity,
  formatEnvironmentSourceLabel,
  getRoomDPValue,
  getRoomDPUnit
} from "../../utils/environmentStatusUtils";

const asBool=(value)=>Boolean(value);

const formatValue=(value,suffix="",digits=1)=>{
  if(value==null) return "—";
  const num=Number(value);
  if(Number.isFinite(num)) return `${num.toFixed(digits)}${suffix}`;
  return `${value}${suffix}`;
};

const formatTime=(value)=>{
  if(!value) return "—";

  try{
    const date=new Date(value);
    if(Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString();
  }catch{
    return "—";
  }
};

const isPaused=(item={})=>{
  return item?.monitoringEnabled===false||item?.monitoringPaused===true;
};

const hasDeviation=(item={})=>{
  return asBool(item?.deviationFlag ?? item?.deviation_flag);
};

const hasAlertFlag=(item={})=>{
  return asBool(item?.alertFlag ?? item?.alert_flag);
};

const hasWarningFlag=(item={})=>{
  return asBool(item?.warningFlag ?? item?.warning_flag);
};

const requiresAcknowledgement=(item={})=>{
  return asBool(item?.requiresAcknowledgement ?? item?.requires_acknowledgement);
};

const isAcknowledged=(item={})=>{
  return asBool(item?.acknowledged);
};

const normalizeStatus=(item={})=>{
  if(isPaused(item)){
    return "Paused";
  }

  const evaluatedStatus=String(
    item?.evaluatedStatus||
    item?.evaluated_status||
    item?.status||
    "Normal"
  ).trim();

  if(hasDeviation(item)) return "Alert";
  if(hasAlertFlag(item)) return "Alert";
  if(hasWarningFlag(item)) return "Warning";

  if(/^alert$/i.test(evaluatedStatus)) return "Alert";
  if(/^warning$/i.test(evaluatedStatus)) return "Warning";
  return "Normal";
};

const getStatusTone=(item={})=>{
  const normalizedStatus=normalizeStatus(item);

  if(normalizedStatus==="Paused"){
    return "bg-slate-200 text-slate-700";
  }

  if(hasDeviation(item)){
    return "bg-red-100 text-red-700";
  }

  if(normalizedStatus==="Alert"){
    const severity=String(getAlertSeverity(item)||"high").toLowerCase();
    if(severity==="critical") return "bg-red-100 text-red-700";
    return "bg-orange-100 text-orange-700";
  }

  if(normalizedStatus==="Warning"){
    return "bg-amber-100 text-amber-700";
  }

  return "bg-emerald-100 text-emerald-700";
};

const getAlertTypeText=(item={})=>{
  if(isPaused(item)){
    return "Monitoring Paused";
  }

  if(item?.alertType){
    return getAlertLabel(item);
  }

  const normalizedStatus=normalizeStatus(item);

  if(hasDeviation(item)){
    return "Deviation Confirmed";
  }

  if(normalizedStatus==="Warning") return "Environmental Warning";
  if(normalizedStatus==="Alert") return "Environmental Alert";
  return "—";
};

const getWorkflowLinkText=(item={})=>{
  const links=[];

  if(item?.eventUid||item?.event_uid){
    links.push("Event");
  }

  if(item?.deviationNo||item?.deviation_no){
    links.push(item.deviationNo||item.deviation_no);
  }

  if(item?.investigationRef||item?.investigation_ref){
    links.push(item.investigationRef||item.investigation_ref);
  }

  if(item?.capaRef||item?.capa_ref){
    links.push(item.capaRef||item.capa_ref);
  }

  return links.length>0 ? links.join(" • ") : "—";
};

const getAcknowledgementText=(item={})=>{
  if(isPaused(item)){
    return "—";
  }

  if(isAcknowledged(item)){
    return "Acknowledged";
  }

  if(requiresAcknowledgement(item)){
    return "Pending";
  }

  return "—";
};

const getStatusLabel=(item={})=>{
  const normalizedStatus=normalizeStatus(item);

  if(normalizedStatus==="Paused") return "Paused";
  if(hasDeviation(item)) return "Deviation";
  return normalizedStatus;
};

function SummaryPill({label,value,tone="slate"}){
  const toneClass=tone==="red"
    ?"bg-red-50 border-red-200 text-red-700"
    :tone==="orange"
      ?"bg-orange-50 border-orange-200 text-orange-700"
      :tone==="amber"
        ?"bg-amber-50 border-amber-200 text-amber-700"
        :tone==="emerald"
          ?"bg-emerald-50 border-emerald-200 text-emerald-700"
          :"bg-slate-50 border-slate-200 text-slate-700";

  return(
    <div className={`rounded-xl border px-3 py-2 ${toneClass}`}>
      <div className="text-[10px] font-medium uppercase tracking-wide opacity-80">
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold">
        {value}
      </div>
    </div>
  );
}

export default function LiveEnvironmentPanel(){
  const{data,loading,error,reload}=useEnvironmentLatestStatus({
    pollMs:5000,
    enabled:true
  });

  const safeItems=useMemo(()=>{
    return Array.isArray(data) ? data : [];
  },[data]);

  const summary=useMemo(()=>{
    const pausedCount=safeItems.filter((item)=>normalizeStatus(item)==="Paused").length;
    const deviationCount=safeItems.filter((item)=>hasDeviation(item)).length;
    const alertCount=safeItems.filter((item)=>normalizeStatus(item)==="Alert"&&!hasDeviation(item)).length;
    const warningCount=safeItems.filter((item)=>normalizeStatus(item)==="Warning").length;
    const normalCount=safeItems.filter((item)=>normalizeStatus(item)==="Normal").length;
    const linkedCount=safeItems.filter((item)=>getWorkflowLinkText(item)!=="—").length;

    return{
      total:safeItems.length,
      pausedCount,
      deviationCount,
      alertCount,
      warningCount,
      normalCount,
      linkedCount
    };
  },[safeItems]);

  return(
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Live Environment Status</h2>
          <p className="text-sm text-slate-500">Latest room readings from gateway with backend-evaluated state</p>
        </div>

        <button
          type="button"
          onClick={reload}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {!loading&&!error&&safeItems.length>0&&(
        <div className="mb-4 grid gap-3 md:grid-cols-6">
          <SummaryPill label="Total Sensors" value={summary.total} tone="slate"/>
          <SummaryPill label="Deviation" value={summary.deviationCount} tone="red"/>
          <SummaryPill label="Alert" value={summary.alertCount} tone="orange"/>
          <SummaryPill label="Warning" value={summary.warningCount} tone="amber"/>
          <SummaryPill label="Normal" value={summary.normalCount} tone="emerald"/>
          <SummaryPill label="Linked Events" value={summary.linkedCount} tone="slate"/>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading live environment data...</div>
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : safeItems.length===0 ? (
        <div className="text-sm text-slate-500">No live environment data found.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="px-3 py-2">Sensor ID</th>
                <th className="px-3 py-2">Sensor Name</th>
                <th className="px-3 py-2">Room</th>
                <th className="px-3 py-2">Temperature</th>
                <th className="px-3 py-2">Humidity</th>
                <th className="px-3 py-2">Differential Pressure</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Alert Type</th>
                <th className="px-3 py-2">Deviation</th>
                <th className="px-3 py-2">Acknowledgement</th>
                <th className="px-3 py-2">Linked Workflow</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Reading Time</th>
              </tr>
            </thead>

            <tbody>
              {safeItems.map((item)=>{
                const dpValue=getRoomDPValue(item);
                const dpUnit=getRoomDPUnit(item,"Pa");
                const statusLabel=getStatusLabel(item);
                const sourceLabel=item.sourceLabel||formatEnvironmentSourceLabel(item.source);
                const workflowLinkText=getWorkflowLinkText(item);
                const acknowledgementText=getAcknowledgementText(item);

                return(
                  <tr
                    key={`${item.sensorUid||item.sensorId||"sensor"}-${item.readingUid||item.readingTime||item.lastReadingTime||""}`}
                    className="border-b border-slate-100"
                  >
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {item.sensorId||"—"}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {item.sensorName||"—"}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {item.roomId||item.roomName||"—"}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {formatValue(item.temperature," °C",1)}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {formatValue(item.humidity," %",1)}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {formatValue(dpValue,` ${dpUnit}`,2)}
                    </td>

                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${getStatusTone(item)}`}>
                        {statusLabel}
                      </span>
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {getAlertTypeText(item)}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {hasDeviation(item) ? "Yes" : "No"}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {acknowledgementText}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {workflowLinkText}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {sourceLabel||"—"}
                    </td>

                    <td className="px-3 py-2 text-slate-700">
                      {formatTime(item.readingTime||item.lastReadingTime)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}