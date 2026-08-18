export const DEFAULT_ENVIRONMENT_LIMITS={
  temperatureTarget:22,
  temperatureTolerancePlus:3,
  temperatureToleranceMinus:3,
  temperatureMin:19,
  temperatureMax:25,
  temperatureLimitMode:"range",
  humidityMin:null,
  humidityMax:60,
  humidityLimitMode:"max_only",
  dpTarget:15,
  dpTolerancePlus:5,
  dpToleranceMinus:5,
  dpMin:10,
  dpMax:20,
  dpLimitMode:"range",
  dpUnit:"Pa"
};

const normalizeStatusValue=(value)=>{
  const normalized=String(value||"").trim().toLowerCase();

  if(normalized==="warning") return "Warning";
  if(normalized==="alert"||normalized==="critical") return "Alert";
  return "Normal";
};

const normalizeSeverityValue=(value)=>{
  const normalized=String(value||"").trim().toLowerCase();

  if(normalized==="critical") return "critical";
  if(normalized==="high") return "high";
  if(normalized==="warning") return "warning";
  if(normalized==="paused") return "paused";
  return "normal";
};

const isNearHighAlertType=(alertType)=>{
  return[
    "temperature_near_high",
    "humidity_near_high",
    "dp_near_high"
  ].includes(String(alertType||"").trim().toLowerCase());
};

const isNearLowAlertType=(alertType)=>{
  return[
    "temperature_near_low",
    "humidity_near_low",
    "dp_near_low"
  ].includes(String(alertType||"").trim().toLowerCase());
};

const isHighAlertType=(alertType)=>{
  return[
    "temperature_high",
    "humidity_high",
    "dp_high"
  ].includes(String(alertType||"").trim().toLowerCase());
};

const isLowAlertType=(alertType)=>{
  return[
    "temperature_low",
    "humidity_low",
    "dp_low"
  ].includes(String(alertType||"").trim().toLowerCase());
};

export const round1=(value)=>{
  if(value==null||value==="") return null;
  const num=Number(value);
  if(Number.isNaN(num)) return null;
  return Math.round(num*10)/10;
};

export const round2=(value)=>{
  if(value==null||value==="") return null;
  const num=Number(value);
  if(Number.isNaN(num)) return null;
  return Math.round(num*100)/100;
};

export const normalizeLimits=(limits={})=>({
  temperatureTarget:limits.temperatureTarget ?? limits.temperature_target ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureTarget,
  temperatureTolerancePlus:limits.temperatureTolerancePlus ?? limits.temperature_tolerance_plus ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureTolerancePlus,
  temperatureToleranceMinus:limits.temperatureToleranceMinus ?? limits.temperature_tolerance_minus ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureToleranceMinus,
  temperatureMin:limits.temperatureMin ?? limits.temperature_min ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureMin,
  temperatureMax:limits.temperatureMax ?? limits.temperature_max ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureMax,
  temperatureLimitMode:limits.temperatureLimitMode ?? limits.temperature_limit_mode ?? DEFAULT_ENVIRONMENT_LIMITS.temperatureLimitMode,
  humidityMin:limits.humidityMin ?? limits.humidity_min ?? DEFAULT_ENVIRONMENT_LIMITS.humidityMin,
  humidityMax:limits.humidityMax ?? limits.humidity_max ?? DEFAULT_ENVIRONMENT_LIMITS.humidityMax,
  humidityLimitMode:limits.humidityLimitMode ?? limits.humidity_limit_mode ?? DEFAULT_ENVIRONMENT_LIMITS.humidityLimitMode,
  dpTarget:limits.dpTarget ?? limits.dp_target ?? DEFAULT_ENVIRONMENT_LIMITS.dpTarget,
  dpTolerancePlus:limits.dpTolerancePlus ?? limits.dp_tolerance_plus ?? DEFAULT_ENVIRONMENT_LIMITS.dpTolerancePlus,
  dpToleranceMinus:limits.dpToleranceMinus ?? limits.dp_tolerance_minus ?? DEFAULT_ENVIRONMENT_LIMITS.dpToleranceMinus,
  dpMin:limits.dpMin ?? limits.dp_min ?? DEFAULT_ENVIRONMENT_LIMITS.dpMin,
  dpMax:limits.dpMax ?? limits.dp_max ?? DEFAULT_ENVIRONMENT_LIMITS.dpMax,
  dpLimitMode:limits.dpLimitMode ?? limits.dp_limit_mode ?? DEFAULT_ENVIRONMENT_LIMITS.dpLimitMode,
  dpUnit:limits.dpUnit ?? limits.dp_unit ?? DEFAULT_ENVIRONMENT_LIMITS.dpUnit
});

export const isRoomPaused=(room)=>{
  return room?.monitoringEnabled===false||room?.monitoringPaused===true;
};

export const getRoomDPValue=(room)=>{
  return room?.differentialPressure ?? room?.differential_pressure ?? room?.dp ?? null;
};

export const getRoomDPUnit=(room,fallback="Pa")=>{
  return room?.dpUnit||room?.dp_unit||room?.limits?.dpUnit||room?.limits?.dp_unit||fallback;
};

export const formatEnvironmentSourceLabel=(source)=>{
  const normalized=String(source||"seed").trim().toLowerCase();

  if(normalized==="gateway") return "Live Gateway";
  if(normalized==="supabase") return "Live Database";
  if(normalized==="manual_simulator") return "Manual Simulator";
  if(normalized==="seed") return "Seed Simulation";

  return String(source||"Seed Simulation");
};

export const calculateTrend=(current,previous,threshold=0.3)=>{
  if(current==null||previous==null) return "stable";

  const diff=Number(current)-Number(previous);
  if(Number.isNaN(diff)||Math.abs(diff)<threshold) return "stable";
  return diff>0 ? "rising" : "falling";
};

export const evaluateTemperature=(temperature,limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);
  const value=Number(temperature);
  const mode=limits.temperatureLimitMode;

  if(!Number.isFinite(value)){
    return{
      status:"Normal",
      alertType:null,
      limitValue:null,
      message:"",
      unit:"°C"
    };
  }

  if(mode==="max_only"){
    const max=Number(limits.temperatureMax);

    if(value>max){
      return{
        status:"Alert",
        alertType:"temperature_high",
        limitValue:max,
        message:`Temperature above approved limit of ${max}°C`,
        unit:"°C"
      };
    }

    if(value>=max-0.5){
      return{
        status:"Warning",
        alertType:"temperature_near_high",
        limitValue:max,
        message:`Temperature approaching approved limit of ${max}°C`,
        unit:"°C"
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:max,
      message:"",
      unit:"°C"
    };
  }

  if(mode==="min_only"){
    const min=Number(limits.temperatureMin);

    if(value<min){
      return{
        status:"Alert",
        alertType:"temperature_low",
        limitValue:min,
        message:`Temperature below approved limit of ${min}°C`,
        unit:"°C"
      };
    }

    if(value<=min+0.5){
      return{
        status:"Warning",
        alertType:"temperature_near_low",
        limitValue:min,
        message:`Temperature approaching approved minimum of ${min}°C`,
        unit:"°C"
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:min,
      message:"",
      unit:"°C"
    };
  }

  const min=Number(limits.temperatureMin);
  const max=Number(limits.temperatureMax);

  if(value>max){
    return{
      status:"Alert",
      alertType:"temperature_high",
      limitValue:max,
      message:`Temperature above approved range max of ${max}°C`,
      unit:"°C"
    };
  }

  if(value<min){
    return{
      status:"Alert",
      alertType:"temperature_low",
      limitValue:min,
      message:`Temperature below approved range min of ${min}°C`,
      unit:"°C"
    };
  }

  if(value>=max-0.5){
    return{
      status:"Warning",
      alertType:"temperature_near_high",
      limitValue:max,
      message:`Temperature approaching approved range max of ${max}°C`,
      unit:"°C"
    };
  }

  if(value<=min+0.5){
    return{
      status:"Warning",
      alertType:"temperature_near_low",
      limitValue:min,
      message:`Temperature approaching approved range min of ${min}°C`,
      unit:"°C"
    };
  }

  return{
    status:"Normal",
    alertType:null,
    limitValue:max,
    message:"",
    unit:"°C"
  };
};

export const evaluateHumidity=(humidity,limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);
  const value=Number(humidity);
  const mode=limits.humidityLimitMode;

  if(!Number.isFinite(value)){
    return{
      status:"Normal",
      alertType:null,
      limitValue:null,
      message:"",
      unit:"%"
    };
  }

  if(mode==="max_only"){
    const max=Number(limits.humidityMax);

    if(value>max){
      return{
        status:"Alert",
        alertType:"humidity_high",
        limitValue:max,
        message:`Humidity above approved limit of ${max}%`,
        unit:"%"
      };
    }

    if(value>=max-2){
      return{
        status:"Warning",
        alertType:"humidity_near_high",
        limitValue:max,
        message:`Humidity approaching approved limit of ${max}%`,
        unit:"%"
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:max,
      message:"",
      unit:"%"
    };
  }

  if(mode==="min_only"){
    const min=Number(limits.humidityMin);

    if(value<min){
      return{
        status:"Alert",
        alertType:"humidity_low",
        limitValue:min,
        message:`Humidity below approved limit of ${min}%`,
        unit:"%"
      };
    }

    if(value<=min+2){
      return{
        status:"Warning",
        alertType:"humidity_near_low",
        limitValue:min,
        message:`Humidity approaching approved minimum of ${min}%`,
        unit:"%"
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:min,
      message:"",
      unit:"%"
    };
  }

  const min=Number(limits.humidityMin);
  const max=Number(limits.humidityMax);

  if(value>max){
    return{
      status:"Alert",
      alertType:"humidity_high",
      limitValue:max,
      message:`Humidity above approved range max of ${max}%`,
      unit:"%"
    };
  }

  if(value<min){
    return{
      status:"Alert",
      alertType:"humidity_low",
      limitValue:min,
      message:`Humidity below approved range min of ${min}%`,
      unit:"%"
    };
  }

  if(value>=max-2){
    return{
      status:"Warning",
      alertType:"humidity_near_high",
      limitValue:max,
      message:`Humidity approaching approved range max of ${max}%`,
      unit:"%"
    };
  }

  if(value<=min+2){
    return{
      status:"Warning",
      alertType:"humidity_near_low",
      limitValue:min,
      message:`Humidity approaching approved range min of ${min}%`,
      unit:"%"
    };
  }

  return{
    status:"Normal",
    alertType:null,
    limitValue:max,
    message:"",
    unit:"%"
  };
};

export const evaluateDifferentialPressure=(differentialPressure,limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);
  const value=Number(differentialPressure);
  const mode=limits.dpLimitMode;
  const unit=limits.dpUnit||"Pa";

  if(!Number.isFinite(value)){
    return{
      status:"Normal",
      alertType:null,
      limitValue:null,
      message:"",
      unit
    };
  }

  if(mode==="max_only"){
    const max=Number(limits.dpMax);

    if(value>max){
      return{
        status:"Alert",
        alertType:"dp_high",
        limitValue:max,
        message:`Differential pressure above approved limit of ${max} ${unit}`,
        unit
      };
    }

    if(value>=max-0.5){
      return{
        status:"Warning",
        alertType:"dp_near_high",
        limitValue:max,
        message:`Differential pressure approaching approved limit of ${max} ${unit}`,
        unit
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:max,
      message:"",
      unit
    };
  }

  if(mode==="min_only"){
    const min=Number(limits.dpMin);

    if(value<min){
      return{
        status:"Alert",
        alertType:"dp_low",
        limitValue:min,
        message:`Differential pressure below approved limit of ${min} ${unit}`,
        unit
      };
    }

    if(value<=min+0.5){
      return{
        status:"Warning",
        alertType:"dp_near_low",
        limitValue:min,
        message:`Differential pressure approaching approved minimum of ${min} ${unit}`,
        unit
      };
    }

    return{
      status:"Normal",
      alertType:null,
      limitValue:min,
      message:"",
      unit
    };
  }

  const min=Number(limits.dpMin);
  const max=Number(limits.dpMax);

  if(value>max){
    return{
      status:"Alert",
      alertType:"dp_high",
      limitValue:max,
      message:`Differential pressure above approved range max of ${max} ${unit}`,
      unit
    };
  }

  if(value<min){
    return{
      status:"Alert",
      alertType:"dp_low",
      limitValue:min,
      message:`Differential pressure below approved range min of ${min} ${unit}`,
      unit
    };
  }

  if(value>=max-0.5){
    return{
      status:"Warning",
      alertType:"dp_near_high",
      limitValue:max,
      message:`Differential pressure approaching approved range max of ${max} ${unit}`,
      unit
    };
  }

  if(value<=min+0.5){
    return{
      status:"Warning",
      alertType:"dp_near_low",
      limitValue:min,
      message:`Differential pressure approaching approved range min of ${min} ${unit}`,
      unit
    };
  }

  return{
    status:"Normal",
    alertType:null,
    limitValue:max,
    message:"",
    unit
  };
};

export const getDerivedAlertType=(room)=>{
  if(room?.alertType) return room.alertType;
  if(!room) return "environment_normal";

  const limits=normalizeLimits(room.limits||{});
  const dpEval=evaluateDifferentialPressure(getRoomDPValue(room),limits);
  const tempEval=evaluateTemperature(room.temperature,limits);
  const humidityEval=evaluateHumidity(room.humidity,limits);

  if(dpEval.alertType) return dpEval.alertType;
  if(tempEval.alertType) return tempEval.alertType;
  if(humidityEval.alertType) return humidityEval.alertType;

  if(normalizeStatusValue(room.evaluatedStatus||room.status)==="Warning") return "environment_warning";
  if(normalizeStatusValue(room.evaluatedStatus||room.status)==="Alert") return "environment_alert";
  return "environment_normal";
};

const getIncomingPrimaryEvaluation=(room)=>{
  if(!room) return null;

  const explicitStatus=normalizeStatusValue(room.evaluatedStatus||room.status);
  const hasIncomingSignal=
    explicitStatus!=="Normal"||
    room?.alertType||
    room?.actualValue!=null||
    room?.limitValue!=null||
    room?.alertMessage||
    room?.message;

  if(!hasIncomingSignal){
    return null;
  }

  return{
    source:room?.parameterName||null,
    status:explicitStatus,
    alertType:room?.alertType||null,
    message:room?.alertMessage||room?.message||"",
    actualValue:room?.actualValue ?? null,
    actualUnit:room?.actualUnit ?? null,
    limitValue:room?.limitValue ?? null,
    limitUnit:room?.limitUnit ?? null
  };
};

export const getPrimaryEvaluation=(room)=>{
  const incoming=getIncomingPrimaryEvaluation(room);
  if(incoming) return incoming;

  const limits=normalizeLimits(room?.limits||{});
  const dpValue=getRoomDPValue(room);

  const dpEval=evaluateDifferentialPressure(dpValue,limits);
  const tempEval=evaluateTemperature(room?.temperature,limits);
  const humidityEval=evaluateHumidity(room?.humidity,limits);

  if(dpEval.status==="Alert"){
    return{
      source:"dp",
      ...dpEval,
      actualValue:round2(dpValue),
      actualUnit:dpEval.unit,
      limitUnit:dpEval.unit
    };
  }

  if(tempEval.status==="Alert"){
    return{
      source:"temperature",
      ...tempEval,
      actualValue:round1(room?.temperature),
      actualUnit:tempEval.unit,
      limitUnit:tempEval.unit
    };
  }

  if(humidityEval.status==="Alert"){
    return{
      source:"humidity",
      ...humidityEval,
      actualValue:round1(room?.humidity),
      actualUnit:humidityEval.unit,
      limitUnit:humidityEval.unit
    };
  }

  if(dpEval.status==="Warning"){
    return{
      source:"dp",
      ...dpEval,
      actualValue:round2(dpValue),
      actualUnit:dpEval.unit,
      limitUnit:dpEval.unit
    };
  }

  if(tempEval.status==="Warning"){
    return{
      source:"temperature",
      ...tempEval,
      actualValue:round1(room?.temperature),
      actualUnit:tempEval.unit,
      limitUnit:tempEval.unit
    };
  }

  if(humidityEval.status==="Warning"){
    return{
      source:"humidity",
      ...humidityEval,
      actualValue:round1(room?.humidity),
      actualUnit:humidityEval.unit,
      limitUnit:humidityEval.unit
    };
  }

  return{
    source:null,
    status:"Normal",
    alertType:null,
    message:"",
    actualValue:null,
    actualUnit:null,
    limitValue:null,
    limitUnit:null
  };
};

export const calculateAlertSeverity=(actual,limitValue)=>{
  const actualNum=Number(actual);
  const limitNum=Number(limitValue);

  if(!Number.isFinite(actualNum)||!Number.isFinite(limitNum)||limitNum===0) return "warning";

  const deviationPct=Math.abs(((actualNum-limitNum)/Math.abs(limitNum))*100);

  if(deviationPct>=20) return "critical";
  if(deviationPct>=10) return "high";
  return "warning";
};

export const getAlertSeverity=(room)=>{
  if(!room) return "normal";
  if(isRoomPaused(room)) return "paused";

  const explicitSeverity=normalizeSeverityValue(room?.alertSeverity);
  if(explicitSeverity!=="normal"){
    return explicitSeverity;
  }

  if(room.deviationFlag) return "critical";
  if(normalizeStatusValue(room.evaluatedStatus||room.status)==="Warning") return "warning";
  if(normalizeStatusValue(room.evaluatedStatus||room.status)!=="Alert") return "normal";

  const primary=getPrimaryEvaluation(room);

  if(primary.actualValue==null||primary.limitValue==null){
    return "high";
  }

  return calculateAlertSeverity(primary.actualValue,primary.limitValue);
};

export const buildRoomStatus=(room,previousRoom=null,monitored=true)=>{
  const limits=normalizeLimits(room?.limits||{});
  const temperature=round1(room?.temperature);
  const humidity=round1(room?.humidity);
  const differentialPressure=round2(getRoomDPValue(room));
  const roomName=room?.name||room?.roomName||room?.roomId||room?.id||"Room";

  let status="Normal";
  let alertType=null;
  let alertMessage="";
  let alertSeverity="normal";
  let deviationFlag=false;
  let actualValue=null;
  let actualUnit=null;
  let limitValue=null;
  let limitUnit=null;

  if(!monitored){
    status="Normal";
    alertType=null;
    alertMessage="Monitoring paused for this room";
    alertSeverity="normal";
    deviationFlag=false;
  }else{
    const primary=getPrimaryEvaluation({
      ...room,
      temperature,
      humidity,
      differentialPressure,
      dp:differentialPressure,
      limits
    });

    status=normalizeStatusValue(primary.status||room?.evaluatedStatus||room?.status);
    alertType=primary.alertType||null;
    alertMessage=primary.message
      ? primary.message.startsWith(roomName) ? primary.message : `${roomName}: ${primary.message}`
      : room?.alertMessage||room?.message||"";
    actualValue=primary.actualValue;
    actualUnit=primary.actualUnit;
    limitValue=primary.limitValue;
    limitUnit=primary.limitUnit;

    if(status==="Alert"){
      deviationFlag=Boolean(room?.deviationFlag ?? true);
      alertSeverity=normalizeSeverityValue(room?.alertSeverity);
      if(alertSeverity==="normal"){
        alertSeverity=primary.actualValue!=null&&primary.limitValue!=null
          ? calculateAlertSeverity(primary.actualValue,primary.limitValue)
          : room?.deviationFlag
            ? "critical"
            : "high";
      }
    }else if(status==="Warning"){
      deviationFlag=Boolean(room?.deviationFlag ?? false);
      alertSeverity="warning";
    }else{
      deviationFlag=Boolean(room?.deviationFlag ?? false);
      alertSeverity=deviationFlag ? "critical" : "normal";
    }
  }

  return{
    ...room,
    roomId:room?.roomId||room?.id,
    roomName:room?.roomName||room?.name,
    sensorName:room?.sensorName||room?.sensorId,
    temperature,
    humidity,
    differentialPressure,
    dp:differentialPressure,
    dpUnit:getRoomDPUnit({...room,limits},"Pa"),
    temp:temperature,
    limits,
    status,
    evaluatedStatus:status,
    alertType,
    alertMessage,
    alertSeverity,
    deviationFlag,
    actualValue,
    actualUnit,
    limitValue,
    limitUnit,
    monitoringEnabled:monitored,
    monitoringPaused:!monitored,
    updatedAt:room?.updatedAt||room?.readingTime||room?.lastReadingTime||new Date().toISOString(),
    lastReadingTime:room?.lastReadingTime||room?.readingTime||room?.updatedAt||new Date().toISOString(),
    trends:{
      temperature:calculateTrend(temperature,previousRoom?.temperature),
      humidity:calculateTrend(humidity,previousRoom?.humidity),
      differentialPressure:calculateTrend(
        differentialPressure,
        previousRoom?.differentialPressure ?? previousRoom?.dp,
        0.5
      )
    }
  };
};

export const getTemperatureRuleText=(limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);

  if(limits.temperatureLimitMode==="range"){
    return `${limits.temperatureTarget} ± ${limits.temperatureTolerancePlus}°C`;
  }

  if(limits.temperatureLimitMode==="max_only"){
    return `≤ ${limits.temperatureMax}°C`;
  }

  if(limits.temperatureLimitMode==="min_only"){
    return `≥ ${limits.temperatureMin}°C`;
  }

  return "—";
};

export const getHumidityRuleText=(limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);

  if(limits.humidityLimitMode==="range"){
    return `${limits.humidityMin} to ${limits.humidityMax}%`;
  }

  if(limits.humidityLimitMode==="max_only"){
    return `≤ ${limits.humidityMax}%`;
  }

  if(limits.humidityLimitMode==="min_only"){
    return `≥ ${limits.humidityMin}%`;
  }

  return "—";
};

export const getDPRuleText=(limitsInput={})=>{
  const limits=normalizeLimits(limitsInput);
  const unit=limits.dpUnit||"Pa";

  if(limits.dpLimitMode==="range"){
    if(limits.dpTarget!=null&&limits.dpTarget!==""){
      return `${limits.dpTarget} ${unit} (+${limits.dpTolerancePlus ?? "—"}/-${limits.dpToleranceMinus ?? "—"})`;
    }
    return `${limits.dpMin ?? "—"} to ${limits.dpMax ?? "—"} ${unit}`;
  }

  if(limits.dpLimitMode==="max_only"){
    return `≤ ${limits.dpMax ?? "—"} ${unit}`;
  }

  if(limits.dpLimitMode==="min_only"){
    return `≥ ${limits.dpMin ?? "—"} ${unit}`;
  }

  return "—";
};

export const getAlertLabel=(room)=>{
  const alertType=getDerivedAlertType(room);

  switch(alertType){
    case "temperature_high":
      return "Temperature Deviation High";
    case "temperature_low":
      return "Temperature Deviation Low";
    case "temperature_near_high":
      return "Temperature Near Limit High";
    case "temperature_near_low":
      return "Temperature Near Limit Low";

    case "humidity_high":
      return "Humidity Deviation High";
    case "humidity_low":
      return "Humidity Deviation Low";
    case "humidity_near_high":
      return "Humidity Near Limit High";
    case "humidity_near_low":
      return "Humidity Near Limit Low";

    case "dp_high":
      return "DP Deviation High";
    case "dp_low":
      return "DP Deviation Low";
    case "dp_near_high":
      return "DP Near Limit High";
    case "dp_near_low":
      return "DP Near Limit Low";

    case "environment_warning":
      return "Environmental Near Limit";
    case "environment_alert":
      return "Environmental Deviation";
    default:
      return room?.status==="Warning" ? "Environmental Near Limit" : room?.status==="Alert" ? "Environmental Deviation" : "Within Limits";
  }
};

export const getActualValueText=(room)=>{
  const primary=getPrimaryEvaluation(room);
  if(primary.actualValue==null) return "—";
  return `${primary.actualValue} ${primary.actualUnit||""}`.trim();
};

export const getLimitValueText=(room)=>{
  const primary=getPrimaryEvaluation(room);
  if(primary.limitValue==null) return "—";
  return `${primary.limitValue} ${primary.limitUnit||""}`.trim();
};

export const getDeviationText=(room)=>{
  const primary=getPrimaryEvaluation(room);
  const alertType=getDerivedAlertType(room);

  if((room?.status==="Warning"||room?.status==="Alert")&&primary.actualValue!=null&&primary.limitValue!=null){
    const delta=((Number(primary.actualValue)-Number(primary.limitValue))/Math.abs(Number(primary.limitValue)||1))*100;

    if(room?.status==="Warning"){
      if(isNearLowAlertType(alertType)){
        return `${delta.toFixed(1)}% to low limit`;
      }
      if(isNearHighAlertType(alertType)){
        return `${delta>=0?"+":""}${delta.toFixed(1)}% to high limit`;
      }
      return "near limit";
    }

    if(room?.status==="Alert"){
      if(isLowAlertType(alertType)){
        return `${delta.toFixed(1)}% below limit`;
      }
      if(isHighAlertType(alertType)){
        return `${delta>=0?"+":""}${delta.toFixed(1)}% above limit`;
      }
      return `${delta>=0?"+":""}${delta.toFixed(1)}%`;
    }
  }

  if(room?.status==="Warning") return "near limit";
  if(room?.deviationFlag) return "confirmed deviation";
  if(room?.status==="Alert") return "active deviation";
  return "normal";
};