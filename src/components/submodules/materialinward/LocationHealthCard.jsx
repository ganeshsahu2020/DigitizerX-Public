// src/components/submodules/materialinward/LocationHealthCard.jsx
import React from "react";
import {Info,CalendarClock}from "lucide-react";

import {Card}from "../../ui/card";

const LocationHealthCard=({totalLabels,expiredLabels,labelsDueSoon,retestDue})=>{
  return(
    <Card className="p-3 sm:p-4 shadow-sm rounded-xl border border-sky-100 bg-white">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm sm:text-base font-semibold text-slate-900">
          Location health overview
        </h2>
        <span className="text-[11px] px-2 py-[2px] rounded-full bg-sky-50 text-sky-800 border border-sky-100">
          FEFO / FIFO checks
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-1 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-500" />
          <div>
            <div className="text-[11px] text-slate-500">Total labels</div>
            <div className="font-semibold text-slate-900">{totalLabels||0}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-red-500" />
          <div>
            <div className="text-[11px] text-slate-500">Expired</div>
            <div className="font-semibold text-red-600">{expiredLabels||0}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-amber-500" />
          <div>
            <div className="text-[11px] text-slate-500">Exp ≤15 days</div>
            <div className="font-semibold text-amber-600">{labelsDueSoon||0}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-indigo-500" />
          <div>
            <div className="text-[11px] text-slate-500">Retest due</div>
            <div className="font-semibold text-indigo-600">{retestDue||0}</div>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default LocationHealthCard;
