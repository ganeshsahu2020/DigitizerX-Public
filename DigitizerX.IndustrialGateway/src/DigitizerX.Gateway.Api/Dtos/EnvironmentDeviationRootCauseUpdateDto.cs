using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationRootCauseUpdateDto
    {
        public string? MethodType { get; set; }

        public string? Why1 { get; set; }
        public string? Why2 { get; set; }
        public string? Why3 { get; set; }
        public string? Why4 { get; set; }
        public string? Why5 { get; set; }

        public string? FishboneMan { get; set; }
        public string? FishboneMachine { get; set; }
        public string? FishboneMethod { get; set; }
        public string? FishboneMaterial { get; set; }
        public string? FishboneMeasurement { get; set; }
        public string? FishboneEnvironment { get; set; }

        public string? TimelineNotes { get; set; }
        public string? EvidenceNotes { get; set; }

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