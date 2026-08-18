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

export default function VoiceGuidanceDrawer({
  open=false,
  guidance,
  guidanceLog=null,
  room,
  playedAt,
  busy=false,
  onReplay,
  onAcknowledge,
  onClose
}){
  if(!open||!guidance){
    return null;
  }

  const isAcknowledged=Boolean(guidanceLog?.acknowledged_at);
  const canAcknowledge=Boolean(guidanceLog?.id)&&!isAcknowledged;

  return(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-900/35"
        onClick={onClose}
      />

      <div className="absolute right-0 top-0 h-full w-full max-w-2xl overflow-y-auto border-l border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Voice Guidance Detail</h2>
              <p className="mt-1 text-sm text-slate-600">
                Detailed operator instruction and evidence view.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Room</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{room?.roomId||room?.id||"—"}</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Condition</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {formatLabel(guidance.parameter_type)} / {formatLabel(guidance.condition_type)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Severity</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{formatLabel(guidance.severity)}</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Played At</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{formatDateTime(playedAt)}</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 md:col-span-2">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Guidance Code</div>
              <div className="mt-1 break-all text-sm font-semibold text-slate-900">{guidance.guidance_code||"—"}</div>
            </div>
          </div>

          <div className="rounded-xl border border-violet-100 bg-violet-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-violet-700">Transcript</div>
            <div className="mt-2 text-base leading-7 text-slate-900">{guidance.voice_text||"—"}</div>
          </div>

          <div className="rounded-xl border border-sky-100 bg-sky-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-sky-700">Preventive Action</div>
            <div className="mt-2 text-sm leading-6 text-slate-800">{guidance.preventive_action_text||"—"}</div>
          </div>

          <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">Corrective Action</div>
            <div className="mt-2 text-sm leading-6 text-slate-800">{guidance.corrective_action_text||"—"}</div>
          </div>

          {guidanceLog?.acknowledged_at&&(
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Acknowledgement Evidence</div>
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

          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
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
    </div>
  );
}