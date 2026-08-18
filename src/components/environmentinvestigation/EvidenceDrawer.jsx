import React,{useMemo}from"react"
import {
  ScanSearch,
  FileText,
  Clock3,
  PencilLine,
  Info
}from"lucide-react"

const getNodeTitle=(nodeKey)=>{
  if(!nodeKey) return "No node selected"

  const map={
    effect:"Effect",
    why1:"Why 1",
    why2:"Why 2",
    why3:"Why 3",
    why4:"Why 4",
    why5:"Why 5",
    fishboneMan:"Man",
    fishboneMachine:"Machine",
    fishboneMethod:"Method",
    fishboneMaterial:"Material",
    fishboneMeasurement:"Measurement",
    fishboneEnvironment:"Environment",
    timelineNotes:"Timeline Notes",
    evidenceNotes:"Evidence Notes"
  }

  return map[nodeKey]||nodeKey
}

const getFieldHint=(nodeKey)=>{
  const hints={
    why1:"Describe the direct observed problem or immediate failure.",
    why2:"Explain why the immediate failure happened.",
    why3:"Move deeper into system, equipment, method, or response weakness.",
    why4:"Identify why the weakness was not prevented or detected earlier.",
    why5:"End at the underlying system-level cause, not just the symptom.",
    fishboneMan:"Capture people-related contributors such as response timing, room entry, gowning, or escalation awareness.",
    fishboneMachine:"Capture equipment or utilities contributors such as HVAC, AHU, dampers, sensors, or controls.",
    fishboneMethod:"Capture SOP, workflow, alarm handling, escalation, or review-method contributors.",
    fishboneMaterial:"Capture material-related contributors or justify why no material cause is confirmed.",
    fishboneMeasurement:"Capture calibration, sensor reliability, trend review, and data integrity contributors.",
    fishboneEnvironment:"Capture room conditions, cascade upset, adjacent area influence, or local environmental disturbance.",
    timelineNotes:"Document sequence before, during, and after the event.",
    evidenceNotes:"Reference EMS/BMS trends, access logs, maintenance notes, calibration records, and engineering observations."
  }

  return hints[nodeKey]||"Select a node to inspect or edit."
}

const isEditableNode=(nodeKey)=>{
  return[
    "why1",
    "why2",
    "why3",
    "why4",
    "why5",
    "fishboneMan",
    "fishboneMachine",
    "fishboneMethod",
    "fishboneMaterial",
    "fishboneMeasurement",
    "fishboneEnvironment",
    "timelineNotes",
    "evidenceNotes"
  ].includes(nodeKey)
}

export default function EvidenceDrawer({
  auditTrailOpen,
  selectedNode,
  selectedNodeText,
  rootCause,
  setRootCause
}){
  if(!auditTrailOpen){
    return null
  }

  const editable=isEditableNode(selectedNode)

  const auditItems=useMemo(()=>{
    return[
      {
        id:"audit-1",
        title:"Node selected",
        detail:selectedNode?`${getNodeTitle(selectedNode)} opened in workspace`:"Workspace opened",
        time:"Current session"
      },
      {
        id:"audit-2",
        title:"Evidence notes available",
        detail:rootCause?.evidenceNotes?.trim()||"No evidence notes documented yet",
        time:"Live"
      },
      {
        id:"audit-3",
        title:"Timeline status",
        detail:rootCause?.timelineNotes?.trim()||"Timeline not yet documented",
        time:"Live"
      }
    ]
  },[selectedNode,rootCause])

  const handleChange=(value)=>{
    if(!editable||!selectedNode) return

    setRootCause((prev)=>({
      ...prev,
      [selectedNode]:value
    }))
  }

  return(
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <PencilLine className="h-4 w-4 text-sky-600"/>
          Click-to-Edit Drawer
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Focus Node
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {getNodeTitle(selectedNode)}
          </div>
          <div className="mt-2 text-xs leading-6 text-slate-500">
            {getFieldHint(selectedNode)}
          </div>
        </div>

        {editable?(
          <div className="mt-4">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">
                Edit {getNodeTitle(selectedNode)}
              </span>

              <textarea
                value={selectedNodeText||""}
                onChange={(e)=>handleChange(e.target.value)}
                rows={selectedNode==="timelineNotes"||selectedNode==="evidenceNotes"?8:6}
                placeholder={`Enter ${getNodeTitle(selectedNode)}...`}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-7 outline-none focus:border-slate-400"
              />

              <div className="text-xs text-slate-500">
                Changes here update the root cause form state immediately.
              </div>
            </label>
          </div>
        ):(
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Select a 5 Whys, Fishbone, Timeline, or Evidence node to edit it here.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ScanSearch className="h-4 w-4 text-sky-600"/>
          Evidence / Audit Drawer
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Selected Content
          </div>
          <div className="mt-2 text-sm text-slate-700">
            {selectedNodeText?.trim()||"No current node content."}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {auditItems.map((item)=>(
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {item.title}
              </div>
              <div className="mt-1 text-sm text-slate-900">
                {item.detail}
              </div>
              <div className="mt-2 text-[11px] text-slate-500">
                {item.time}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5"/>
            Evidence linking placeholder ready for next phase
          </div>
          <div className="flex items-center gap-2">
            <Clock3 className="h-3.5 w-3.5"/>
            Audit trail sync placeholder ready for next phase
          </div>
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5"/>
            This drawer edits UI state; persistence still happens on Save Root Cause
          </div>
        </div>
      </div>
    </div>
  )
}