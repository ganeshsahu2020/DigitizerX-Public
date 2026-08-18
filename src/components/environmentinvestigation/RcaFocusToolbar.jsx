import React from"react"
import {
  Home,
  Focus,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  ScanSearch
}from"lucide-react"

function ToolbarButton({active=false,onClick,icon:Icon,label}){
  return(
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${
        active
          ?"bg-slate-900 text-white"
          :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      <Icon className="h-4 w-4"/>
      {label}
    </button>
  )
}

export default function RcaFocusToolbar({
  focusMode,
  setFocusMode,
  onHome,
  onResetCamera,
  onFitScene,
  auditTrailOpen,
  onToggleAudit
}){
  return(
    <div className="flex flex-wrap gap-2">
      <ToolbarButton
        onClick={onHome}
        icon={Home}
        label="Home"
      />

      <ToolbarButton
        active={focusMode}
        onClick={()=>setFocusMode((prev)=>!prev)}
        icon={Focus}
        label={focusMode?"Focus On":"Focus Mode"}
      />

      <ToolbarButton
        onClick={onResetCamera}
        icon={Orbit}
        label="Reset Camera"
      />

      <ToolbarButton
        onClick={onFitScene}
        icon={ScanSearch}
        label="Fit Scene"
      />

      <ToolbarButton
        active={auditTrailOpen}
        onClick={onToggleAudit}
        icon={auditTrailOpen?PanelRightClose:PanelRightOpen}
        label={auditTrailOpen?"Hide Audit":"Show Audit"}
      />
    </div>
  )
}