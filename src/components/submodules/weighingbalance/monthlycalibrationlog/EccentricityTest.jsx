import React from 'react';
import {
  CheckCircle,
  XCircle,
  Scale,
  AlertTriangle,
  Info,
  Lightbulb,
  X,
  Radio,
  ClipboardType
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

const EccentricityTest=({
  eccentricityTest,
  setEccentricityTest,
  standardWeights=[],
  selectedBalance,
  leastCountDigits=3,
  isSaved,
  isVerified,
  gatewayLive={weight:'',stable:0,status:0,loading:false,error:''},
  fetchGatewayLive=()=>{},
  applyGatewayToEccentricity=()=>{}
})=>{
  const calcDigits=Number.isFinite(leastCountDigits) ? leastCountDigits : 3;
  const capacity=selectedBalance ? parseFloat(selectedBalance.capacity) || 0 : 0;
  const targetWeight=capacity;

  const calculateWeightSum=(standardIds=[])=>{
    const sum=standardIds.reduce((acc,id)=>{
      const sw=standardWeights.find((x)=>String(x.id)===String(id));
      return acc+(sw ? parseFloat(sw.capacity) || 0 : 0);
    },0);
    return sum.toFixed(calcDigits);
  };

  const suggestWeightCombinations=(tgt)=>{
    const sorted=[...standardWeights].sort(
      (a,b)=>(parseFloat(b.capacity) || 0)-(parseFloat(a.capacity) || 0)
    );
    const combinations=[];
    const tolerance=0.05*tgt;

    const dfs=(currentSum,index,combo)=>{
      if(Math.abs(currentSum-tgt)<=tolerance && combo.length>0){
        combinations.push([...combo]);
        return;
      }
      if(index>=sorted.length || currentSum>tgt+tolerance)return;

      const w=parseFloat(sorted[index].capacity) || 0;

      if(currentSum+w<=tgt+tolerance){
        dfs(currentSum+w,index+1,[...combo,String(sorted[index].id)]);
      }
      dfs(currentSum,index+1,combo);
    };

    dfs(0,0,[]);
    return combinations.slice(0,3);
  };

  const clearEccentricityStandards=()=>{
    setEccentricityTest((prev)=>({
      ...prev,
      standardIds:[],
      standard:'',
      validationMessage:'',
      positions:(prev.positions || []).map((pos)=>({
        ...pos,
        observed:'',
        min:'',
        max:'',
        result:'',
        captureSource:''
      })),
      overallResult:''
    }));
  };

  const updateEccentricityStandards=(selectedIds)=>{
    const selectedWeightsMap=standardWeights.reduce((acc,sw)=>({
      ...acc,
      [String(sw.id)]:parseFloat(sw.capacity) || 0
    }),{});

    const totalSelected=selectedIds.reduce(
      (sum,id)=>sum+(selectedWeightsMap[String(id)] || 0),
      0
    );
    const tolerance=0.05*targetWeight;

    setEccentricityTest((prev)=>{
      if(Math.abs(totalSelected-targetWeight)<=tolerance){
        const min=(totalSelected-0.001*totalSelected).toFixed(calcDigits);
        const max=(totalSelected+0.001*totalSelected).toFixed(calcDigits);

        const updatedPositions=(prev.positions || []).map((pos)=>{
          const observed=parseFloat(pos.observed);
          const minNum=parseFloat(min);
          const maxNum=parseFloat(max);
          const hasObserved=Number.isFinite(observed);

          return {
            ...pos,
            min,
            max,
            result:hasObserved && observed>=minNum && observed<=maxNum ? 'Pass' : hasObserved ? 'Fail' : ''
          };
        });

        return {
          ...prev,
          standardIds:selectedIds,
          standard:totalSelected.toFixed(calcDigits),
          positions:updatedPositions,
          validationMessage:'',
          overallResult:
            updatedPositions.length>0 && updatedPositions.every((p)=>p.result==='Pass')
              ? 'Pass'
              : updatedPositions.some((p)=>p.result==='Fail')
              ? 'Fail'
              : ''
        };
      }

      return {
        ...prev,
        standardIds:selectedIds,
        standard:totalSelected.toFixed(calcDigits),
        positions:(prev.positions || []).map((pos)=>({
          ...pos,
          min:'',
          max:'',
          result:'',
          captureSource:pos.captureSource || ''
        })),
        validationMessage:`Selected weights sum to ${totalSelected.toFixed(calcDigits)} kg, which does not match the target ${targetWeight.toFixed(calcDigits)} kg (±5%). Please reselect or clear selection.`,
        overallResult:''
      };
    });
  };

  const updateEccentricityTest=(index,field,value)=>{
    setEccentricityTest((prev)=>{
      const updated={...prev,positions:[...(prev.positions || [])]};
      const pos={...(updated.positions[index] || {})};

      pos[field]=value;

      if(field==='observed'){
        pos.captureSource=value!=='' ? 'Manual' : '';
        const observed=parseFloat(value);
        const min=parseFloat(pos.min);
        const max=parseFloat(pos.max);
        const boundsValid=Number.isFinite(min) && Number.isFinite(max);

        if(value===''){
          pos.result='';
        }else{
          pos.result=boundsValid && Number.isFinite(observed) && observed>=min && observed<=max ? 'Pass' : 'Fail';
        }
      }

      updated.positions[index]=pos;
      updated.overallResult=
        (updated.positions || []).length>0 &&
        (updated.positions || []).every((p)=>p.result==='Pass')
          ? 'Pass'
          : (updated.positions || []).some((p)=>p.result==='Fail')
          ? 'Fail'
          : '';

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
          <Scale className="h-5 w-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Eccentricity Test</h3>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm border border-blue-200">
          <Info size={14} />
          <span>{eccentricityTest?.criteria}</span>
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
        <div className="bg-gradient-to-r from-gray-50 to-gray-100/50 px-4 py-3 border-b border-gray-200">
          <h4 className="text-sm font-medium text-gray-700 flex items-center gap-2">
            <Scale className="h-4 w-4 text-blue-600" />
            Standard Weight Selection
          </h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Standard Weights for Eccentricity
              <span className="text-xs text-gray-500 ml-2">
                (Target: {capacity ? targetWeight.toFixed(calcDigits) : 'N/A'} kg - 100% of balance capacity)
              </span>
            </label>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <select
                    multiple
                    value={eccentricityTest?.standardIds || []}
                    onChange={(e)=>{
                      const selectedOptions=Array.from(e.target.selectedOptions,(o)=>o.value);
                      updateEccentricityStandards(selectedOptions);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm min-h-[140px]"
                    disabled={isSaved || isVerified}
                    size={5}
                  >
                    {standardWeights.length===0 && (
                      <option value="" disabled>No standard weights available</option>
                    )}
                    {standardWeights.map((sw)=>(
                      <option
                        key={sw.id}
                        value={String(sw.id)}
                        className={(eccentricityTest?.standardIds || []).includes(String(sw.id))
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
                    <p className="text-lg font-semibold text-gray-900">
                      {calculateWeightSum(eccentricityTest?.standardIds || [])} kg
                    </p>
                  </div>
                  <div className="flex-1 bg-blue-50 rounded-lg px-3 py-2">
                    <p className="text-xs text-blue-600">Target</p>
                    <p className="text-lg font-semibold text-blue-700">
                      {targetWeight.toFixed(calcDigits)} kg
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
                    {suggestWeightCombinations(targetWeight).map((combo,idx)=>(
                      <div key={idx} className="text-xs bg-white p-2 rounded border border-gray-200">
                        {combo.map((id)=>{
                          const sw=standardWeights.find((s)=>String(s.id)===String(id));
                          return sw ? `${sw.standard_weight_id} (${sw.capacity} kg)` : '';
                        }).join(' + ')}
                      </div>
                    ))}
                    {capacity>0 && !suggestWeightCombinations(targetWeight).length && (
                      <p className="text-xs text-amber-600">No good combinations found within ±5%.</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {eccentricityTest?.validationMessage && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600 flex items-center gap-2">
                  <AlertTriangle size={16} />
                  {eccentricityTest.validationMessage}
                </p>
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <button
                onClick={clearEccentricityStandards}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isSaved || isVerified || !(eccentricityTest?.standardIds || []).length}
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
          <h4 className="text-sm font-medium text-gray-700">Test Positions</h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Position</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Observed Weight (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Min (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Max (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Source</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Result</th>
                </tr>
              </thead>
              <tbody>
                {(eccentricityTest?.positions || []).map((pos,index)=>(
                  <tr key={index} className="hover:bg-gray-50 transition-colors">
                    <td className="border border-gray-200 px-4 py-3 text-sm font-medium text-gray-900">
                      {pos.name}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={pos.observed}
                          onChange={(e)=>updateEccentricityTest(index,'observed',e.target.value)}
                          className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                          placeholder="Enter value"
                          step={0.001}
                          disabled={isSaved || isVerified || !eccentricityTest?.standard}
                        />
                        <button
                          type="button"
                          onClick={()=>applyGatewayToEccentricity(index)}
                          disabled={isSaved || isVerified || !eccentricityTest?.standard || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                        >
                          <ClipboardType size={14} />
                          Use Gateway
                        </button>
                      </div>
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {pos.min ? parseFloat(pos.min).toFixed(calcDigits) : '-'}
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {pos.max ? parseFloat(pos.max).toFixed(calcDigits) : '-'}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      {pos.captureSource ? (
                        <span className={sourceBadgeClass(pos.captureSource)}>
                          {pos.captureSource}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Pending</span>
                      )}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex justify-center">
                        {pos.result==='Pass' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                            <CheckCircle size={14} />
                            Pass
                          </span>
                        ) : pos.result==='Fail' ? (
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

          <div className="sm:hidden space-y-3">
            {(eccentricityTest?.positions || []).map((pos,index)=>(
              <div key={index} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">{pos.name}</span>
                  {pos.result==='Pass' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                      <CheckCircle size={12} />
                      Pass
                    </span>
                  ) : pos.result==='Fail' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                      <XCircle size={12} />
                      Fail
                    </span>
                  ) : (
                    <span className="text-xs text-gray-400">Pending</span>
                  )}
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Observed Weight (kg)</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={pos.observed}
                        onChange={(e)=>updateEccentricityTest(index,'observed',e.target.value)}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Enter value"
                        step={0.001}
                        disabled={isSaved || isVerified || !eccentricityTest?.standard}
                      />
                      <button
                        type="button"
                        onClick={()=>applyGatewayToEccentricity(index)}
                        disabled={isSaved || isVerified || !eccentricityTest?.standard || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                      >
                        Gateway
                      </button>
                    </div>
                  </div>

                  {pos.captureSource && (
                    <div>
                      <span className={sourceBadgeClass(pos.captureSource)}>
                        Source: {pos.captureSource}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Min (kg)</label>
                      <div className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-600">
                        {pos.min ? parseFloat(pos.min).toFixed(calcDigits) : '-'}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Max (kg)</label>
                      <div className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-600">
                        {pos.max ? parseFloat(pos.max).toFixed(calcDigits) : '-'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">Overall Result:</span>
            <span className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
              eccentricityTest?.overallResult==='Pass'
                ? 'bg-green-100 text-green-800 border border-green-200'
                : eccentricityTest?.overallResult==='Fail'
                ? 'bg-red-100 text-red-800 border border-red-200'
                : 'bg-gray-100 text-gray-600 border border-gray-200'
            }`}>
              {eccentricityTest?.overallResult==='Pass' && <CheckCircle size={16} />}
              {eccentricityTest?.overallResult==='Fail' && <XCircle size={16} />}
              {eccentricityTest?.overallResult || 'Not Completed'}
            </span>
          </div>
        </div>
      </div>

      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 border border-gray-200">
        <p className="flex items-start gap-2">
          <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
          <span>
            Select standard weights that sum to approximately {targetWeight.toFixed(calcDigits)} kg (within ±5% tolerance).
            The min and max values for each position will be calculated automatically based on the selected weights.
            Enter observed readings manually or use the gateway live value for a position. Manual entries are tagged as Manual,
            and gateway-applied entries are tagged as Gateway.
          </span>
        </p>
      </div>
    </div>
  );
};

export default EccentricityTest;