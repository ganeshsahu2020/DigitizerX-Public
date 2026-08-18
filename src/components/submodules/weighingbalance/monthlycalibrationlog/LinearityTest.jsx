import React from 'react';
import {
  CheckCircle,
  XCircle,
  Ruler,
  AlertTriangle,
  Info,
  Lightbulb,
  X,
  Weight,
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

const LinearityTest=({
  linearityTest,
  setLinearityTest,
  standardWeights=[],
  selectedBalance,
  leastCountDigits=3,
  isSaved,
  isVerified,
  gatewayLive={weight:'',stable:0,status:0,loading:false,error:''},
  fetchGatewayLive=()=>{},
  applyGatewayToLinearity=()=>{}
})=>{
  const calcDigits=Number.isFinite(leastCountDigits) ? leastCountDigits : 3;
  const capacity=selectedBalance ? parseFloat(selectedBalance.capacity) || 0 : 0;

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

  const recalcOverallResult=(points=[])=>{
    if(points.every((p)=>p.result==='Pass'))return 'Pass';
    if(points.some((p)=>p.result==='Fail'))return 'Fail';
    return '';
  };

  const clearLinearityStandards=(index)=>{
    setLinearityTest((prev)=>{
      const updatedPoints=[...prev.points];
      updatedPoints[index+1]={
        ...updatedPoints[index+1],
        standardIds:[],
        standard:'',
        observed:'',
        min:'',
        max:'',
        validationMessage:'',
        result:'',
        captureSource:''
      };

      return {
        ...prev,
        points:updatedPoints,
        overallResult:recalcOverallResult(updatedPoints)
      };
    });
  };

  const updateLinearityStandards=(index,selectedIds)=>{
    const targetWeight=capacity*((index+1)*0.25);
    const selectedWeightsMap=standardWeights.reduce((acc,sw)=>({
      ...acc,
      [String(sw.id)]:parseFloat(sw.capacity) || 0
    }),{});
    const totalSelected=selectedIds.reduce(
      (sum,id)=>sum+(selectedWeightsMap[String(id)] || 0),
      0
    );
    const tolerance=0.05*targetWeight;

    setLinearityTest((prev)=>{
      const updatedPoints=[...prev.points];

      if(Math.abs(totalSelected-targetWeight)<=tolerance){
        const standard=totalSelected.toFixed(calcDigits);
        const min=(totalSelected-0.001*totalSelected).toFixed(calcDigits);
        const max=(totalSelected+0.001*totalSelected).toFixed(calcDigits);

        const currentPoint={
          ...updatedPoints[index+1],
          standardIds:selectedIds,
          standard,
          min,
          max,
          validationMessage:''
        };

        if(currentPoint.observed!==''){
          const observed=parseFloat(currentPoint.observed);
          const minNum=parseFloat(min);
          const maxNum=parseFloat(max);
          currentPoint.result=
            Number.isFinite(observed) && observed>=minNum && observed<=maxNum
              ? 'Pass'
              : 'Fail';
        }

        updatedPoints[index+1]=currentPoint;
      }else{
        updatedPoints[index+1]={
          ...updatedPoints[index+1],
          standardIds:selectedIds,
          standard:totalSelected.toFixed(calcDigits),
          min:'',
          max:'',
          validationMessage:`Selected weights sum to ${totalSelected.toFixed(calcDigits)} kg, which does not match the target ${targetWeight.toFixed(calcDigits)} kg (±5%). Please reselect or clear selection.`,
          result:'',
          captureSource:updatedPoints[index+1]?.captureSource || ''
        };
      }

      return {
        ...prev,
        points:updatedPoints,
        overallResult:recalcOverallResult(updatedPoints)
      };
    });
  };

  const updateLinearityTest=(index,field,value)=>{
    setLinearityTest((prev)=>{
      const updated={...prev,points:[...prev.points]};
      const point={...updated.points[index]};

      point[field]=value;

      if(field==='observed'){
        if(value===''){
          point.captureSource='';
          point.result='';
        }else{
          point.captureSource='Manual';
          const observed=parseFloat(value);
          const min=parseFloat(point.min);
          const max=parseFloat(point.max);
          const boundsValid=Number.isFinite(min) && Number.isFinite(max);
          point.result=boundsValid && Number.isFinite(observed) && observed>=min && observed<=max ? 'Pass' : 'Fail';
        }
      }

      updated.points[index]=point;
      updated.overallResult=recalcOverallResult(updated.points);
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
          <Ruler className="h-5 w-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Linearity Test</h3>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm border border-blue-200">
          <Info size={14} />
          <span>{linearityTest.criteria}</span>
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

      <div className="space-y-4">
        {linearityTest.points.slice(1).map((point,idx)=>{
          const target=capacity*((idx+1)*0.25);

          return (
            <div key={idx} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 px-4 py-3 border-b border-gray-200">
                <h4 className="text-sm font-medium text-gray-900 flex items-center gap-2">
                  <Weight className="h-4 w-4 text-blue-600" />
                  {point.weight} Point ({target.toFixed(calcDigits)} kg)
                </h4>
              </div>

              <div className="p-4 sm:p-5">
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Standard Weights
                    <span className="text-xs text-gray-500 ml-2">
                      (Target: {selectedBalance ? target.toFixed(calcDigits) : 'N/A'} kg - {point.weight} of capacity)
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1">
                      <div className="relative">
                        <select
                          multiple
                          value={point.standardIds || []}
                          onChange={(e)=>{
                            const selectedOptions=Array.from(e.target.selectedOptions,(o)=>o.value);
                            updateLinearityStandards(idx,selectedOptions);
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
                              className={(point.standardIds || []).includes(String(sw.id))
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
                            {calculateWeightSum(point.standardIds || [])} kg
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
                          {suggestWeightCombinations(target).map((combo,cIdx)=>(
                            <div key={cIdx} className="text-xs bg-white p-2 rounded border border-gray-200">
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

                  {point.validationMessage && (
                    <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-600 flex items-center gap-2">
                        <AlertTriangle size={16} />
                        {point.validationMessage}
                      </p>
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={()=>clearLinearityStandards(idx)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={isSaved || isVerified || !(point.standardIds || []).length}
                    >
                      <X size={14} />
                      Clear Selection
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-gray-50 to-gray-100/50 px-4 py-3 border-b border-gray-200">
          <h4 className="text-sm font-medium text-gray-700">Test Results</h4>
        </div>

        <div className="p-4 sm:p-5">
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Weight %</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Standard Weight(s)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Observed (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Min (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Max (kg)</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Source</th>
                  <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700">Result</th>
                </tr>
              </thead>
              <tbody>
                {linearityTest.points.map((point,index)=>(
                  <tr key={index} className="hover:bg-gray-50 transition-colors">
                    <td className="border border-gray-200 px-4 py-3 text-sm font-medium text-gray-900">
                      {point.weight}
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {(point.standardIds || []).length ? (
                        <div className="flex flex-wrap gap-1">
                          {(point.standardIds || []).map((id)=>{
                            const sw=standardWeights.find((s)=>String(s.id)===String(id));
                            return sw ? (
                              <span key={id} className="inline-flex items-center px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">
                                {sw.standard_weight_id}
                              </span>
                            ) : '';
                          })}
                        </div>
                      ) : (
                        point.standard || '-'
                      )}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={point.observed}
                          onChange={(e)=>updateLinearityTest(index,'observed',e.target.value)}
                          className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                          placeholder="Enter value"
                          step={0.001}
                          disabled={isSaved || isVerified || (index>0 && !point.standard)}
                        />
                        <button
                          type="button"
                          onClick={()=>applyGatewayToLinearity(index)}
                          disabled={isSaved || isVerified || (index>0 && !point.standard) || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                        >
                          <ClipboardType size={14} />
                          Use Gateway
                        </button>
                      </div>
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {point.min ? parseFloat(point.min).toFixed(calcDigits) : '-'}
                    </td>
                    <td className="border border-gray-200 px-4 py-3 text-sm text-gray-600">
                      {point.max ? parseFloat(point.max).toFixed(calcDigits) : '-'}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      {point.captureSource ? (
                        <span className={sourceBadgeClass(point.captureSource)}>
                          {point.captureSource}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Pending</span>
                      )}
                    </td>
                    <td className="border border-gray-200 px-4 py-3">
                      <div className="flex justify-center">
                        {point.result==='Pass' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                            <CheckCircle size={14} />
                            Pass
                          </span>
                        ) : point.result==='Fail' ? (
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
            {linearityTest.points.map((point,index)=>(
              <div key={index} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">{point.weight}</span>
                  {point.result==='Pass' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                      <CheckCircle size={12} />
                      Pass
                    </span>
                  ) : point.result==='Fail' ? (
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
                    <label className="block text-xs text-gray-500 mb-1">Standard Weights</label>
                    <div className="text-sm">
                      {(point.standardIds || []).length ? (
                        <div className="flex flex-wrap gap-1">
                          {(point.standardIds || []).map((id)=>{
                            const sw=standardWeights.find((s)=>String(s.id)===String(id));
                            return sw ? (
                              <span key={id} className="inline-flex items-center px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">
                                {sw.standard_weight_id}
                              </span>
                            ) : '';
                          })}
                        </div>
                      ) : (
                        point.standard || '-'
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Observed Weight (kg)</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={point.observed}
                        onChange={(e)=>updateLinearityTest(index,'observed',e.target.value)}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Enter value"
                        step={0.001}
                        disabled={isSaved || isVerified || (index>0 && !point.standard)}
                      />
                      <button
                        type="button"
                        onClick={()=>applyGatewayToLinearity(index)}
                        disabled={isSaved || isVerified || (index>0 && !point.standard) || gatewayLive?.weight==='' || gatewayLive?.weight==null}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                      >
                        Gateway
                      </button>
                    </div>
                  </div>

                  {point.captureSource && (
                    <div>
                      <span className={sourceBadgeClass(point.captureSource)}>
                        Source: {point.captureSource}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Min (kg)</label>
                      <div className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-600">
                        {point.min ? parseFloat(point.min).toFixed(calcDigits) : '-'}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Max (kg)</label>
                      <div className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-600">
                        {point.max ? parseFloat(point.max).toFixed(calcDigits) : '-'}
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
              linearityTest.overallResult==='Pass'
                ? 'bg-green-100 text-green-800 border border-green-200'
                : linearityTest.overallResult==='Fail'
                ? 'bg-red-100 text-red-800 border border-red-200'
                : 'bg-gray-100 text-gray-600 border border-gray-200'
            }`}>
              {linearityTest.overallResult==='Pass' && <CheckCircle size={16} />}
              {linearityTest.overallResult==='Fail' && <XCircle size={16} />}
              {linearityTest.overallResult || 'Not Completed'}
            </span>
          </div>
        </div>
      </div>

      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 border border-gray-200">
        <p className="flex items-start gap-2">
          <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
          <span>
            For each linearity point (0%, 25%, 50%, 75%, 100%), select standard weights that sum to approximately the target weight
            (within ±5% tolerance). The min and max values will be calculated automatically. Enter observed readings manually
            or use the gateway live value for a point. Manual entries are tagged as Manual, and gateway-applied entries are tagged as Gateway.
            All points must pass for overall success.
          </span>
        </p>
      </div>
    </div>
  );
};

export default LinearityTest;