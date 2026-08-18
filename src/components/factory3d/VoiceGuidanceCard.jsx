import React from"react";

const formatDateTime=(value)=>{
  if(!value) return "—";
  const date=new Date(value);
  if(Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
};

const formatLabel=(value)=>{
  if(!value) return "—";
  return String(value)
    .split("_")
    .map((part)=>part.charAt(0).toUpperCase()+part.slice(1))
    .join(" ");
};

export default function VoiceGuidanceCard({
  guidance,
  guidanceLog=null,
  room,
  playedAt,
  busy=false,
  onReplay,
  onAcknowledge
}){
  if(!guidance){
    return null;
  }

  const isAcknowledged=Boolean(guidanceLog?.acknowledged_at);
  const canAcknowledge=Boolean(guidanceLog?.id)&&!isAcknowledged;

  return(
    <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-violet-900">Voice Guidance Active</h2>

            <span className="rounded-full border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-medium text-violet-700">
              {formatLabel(guidance.parameter_type)} / {formatLabel(guidance.condition_type)}
            </span>

            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              isAcknowledged
                ?"border-emerald-200 bg-emerald-100 text-emerald-700"
                :"border-amber-200 bg-amber-100 text-amber-700"
            }`}>
              {isAcknowledged?"Acknowledged":"Pending Acknowledgement"}
            </span>
          </div>

          <div className="mt-2 grid gap-2 text-sm text-slate-700 md:grid-cols-2">
            <div>
              <span className="font-medium text-slate-500">Room:</span>{" "}
              {room?.roomId||room?.id||"—"}
            </div>
            <div>
              <span className="font-medium text-slate-500">Condition:</span>{" "}
              {formatLabel(guidance.parameter_type)} / {formatLabel(guidance.condition_type)}
            </div>
            <div>
              <span className="font-medium text-slate-500">Severity:</span>{" "}
              {formatLabel(guidance.severity)}
            </div>
            <div>
              <span className="font-medium text-slate-500">Played At:</span>{" "}
              {formatDateTime(playedAt)}
            </div>
            <div>
              <span className="font-medium text-slate-500">Guidance Code:</span>{" "}
              {guidance.guidance_code||"—"}
            </div>
            <div>
              <span className="font-medium text-slate-500">Audio File:</span>{" "}
              {guidance.audio_file_path||"—"}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-violet-100 bg-white p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Transcript</div>
            <div className="mt-2 text-sm text-slate-800">{guidance.voice_text||"—"}</div>
          </div>

          <div className="mt-3 rounded-xl border border-violet-100 bg-white p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Preventive Action</div>
            <div className="mt-2 text-sm text-slate-800">{guidance.preventive_action_text||"—"}</div>
          </div>

          <div className="mt-3 rounded-xl border border-violet-100 bg-white p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Corrective Action</div>
            <div className="mt-2 text-sm text-slate-800">{guidance.corrective_action_text||"—"}</div>
          </div>

          {guidanceLog?.acknowledged_at&&(
            <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Acknowledgement</div>
              <div className="mt-2 text-sm text-slate-800">
                Acknowledged by {guidanceLog?.acknowledged_by_employee_id||guidanceLog?.acknowledged_by_name||"—"}
              </div>
              <div className="mt-1 text-sm text-slate-700">
                At: {formatDateTime(guidanceLog?.acknowledged_at)}
              </div>
              <div className="mt-1 text-sm text-slate-700">
                Comment: {guidanceLog?.acknowledgement_comment||"—"}
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={onReplay}
            disabled={busy}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              busy
                ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                :"bg-violet-700 text-white hover:bg-violet-800"
            }`}
          >
            {busy?"Playing...":"Replay Voice"}
          </button>

          {canAcknowledge&&(
            <button
              type="button"
              onClick={onAcknowledge}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Acknowledge
            </button>
          )}

          {isAcknowledged&&(
            <button
              type="button"
              disabled
              className="rounded-lg border border-emerald-200 bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-700 cursor-not-allowed"
            >
              Acknowledged
            </button>
          )}
        </div>
      </div>
    </div>
  );
}