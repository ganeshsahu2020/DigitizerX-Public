import React from"react"

export default function AiGuidanceCard({
  title,
  icon:Icon,
  children
}){
  return(
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
          <Icon className="h-4 w-4"/>
        </div>

        <div>
          <div className="text-sm font-semibold text-amber-900">{title}</div>
          <div className="mt-1 text-xs leading-6 text-amber-800">{children}</div>
        </div>
      </div>
    </div>
  )
}