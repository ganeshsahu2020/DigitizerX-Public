export const ENVIRONMENT_MONITOR_CONFIG={
  audioCooldownMs:{
    Warning:60000,
    Alert:90000,
    Critical:120000
  },

  defaultVoiceEnabled:true,
  defaultAudioArmed:false,

  announcement:{
    warningEnabled:true,
    alertEnabled:true,
    criticalEnabled:true,
    speechRate:1,
    speechPitch:0.95,
    speechVolume:0.95,
    preferredVoiceKeywords:["zira","david","google"]
  },

  polling:{
    seedIntervalMs:3000,
    liveIntervalMs:5000,
    hybridLiveIntervalMs:5000
  },

  thresholds:{
    warningTemperatureBufferC:0.5,
    warningHumidityBufferPct:2
  },

  monitoring:{
    defaultGlobalMonitoringEnabled:true,
    autoMonitorAllRoomsOnStart:true,
    allowRoomLevelMonitoringControl:true,
    clearLiveDataWhenMonitoringStops:true
  },

  ui:{
    showMonitoringBadge:true,
    showPausedRoomsInStats:true,
    showVoiceControls:true,
    showAudioControls:true,
    highlightPausedRooms:true
  },

  roomOverrides:{
    /*
    Example:
    "COMP-RM-001":{
      audioCooldownMs:{
        Warning:45000,
        Alert:60000,
        Critical:90000
      },
      voiceEnabled:true,
      audioEnabled:true,
      monitoringPriority:"high"
    }
    */
  }
};
