// ✅ File: src/components/submodules/weighingbalance/WeighingModules.jsx
import {useState,useEffect}from"react";
import * as Tabs from"@radix-ui/react-tabs";
import{
  Scale,
  ClipboardCheck,
  CalendarCheck,
  Activity,
  ListChecks
}from"lucide-react";

import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

// 🔹 Child Modules
import WeighingBalanceMaster from"./WeighingBalanceMaster";
import DailyVerificationMaster from"./DailyVerificationMaster";
import MonthlyCalibrationMaster from"./MonthlyCalibrationMaster";
import DailyVerificationLogExplorer from"./dailyverificationlog/DailyVerificationLogExplorer";
import WeighingBalanceQALog from"./WeighingBalanceQALog";

const WeighingModules=()=>{
  // ✅ Shared States (reserved for future coordination if needed)
  const[balances,setBalances]=useState([]);
  const[selectedBalance,setSelectedBalance]=useState("");

  // ✅ Daily Verification State placeholders
  const[dailyRows,setDailyRows]=useState([]);
  const[dailySearch,setDailySearch]=useState("");
  const[dailyLoading,setDailyLoading]=useState(true);

  // ✅ Monthly Calibration State placeholders
  const[monthlyRow,setMonthlyRow]=useState(null);
  const[monthlySpecs,setMonthlySpecs]=useState(null);
  const[monthlySearch,setMonthlySearch]=useState("");
  const[monthlyLoading,setMonthlyLoading]=useState(true);

  useEffect(()=>{},[]);

  return(
    <div className="p-4 max-w-7xl mx-auto space-y-4">
      {/* 🌊 Branded header */}
      <div className="rounded-xl bg-gradient-to-r from-blue-700 to-blue-800 px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 border border-white/20">
            <Scale className="text-blue-100" size={22}/>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white leading-tight">
              Weighing Modules
            </h2>
            <p className="text-xs text-blue-100/80">
              Master data, daily checks, calibration and QA audit trail for weighing balances.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          <div className="flex items-center gap-2 text-[11px] text-blue-100/80">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 border border-white/20">
              <Activity size={14} className="text-emerald-200"/>
              <span>GMP aligned • Audit ready</span>
            </span>
          </div>

          {/* ✅ Pro learning completion */}
          <div className="flex items-center gap-2">
            <CompleteLearningStepButton
              flowKey="weighing-balance"
              stepId="weighing-modules"
              size="sm"
              variant="primaryOnDark"
            />
          </div>
        </div>
      </div>

      <Tabs.Root defaultValue="balances">
        {/* 🔵 Branded tab strip as white chips on blue tint */}
        <Tabs.List className="flex flex-wrap gap-2 mb-4 bg-blue-50/60 rounded-xl p-2 border border-blue-100">
          <Tabs.Trigger
            value="balances"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border border-transparent text-blue-700/80 bg-white/70 shadow-sm hover:bg-white data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <Scale size={16} className="text-blue-500"/>
            <span>Weighing Balance Master</span>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="daily"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border border-transparent text-blue-700/80 bg-white/60 hover:bg-white data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:border-blue-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <ClipboardCheck size={16} className="text-emerald-500"/>
            <span>Daily Verification</span>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="monthly"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border border-transparent text-blue-700/80 bg-white/60 hover:bg-white data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:border-blue-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <CalendarCheck size={16} className="text-indigo-500"/>
            <span>Monthly Calibration</span>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="log"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border border-transparent text-blue-700/80 bg-white/60 hover:bg-white data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:border-blue-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <ListChecks size={16} className="text-sky-500"/>
            <span>Daily Log Explorer</span>
          </Tabs.Trigger>

          <Tabs.Trigger
            value="qa"
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border border-transparent text-blue-700/80 bg-white/60 hover:bg-white data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:border-blue-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <Activity size={16} className="text-amber-500"/>
            <span>QA Log &amp; Audit</span>
          </Tabs.Trigger>
        </Tabs.List>

        {/* ✅ Tab 1: Weighing Balance */}
        <Tabs.Content value="balances">
          <WeighingBalanceMaster/>
        </Tabs.Content>

        {/* ✅ Tab 2: Daily Verification */}
        <Tabs.Content value="daily">
          <DailyVerificationMaster
            balances={balances}
            setBalances={setBalances}
            selectedBalance={selectedBalance}
            setSelectedBalance={setSelectedBalance}
            rows={dailyRows}
            setRows={setDailyRows}
            search={dailySearch}
            setSearch={setDailySearch}
            loading={dailyLoading}
            setLoading={setDailyLoading}
          />
        </Tabs.Content>

        {/* ✅ Tab 3: Monthly Calibration */}
        <Tabs.Content value="monthly">
          <MonthlyCalibrationMaster
            balances={balances}
            setBalances={setBalances}
            selectedBalance={selectedBalance}
            setSelectedBalance={setSelectedBalance}
            row={monthlyRow}
            setRow={setMonthlyRow}
            masterSpecs={monthlySpecs}
            setMasterSpecs={setMonthlySpecs}
            search={monthlySearch}
            setSearch={setMonthlySearch}
            loading={monthlyLoading}
            setLoading={setMonthlyLoading}
          />
        </Tabs.Content>

        {/* ✅ Tab 4: Daily Verification Log Explorer */}
        <Tabs.Content value="log">
          <DailyVerificationLogExplorer
            balanceId={null}
            balanceCode={null}
          />
        </Tabs.Content>

        {/* ✅ Tab 5: QA Log & Audit for Weighing Balance Master */}
        <Tabs.Content value="qa">
          <WeighingBalanceQALog/>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
};

export default WeighingModules;