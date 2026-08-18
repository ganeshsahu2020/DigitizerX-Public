import React,{useState,useEffect}from"react";

export default function VoiceGuidanceAcknowledgeModal({
  open=false,
  guidance=null,
  guidanceLog=null,
  room=null,
  actor=null,
  busy=false,
  onClose,
  onConfirm
}){
  const[comment,setComment]=useState("");
  const[confirmed,setConfirmed]=useState(false);

  useEffect(()=>{
    if(open){
      setComment("");
      setConfirmed(false);
    }
  },[open]);

  if(!open||!guidance||!guidanceLog){
    return null;
  }

  return(
    <div className="fixed inset-0 z-[140] overflow-y-auto bg-slate-900/60 p-3 sm:p-4">
      <div className="flex min-h-full items-start justify-center py-4 sm:py-8">
        <div className="flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-4rem)]">
          <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-5 py-4">
            <h2 className="text-lg font-semibold text-slate-900">Acknowledge Voice Guidance</h2>
            <p className="mt-1 text-sm text-slate-600">
              Confirm review and understanding of the active operator guidance.
            </p>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Employee ID</div>
                  <div className="mt-1 text-sm font-medium text-slate-800">{actor?.employeeId||"—"}</div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">User Name</div>
                  <div className="mt-1 text-sm font-medium text-slate-800">{actor?.name||"—"}</div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Room</div>
                  <div className="mt-1 text-sm font-medium text-slate-800">{room?.roomId||room?.id||"—"}</div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Guidance Code</div>
                  <div className="mt-1 break-all text-sm font-medium text-slate-800">{guidance?.guidance_code||"—"}</div>
                </div>
              </div>

              <div className="rounded-xl border border-violet-100 bg-violet-50 p-3">
                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Transcript</div>
                <div className="mt-2 text-sm text-slate-800">{guidance?.voice_text||"—"}</div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Acknowledgement Comment</span>
                <textarea
                  value={comment}
                  onChange={(e)=>setComment(e.target.value)}
                  placeholder="Enter acknowledgement comment"
                  rows={4}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                />
              </label>

              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e)=>setConfirmed(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-sm text-slate-700">
                  I confirm that I have reviewed and understood this guidance.
                </span>
              </label>
            </div>
          </div>

          <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={busy||!confirmed}
              onClick={()=>onConfirm(comment)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                busy||!confirmed
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"bg-violet-700 text-white hover:bg-violet-800"
              }`}
            >
              {busy?"Submitting...":"Confirm Acknowledgement"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}