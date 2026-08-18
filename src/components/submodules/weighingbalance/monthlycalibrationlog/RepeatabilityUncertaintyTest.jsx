import React from 'react';
import {
  CheckCircle,
  XCircle,
  Activity,
  Percent,
  AlertTriangle,
  Info,
  Lightbulb,
  X,
  Sigma,
  TrendingUp,
  ClipboardType,
  Radio
}from 'lucide-react';

const sourceBadgeClass=(source)=>{
  if(source==='Gateway'){
    return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-blue-100 text-blue-800 border-blue-200';
  }
  if(source==='Manual'){
    return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-amber-100 text-amber-800 border-amber-200';
  }
  return 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-gray-100 text-gray-700 border-gray-200';
};

const isGatewayStable=(v)=>{
  const s=`${v ?? ''}`.trim().toLowerCase();
  return s==='1' || s==='true';
};

const RepeatabilityUncertaintyTest=({
  repeatabilityTest,
  setRepeatabilityTest,
  uncertaintyTest,
  setUncertaintyTest,
  standardWeights=[],
  selectedBalance,
  leastCountDigits=3,
  isSaved,
  isVerified,
  gatewayLive={weight:'',stable:0,status:0,loading:false,error:''},
  fetchGatewayLive=()=>{},
  applyGatewayToRepeatability=()=>{}
})=>{
  const calcDigits=Number.isFinite(leastCountDigits) ? leastCountDigits : 3;
  const capacity=selectedBalance ? parseFloat(selectedBalance.capacity) || 0 : 0;
  const target=capacity*1.0;

  const calculateWeightSum=(standardIds=[])=>{
    const sum=(standardIds || []).reduce((total,id)=>{
      const sw=standardWeights.find((s)=>String(s.id)===String(id));
      return total+(sw ? parseFloat(sw.capacity) || 0 : 0);
    },0);
    return sum.toFixed(calcDigits);
  };

  const suggestWeightCombinations=(targetWeight)=>{
    const sortedWeights=[...standardWeights].sort(
      (a,b)=>(parseFloat(b.capacity) || 0)-(parseFloat(a.capacity) || 0)
    );
    const combinations=[];
    const tolerance=0.05*targetWeight;

    const findCombinations=(currentSum,index,currentCombo)=>{
      if(Math.abs(currentSum-targetWeight)<=tolerance && currentCombo.length>0){
        combinations.push([...currentCombo]);
        return;
      }
      if(index>=sortedWeights.length || currentSum>targetWeight+tolerance){
        return;
      }

      const weight=parseFloat(sortedWeights[index].capacity) || 0;

      if(currentSum+weight<=targetWeight+tolerance){
        findCombinations(
          currentSum+weight,
          index+1,
          [...currentCombo,String(sortedWeights[index].id)]
        );
      }

      findCombinations(currentSum,index+1,currentCombo);
    };

    findCombinations(0,0,[]);
    return combinations.slice(0,3);
  };

  const recalculateStats=(trials)=>{
    const populated=trials.every((t)=>t.observed!=='' && t.observed!=null);
    if(!populated){
      return {
        mean:'',
        standardDeviation:'',
        rsd:'',
        overallResult:'',
        uncertaintyValue:'',
        uncertaintyResult:''
      };
    }

    const observations=trials.map((t)=>parseFloat(t.observed));
    const hasInvalid=observations.some((v)=>!Number.isFinite(v));
    if(hasInvalid){
      return {
        mean:'',
        standardDeviation:'',
        rsd:'',
        overallResult:'',
        uncertaintyValue:'',
        uncertaintyResult:''
      };
    }

    const mean=observations.reduce((sum,v)=>sum+v,0)/observations.length;
    const variance=observations.reduce((sum,v)=>sum+Math.pow(v-mean,2),0)/observations.length;
    const stdDev=Math.sqrt(variance);
    const rsd=mean!==0 ? (stdDev/mean)*100 : 0;
    const uncertaintyValue=mean!==0 ? (2*stdDev/mean) : null;

    return {
      mean:mean.toFixed(calcDigits),
      standardDeviation:stdDev.toFixed(calcDigits),
      rsd:rsd.toFixed(2),
      overallResult:rsd<=0.05 ? 'Pass' : 'Fail',
      uncertaintyValue:Number.isFinite(uncertaintyValue) ? uncertaintyValue.toFixed(calcDigits) : 'N/A',
      uncertaintyResult:Number.isFinite(uncertaintyValue) && uncertaintyValue<=0.001 ? 'Pass' : 'Fail'
    };
  };

  const clearRepeatabilityStandards=()=>{
    setRepeatabilityTest((prev)=>({
      ...prev,
      standardIds:[],
      standard:'',
      validationMessage:'',
      mean:'',
      standardDeviation:'',
      rsd:'',
      overallResult:'',
      trials:(prev.trials || []).map((trial)=>({
        ...trial,
        min:'',
        max:'',
        standard:'',
        result:'',
        observed:'',
        captureSource:''
      }))
    }));

    setUncertaintyTest((prev)=>({
      ...prev,
      value:'',
      result:''
    }));
  };

  const updateRepeatabilityStandards=(selectedIds)=>{
    const selectedWeightsMap=standardWeights.reduce((acc,sw)=>({
      ...acc,
      [String(sw.id)]:parseFloat(sw.capacity) || 0
    }),{});

    const totalSelected=selectedIds.reduce(
      (sum,id)=>sum+(selectedWeightsMap[String(id)] || 0),
      0
    );
    const tolerance=0.05*target;

    setRepeatabilityTest((prev)=>{
      if(Math.abs(totalSelected-target)<=tolerance){
        const standard=totalSelected.toFixed(calcDigits);
        const min=(totalSelected-0.001*totalSelected).toFixed(calcDigits);
        const max=(totalSelected+0.001*totalSelected).toFixed(calcDigits);

        const nextTrials=(prev.trials || []).map((trial)=>{
          const updatedTrial={
            ...trial,
            min,
            max,
            standard
          };

          if(updatedTrial.observed!==''){
            const observed=parseFloat(updatedTrial.observed);
            const minNum=parseFloat(min);
            const maxNum=parseFloat(max);
            updatedTrial.result=
              Number.isFinite(observed) && observed>=minNum && observed<=maxNum
                ? 'Pass'
                : 'Fail';
          }

          return updatedTrial;
        });

        const stats=recalculateStats(nextTrials);

        setUncertaintyTest({
          value:stats.uncertaintyValue || '',
          result:stats.uncertaintyResult || '',
          criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
        });

        return {
          ...prev,
          standardIds:selectedIds,
          standard,
          validationMessage:'',
          mean:stats.mean,
          standardDeviation:stats.standardDeviation,
          rsd:stats.rsd,
          overallResult:stats.overallResult,
          trials:nextTrials
        };
      }

      setUncertaintyTest((old)=>({
        ...old,
        value:'',
        result:''
      }));

      return {
        ...prev,
        standardIds:selectedIds,
        standard:totalSelected.toFixed(calcDigits),
        validationMessage:`Selected weights sum to ${totalSelected.toFixed(calcDigits)} kg, which does not match the target ${target.toFixed(calcDigits)} kg (±5%). Please reselect or clear selection.`,
        mean:'',
        standardDeviation:'',
        rsd:'',
        overallResult:'',
        trials:(prev.trials || []).map((trial)=>({
          ...trial,
          min:'',
          max:'',
          standard:'',
          result:'',
          captureSource:trial.captureSource || ''
        }))
      };
    });
  };

  const updateRepeatabilityTest=(index,field,value)=>{
    setRepeatabilityTest((prev)=>{
      const updated={...prev,trials:[...prev.trials]};
      const trial={...updated.trials[index]};

      trial[field]=value;

      if(field==='observed'){
        if(value===''){
          trial.captureSource='';
          trial.result='';
        }else{
          trial.captureSource='Manual';
          const observed=parseFloat(value);
          const min=parseFloat(trial.min);
          const max=parseFloat(trial.max);
          const boundsValid=Number.isFinite(min) && Number.isFinite(max);
          trial.result=boundsValid && Number.isFinite(observed) && observed>=min && observed<=max ? 'Pass' : 'Fail';
        }
      }

      updated.trials[index]=trial;

      const stats=recalculateStats(updated.trials);
      updated.mean=stats.mean;
      updated.standardDeviation=stats.standardDeviation;
      updated.rsd=stats.rsd;
      updated.overallResult=stats.overallResult;

      setUncertaintyTest({
        value:stats.uncertaintyValue || '',
        result:stats.uncertaintyResult || '',
        criteria:'Calculated from repeatability test (2 × SD / standard weight) ≤ 0.001'
      });

      return updated;
    });
  };

  const gatewayWeightDisplay=()=>{
    const n=Number(gatewayLive?.weight);
    return Number.isFinite(n) ? n.toFixed(calcDigits) : '-';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Repeatability & Uncertainty Test</h3>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-blue-200 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-3 border-b border-blue-200">
          <h4 className="text-sm font-medium text-blue-900 flex items-center gap-2">
            <Radio className="h-4 w-4 text-blue-600" />
            DigitizerX Industrial Gateway
          </h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Live Weight</div>
                <div className="text-lg font-semibold text-slate-900">{gatewayWeightDisplay()} kg</div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Stable</div>
                <div className={`text-lg font-semibold ${isGatewayStable(gatewayLive?.stable) ? 'text-green-600' : 'text-amber-600'}`}>
                  {isGatewayStable(gatewayLive?.stable) ? 'Yes' : 'No'}
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Gateway Status</div>
                <div className="text-lg font-semibold text-slate-900">{gatewayLive?.status ?? '-'}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={fetchGatewayLive}
                disabled={gatewayLive?.loading}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
              >
                {gatewayLive?.loading ? 'Reading...' : 'Read Live Weight'}
              </button>
            </div>
          </div>

          {gatewayLive?.error && (
            <p className="mt-3 text-sm text-red-600">{gatewayLive.error}</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 px-4 py-3 border-b border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 flex items-center gap-2">
            <Sigma className="h-4 w-4 text-blue-600" />
            Standard Weight Selection
          </h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Standard Weights for Repeatability
              <span className="text-xs text-gray-500 ml-2">
                (Target: {selectedBalance ? target.toFixed(calcDigits) : 'N/A'} kg - 100% of capacity)
              </span>
            </label>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <select
                    multiple
                    value={repeatabilityTest.standardIds || []}
                    onChange={(e)=>{
                      const selectedOptions=Array.from(e.target.selectedOptions,(o)=>o.value);
                      updateRepeatabilityStandards(selectedOptions);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm min-h-[120px]"
                    disabled={isSaved || isVerified}
                    size={4}
                  >
                    {standardWeights.length===0 && (
                      <option value="" disabled>No standard weights available</option>
                    )}
                    {standardWeights.map((sw)=>(
                      <option
                        key={sw.id}
                        value={String(sw.id)}
                        className={(repeatabilityTest.standardIds || []).includes(String(sw.id))
                          ? 'bg-blue-50 font-medium text-blue-700'
                          : ''
                        }
                      >
                        {sw.standard_weight_id} - {sw.capacity} Kg
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1 bg-gray-50 rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-500">Selected Sum</p>
                    <p className="text-base font-semibold text-gray-900">
                      {calculateWeightSum(repeatabilityTest.standardIds || [])} kg
                    </p>
                  </div>
                  <div className="flex-1 bg-blue-50 rounded-lg px-3 py-2">
                    <p className="text-xs text-blue-600">Target</p>
                    <p className="text-base font-semibold text-blue-700">
                      {selectedBalance ? target.toFixed(calcDigits) : 'N/A'} kg
                    </p>
                  </div>
                </div>
              </div>

              <div className="sm:w-64 bg-gray-50 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <h5 className="text-xs font-medium text-gray-700">Suggested Combinations</h5>
                </div>

                {capacity===0 && (
                  <p className="text-xs text-gray-500">No balance capacity defined.</p>
                )}

                {capacity>0 && (
                  <div className="space-y-2">
                    {suggestWeightCombinations(target).map((combo,idx)=>(
                      <div key={idx} className="text-xs bg-white p-2 rounded border border-gray-200">
                        {combo.map((id)=>{
                          const sw=standardWeights.find((s)=>String(s.id)===String(id));
                          return sw ? `${sw.standard_weight_id} (${sw.capacity} kg)` : '';
                        }).join(' + ')}
                      </div>
                    ))}
                    {capacity>0 && !suggestWeightCombinations(target).length && (
                      <p className="text-xs text-amber-600">No good combinations found within ±5%.</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {repeatabilityTest.validationMessage && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600 flex items-center gap-2">
                  <AlertTriangle size={16} />
                  {repeatabilityTest.validationMessage}
                </p>
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <button
                onClick={clearRepeatabilityStandards}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isSaved || isVerified || !(repeatabilityTest.standardIds || []).length}
              >
                <X size={14} />
                Clear Selection
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-gray-50 to-gray-100/50 px-4 py-3 border-b border-gray-200">
          <h4 className="text-sm font-medium text-gray-700 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-600" />
            Repeatability Trials (10 measurements)
          </h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Trial</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Standard (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Observed (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Source</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Result</th>
                </tr>
              </thead>
              <tbody>
                {repeatabilityTest.trials.map((trial,index)=>(
                  <tr key={index} className="hover:bg-gray-50 transition-colors">
                    <td className="border border-gray-200 px-4 py-3 text-sm font-medium text-gray-900">
                      {trial.trial}
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {trial.standard || '-'}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={trial.observed}
                          onChange={(e)=>updateRepeatabilityTest(index,'observed',e.target.value)}
                          className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                          placeholder="Enter value"
                          step={0.001}
                          disabled={isSaved || isVerified || !repeatabilityTest.standard}
                        />
                        <button
                          type="button"
                          onClick={()=>applyGatewayToRepeatability(index)}
                          disabled={isSaved || isVerified || !repeatabilityTest.standard || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                        >
                          <ClipboardType size={14} />
                          Use Gateway
                        </button>
                      </div>
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      {trial.captureSource ? (
                        <span className={sourceBadgeClass(trial.captureSource)}>
                          {trial.captureSource}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Pending</span>
                      )}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex justify-center">
                        {trial.result==='Pass' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                            <CheckCircle size={14} />
                            Pass
                          </span>
                        ) : trial.result==='Fail' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                            <XCircle size={14} />
                            Fail
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Pending</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden grid grid-cols-2 gap-3">
            {repeatabilityTest.trials.map((trial,index)=>(
              <div key={index} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-700">Trial {trial.trial}</span>
                  {trial.result==='Pass' ? (
                    <CheckCircle size={14} className="text-green-600" />
                  ) : trial.result==='Fail' ? (
                    <XCircle size={14} className="text-red-600" />
                  ) : null}
                </div>

                <p className="text-xs text-gray-500 mb-1">Standard: {trial.standard || '-'}</p>

                <div className="flex gap-2">
                  <input
                    type="number"
                    value={trial.observed}
                    onChange={(e)=>updateRepeatabilityTest(index,'observed',e.target.value)}
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Observed"
                    step={0.001}
                    disabled={isSaved || isVerified || !repeatabilityTest.standard}
                  />
                  <button
                    type="button"
                    onClick={()=>applyGatewayToRepeatability(index)}
                    disabled={isSaved || isVerified || !repeatabilityTest.standard || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                  >
                    Gateway
                  </button>
                </div>

                {trial.captureSource && (
                  <div className="mt-2">
                    <span className={sourceBadgeClass(trial.captureSource)}>
                      Source: {trial.captureSource}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-xs text-gray-500 mb-1">Mean</p>
              <p className="text-base font-semibold text-gray-900">{repeatabilityTest.mean || '-'}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-xs text-gray-500 mb-1">Standard Deviation</p>
              <p className="text-base font-semibold text-gray-900">{repeatabilityTest.standardDeviation || '-'}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-xs text-gray-500 mb-1">RSD (%)</p>
              <p className="text-base font-semibold text-gray-900">{repeatabilityTest.rsd || '-'}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-xs text-gray-500 mb-1">Overall</p>
              <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                repeatabilityTest.overallResult==='Pass'
                  ? 'bg-green-100 text-green-800'
                  : repeatabilityTest.overallResult==='Fail'
                  ? 'bg-red-100 text-red-800'
                  : 'bg-gray-100 text-gray-800'
              }`}>
                {repeatabilityTest.overallResult==='Pass' && <CheckCircle size={12} />}
                {repeatabilityTest.overallResult==='Fail' && <XCircle size={12} />}
                {repeatabilityTest.overallResult || 'Pending'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-purple-50 to-pink-50/50 px-4 py-3 border-b border-gray-200">
          <h4 className="text-sm font-medium text-gray-900 flex items-center gap-2">
            <Percent className="h-4 w-4 text-purple-600" />
            Uncertainty Test
          </h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-xs text-gray-500 mb-1">Criteria</p>
                <p className="text-xs text-gray-700">{uncertaintyTest.criteria}</p>
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-purple-50 rounded-lg p-4 border border-purple-200">
                  <p className="text-xs text-purple-600 mb-1">Calculated Value</p>
                  <p className="text-lg font-semibold text-purple-700">{uncertaintyTest.value || '-'}</p>
                </div>
                <div className={`rounded-lg p-4 border ${
                  uncertaintyTest.result==='Pass'
                    ? 'bg-green-50 border-green-200'
                    : uncertaintyTest.result==='Fail'
                    ? 'bg-red-50 border-red-200'
                    : 'bg-gray-50 border-gray-200'
                }`}>
                  <p className="text-xs text-gray-500 mb-1">Result</p>
                  <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium ${
                    uncertaintyTest.result==='Pass'
                      ? 'bg-green-100 text-green-800'
                      : uncertaintyTest.result==='Fail'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {uncertaintyTest.result==='Pass' && <CheckCircle size={16} />}
                    {uncertaintyTest.result==='Fail' && <XCircle size={16} />}
                    {uncertaintyTest.result || 'Not Calculated'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 border border-gray-200">
        <p className="flex items-start gap-2">
          <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
          <span>
            Perform 10 repeatability measurements using the selected standard weights targeting 100% of balance capacity.
            The system calculates mean, standard deviation, RSD, and uncertainty automatically. Manual entries are tagged as Manual,
            and gateway-applied entries are tagged as Gateway. RSD must be ≤0.05% and uncertainty must be ≤0.001.
          </span>
        </p>
      </div>
    </div>
  );
};

export default RepeatabilityUncertaintyTest;