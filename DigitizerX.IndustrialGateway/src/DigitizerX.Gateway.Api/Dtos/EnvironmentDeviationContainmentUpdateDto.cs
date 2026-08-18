using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationContainmentUpdateDto
    {
        public bool? DoorClosureChecked { get; set; }
        public bool? AhuChecked { get; set; }
        public bool? PressureCascadeChecked { get; set; }
        public bool? RoomEntryRestricted { get; set; }
        public bool? MaterialExposureAssessed { get; set; }
        public bool? SupervisorInformed { get; set; }

        public string? ProductionDisposition { get; set; }
        public string? InitialContainmentAction { get; set; }
        public string? Comment { get; set; }

        public bool? AiAssisted { get; set; }
        public string? AiStageUsed { get; set; }

        public Guid? PerformedBy { get; set; }
        public string? PerformedByEmployeeId { get; set; }
        public string? PerformedByName { get; set; }

        public string? SourceModule { get; set; }
        public string? SourceScreen { get; set; }
        public string? SourceSystem { get; set; }
    }
}