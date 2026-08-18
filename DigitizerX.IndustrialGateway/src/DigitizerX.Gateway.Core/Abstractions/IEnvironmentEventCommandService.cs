using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentEventCommandService
    {
        Task<EnvironmentEventInvestigateResult> InvestigateAsync(
            Guid eventUid,
            EnvironmentEventInvestigateRequest request
        );
    }

    public sealed class EnvironmentEventInvestigateRequest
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

        public string? SourceModule { get; set; } = "EnvironmentEventLogbook";
        public string? SourceScreen { get; set; } = "Environment Event Logbook";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentEventInvestigateResult
    {
        public Guid EventUid { get; set; }
        public Guid? DeviationUid { get; set; }

        public string? RoomId { get; set; }
        public string? SensorId { get; set; }

        public string? DeviationNo { get; set; }
        public string? InvestigationRef { get; set; }
        public string? CapaRef { get; set; }

        public string? WorkflowStatus { get; set; }
        public bool InvestigationRequired { get; set; }

        public DateTime UpdatedAt { get; set; }
    }
}