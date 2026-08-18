using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationInvestigationUpdateDto
    {
        public Guid? AssignedTo { get; set; }
        public string? AssignedToEmployeeId { get; set; }
        public string? AssignedToName { get; set; }
        public string? AssignedDepartment { get; set; }
        public DateTime? TargetClosureDate { get; set; }

        public string? OpeningComment { get; set; }
        public string? ImpactAssessment { get; set; }
        public string? ProblemStatement { get; set; }
        public string? SuspectedCause { get; set; }
        public string? ActualCause { get; set; }

        public string? ProductImpact { get; set; }
        public string? BatchImpact { get; set; }
        public string? AreaImpact { get; set; }
        public string? RiskRating { get; set; }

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