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

export default function VoiceGuidanceBanner({
  guidance,
  guidanceLog=null,
  room,
  playedAt,
  busy=false,
  onReplay,
  onOpen,
  onAcknowledge,
  onClose
}){
  if(!guidance){
    return null;
  }

  const isAcknowledged=Boolean(guidanceLog?.acknowledged_at);
  const canAcknowledge=Boolean(guidanceLog?.id)&&!isAcknowledged;

  return(
    <div className="fixed right-4 top-24 z-40 w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-violet-200 bg-white/95 shadow-2xl backdrop-blur">
      <div className="rounded-t-2xl bg-violet-600 px-4 py-3 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold">Voice Guidance Active</div>
            <div className="mt-1 text-xs text-violet-100">
              {room?.roomId||room?.id||"—"} • {formatLabel(guidance.parameter_type)} / {formatLabel(guidance.condition_type)}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/20 px-2 py-1 text-xs font-medium text-white hover:bg-white/10"
          >
            Close
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700">
            {formatLabel(guidance.severity)}
          </span>

          <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            isAcknowledged
              ?"border-emerald-200 bg-emerald-50 text-emerald-700"
              :"border-amber-200 bg-amber-50 text-amber-700"
          }`}>
            {isAcknowledged?"Acknowledged":"Pending Acknowledgement"}
          </span>

          <span className="text-[11px] text-slate-500">
            Played: {formatDateTime(playedAt)}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Transcript Preview
          </div>
          <div className="mt-2 line-clamp-3 text-sm text-slate-800">
            {guidance.voice_text||"—"}
          </div>
        </div>

        {guidanceLog?.acknowledged_at&&(
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Acknowledged
            </div>
            <div className="mt-1 text-sm text-slate-800">
              {guidanceLog?.acknowledged_by_employee_id||guidanceLog?.acknowledged_by_name||"—"}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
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
            {busy?"Playing...":"Replay"}
          </button>

          <button
            type="button"
            onClick={onOpen}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View Guidance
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