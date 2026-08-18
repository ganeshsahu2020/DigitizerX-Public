import {supabase}from"./supabaseClient";

const GUIDANCE_BUCKET="environment-voice-guidance";

let activeGuidanceAudio=null;

const getConditionPriority=(levelType)=>{
  if(levelType==="room") return 1;
  if(levelType==="category") return 2;
  return 3;
};

const buildCacheSafeUrl=(url)=>{
  if(!url) return "";
  const stamp=`dx_guidance_ts=${Date.now()}`;
  return url.includes("?") ? `${url}&${stamp}` : `${url}?${stamp}`;
};

export const stopEnvironmentGuidanceAudio=()=>{
  try{
    if(activeGuidanceAudio){
      activeGuidanceAudio.pause();
      activeGuidanceAudio.currentTime=0;
      activeGuidanceAudio.src="";
      activeGuidanceAudio.load();
      activeGuidanceAudio=null;
    }
  }catch{
    activeGuidanceAudio=null;
  }
};

export const getGuidanceConditionType=({
  parameterType,
  alertType,
  actualValue=null,
  limitValue=null
})=>{
  const safeParameterType=String(parameterType||"").trim().toLowerCase();
  const safeAlertType=String(alertType||"").trim().toLowerCase();

  if(safeParameterType==="temperature"){
    if(
      safeAlertType==="temperature_high"||
      safeAlertType==="temperature_warning"
    ) return "high";

    if(safeAlertType==="temperature_low") return "low";
  }

  if(safeParameterType==="humidity"){
    if(
      safeAlertType==="humidity_high"||
      safeAlertType==="humidity_warning"
    ) return "high";

    if(safeAlertType==="humidity_low") return "low";
  }

  if(safeParameterType==="dp"){
    if(
      safeAlertType==="dp_high"||
      safeAlertType==="dp_warning"||
      safeAlertType==="differential_pressure_high"||
      safeAlertType==="differential_pressure_warning"
    ) return "high";

    if(
      safeAlertType==="dp_low"||
      safeAlertType==="differential_pressure_low"
    ) return "low";

    if(safeAlertType==="dp_manual"&&actualValue!=null&&limitValue!=null){
      const actual=Number(actualValue);
      const limit=Number(limitValue);

      if(!Number.isNaN(actual)&&!Number.isNaN(limit)){
        return actual>=limit ? "high" : "low";
      }
    }
  }

  return null;
};

export const lookupEnvironmentVoiceGuidance=async({
  roomId="",
  roomCategory="",
  parameterType="",
  conditionType=""
})=>{
  if(!parameterType||!conditionType){
    console.log("[lookupEnvironmentVoiceGuidance] skipped",{
      roomId,
      roomCategory,
      parameterType,
      conditionType
    });
    return null;
  }

  console.log("[lookupEnvironmentVoiceGuidance] input",{
    roomId,
    roomCategory,
    parameterType,
    conditionType
  });

  const {data,error}=await supabase
    .from("environment_voice_guidance_master")
    .select("*")
    .eq("is_active",true)
    .eq("approval_status","approved")
    .eq("parameter_type",parameterType)
    .eq("condition_type",conditionType)
    .in("level_type",["room","category","default"]);

  if(error){
    throw new Error(error.message||"Failed to load voice guidance.");
  }

  const safeRoomId=String(roomId||"").trim();
  const safeRoomCategory=String(roomCategory||"").trim().toLowerCase();

  const rows=(data||[]).filter((row)=>{
    if(row.level_type==="room"){
      return String(row.room_id||"").trim()===safeRoomId;
    }

    if(row.level_type==="category"){
      return String(row.room_category||"").trim().toLowerCase()===safeRoomCategory;
    }

    return row.level_type==="default";
  });

  console.log("[lookupEnvironmentVoiceGuidance] matched_rows",rows);

  if(rows.length===0){
    return null;
  }

  rows.sort((a,b)=>{
    const priorityDiff=getConditionPriority(a.level_type)-getConditionPriority(b.level_type);
    if(priorityDiff!==0) return priorityDiff;

    const aDate=new Date(a.effective_from||a.created_at||0).getTime();
    const bDate=new Date(b.effective_from||b.created_at||0).getTime();
    return bDate-aDate;
  });

  console.log("[lookupEnvironmentVoiceGuidance] selected_row",rows[0]||null);

  return rows[0]||null;
};

export const getGuidanceAudioUrl=async(audioFilePath)=>{
  if(!audioFilePath) return "";

  const cleanPath=String(audioFilePath).replace(/^\/+/,"");

  const signedResult=await supabase.storage
    .from(GUIDANCE_BUCKET)
    .createSignedUrl(cleanPath,60*10);

  if(!signedResult?.error&&signedResult?.data?.signedUrl){
    return signedResult.data.signedUrl;
  }

  const {data}=supabase.storage
    .from(GUIDANCE_BUCKET)
    .getPublicUrl(cleanPath);

  return data?.publicUrl||"";
};

export const playEnvironmentGuidanceAudio=async(audioUrl)=>{
  if(!audioUrl){
    throw new Error("Audio URL not found for this guidance.");
  }

  stopEnvironmentGuidanceAudio();

  const audio=new Audio();
  audio.preload="auto";
  audio.src=buildCacheSafeUrl(audioUrl);

  activeGuidanceAudio=audio;

  try{
    await audio.play();
    return audio;
  }catch(error){
    activeGuidanceAudio=null;
    throw new Error(error?.message||"Failed to play voice guidance audio.");
  }
};

export const logEnvironmentGuidanceExecution=async({
  eventUid=null,
  room=null,
  guidance=null,
  audioPlayed=false,
  transcriptDisplayed=true,
  playbackStartedAt=null,
  playbackCompletedAt=null,
  sourceModule="Factory3D",
  sourceScreen="Factory 3D Monitoring",
  sourceSystem="DigitizerX UI"
})=>{
  if(!guidance) return null;

  const payload={
    event_uid:eventUid,
    room_uid:room?.roomUid||room?.room_uid||null,
    room_id:room?.roomId||room?.id||null,
    room_name:room?.name||room?.roomName||null,
    sensor_uid:room?.sensorUid||null,
    sensor_id:room?.sensorId||null,
    guidance_master_id:guidance.id,
    guidance_code:guidance.guidance_code,
    parameter_type:guidance.parameter_type,
    condition_type:guidance.condition_type,
    severity:guidance.severity,
    voice_text:guidance.voice_text,
    preventive_action_text:guidance.preventive_action_text,
    corrective_action_text:guidance.corrective_action_text,
    audio_file_path:guidance.audio_file_path,
    audio_played:audioPlayed,
    transcript_displayed:transcriptDisplayed,
    playback_started_at:playbackStartedAt,
    playback_completed_at:playbackCompletedAt,
    triggered_from:"factory3d",
    source_module:sourceModule,
    source_screen:sourceScreen,
    source_system:sourceSystem
  };

  const {data,error}=await supabase
    .from("environment_guidance_execution_log")
    .insert(payload)
    .select()
    .single();

  if(error){
    throw new Error(error.message||"Failed to log guidance execution.");
  }

  return data;
};

export const acknowledgeEnvironmentGuidanceExecution=async({
  logId,
  acknowledgedBy,
  acknowledgedByEmployeeId,
  acknowledgedByName,
  acknowledgementComment=""
})=>{
  if(!logId){
    throw new Error("Guidance execution log id is required.");
  }

  const payload={
    acknowledged_by:acknowledgedBy||null,
    acknowledged_by_employee_id:acknowledgedByEmployeeId||null,
    acknowledged_by_name:acknowledgedByName||null,
    acknowledgement_comment:acknowledgementComment||null,
    acknowledged_at:new Date().toISOString()
  };

  const {data,error}=await supabase
    .from("environment_guidance_execution_log")
    .update(payload)
    .eq("id",logId)
    .select()
    .single();

  if(error){
    throw new Error(error.message||"Failed to acknowledge voice guidance.");
  }

  return data;
};