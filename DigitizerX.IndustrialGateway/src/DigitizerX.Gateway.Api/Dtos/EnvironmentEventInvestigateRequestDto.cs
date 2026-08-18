using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentEventInvestigateRequestDto
    {
        public string? Comment { get; set; }

        public Guid? AssignedTo { get; set; }
        public string? AssignedToEmployeeId { get; set; }
        public string? AssignedToName { get; set; }
        public string? AssignedDepartment { get; set; }
        public DateTime? TargetClosureDate { get; set; }

        public string? InitialContainmentAction { get; set; }
        public string? ImpactAssessment { get; set; }

        public Guid? PerformedBy { get; set; }
        public string? PerformedByEmployeeId { get; set; }
        public string? PerformedByName { get; set; }

        public string? SourceModule { get; set; }
        public string? SourceScreen { get; set; }
        public string? SourceSystem { get; set; }
    }
}