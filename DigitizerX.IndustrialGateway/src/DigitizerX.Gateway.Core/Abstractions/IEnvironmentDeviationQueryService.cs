using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentDeviationQueryService
    {
        Task<EnvironmentDeviationWorkspaceDto?> GetByDeviationUidAsync(Guid deviationUid);
    }

    public sealed class EnvironmentDeviationWorkspaceDto
    {
        public Guid Id { get; set; }
        public Guid DeviationUid { get; set; }

        public string? DeviationNo { get; set; }
        public string? InvestigationRef { get; set; }
        public string? CapaRef { get; set; }

        public Guid? EventUid { get; set; }
        public long? EventLogId { get; set; }

        public Guid? RoomUid { get; set; }
        public Guid? SensorUid { get; set; }

        public string? RoomId { get; set; }
        public string? RoomName { get; set; }
        public string? SensorId { get; set; }
        public string? SensorName { get; set; }

        public string? DeviationType { get; set; }
        public string? Severity { get; set; }
        public string? CurrentStatus { get; set; }

        public decimal? DetectedTemperature { get; set; }
        public decimal? DetectedHumidity { get; set; }
        public decimal? DetectedDifferentialPressure { get; set; }

        public string? OpeningComment { get; set; }
        public string? AssignedDepartment { get; set; }
        public string? AssignedToEmployeeId { get; set; }
        public string? AssignedToName { get; set; }
        public DateTime? TargetClosureDate { get; set; }

        public string? InitialContainmentAction { get; set; }
        public string? ImpactAssessment { get; set; }
        public string? InvestigationSummary { get; set; }
        public string? RootCause { get; set; }
        public string? CorrectiveAction { get; set; }
        public string? PreventiveAction { get; set; }
        public string? ProductImpact { get; set; }
        public string? BatchImpact { get; set; }
        public string? RiskRating { get; set; }
        public string? ClosureComment { get; set; }
        public string? FinalClosureNote { get; set; }

        public DateTime? OpenedAt { get; set; }
        public DateTime? ClosedAt { get; set; }
        public DateTime? NormalizedAt { get; set; }

        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }
        public decimal? ActualValue { get; set; }
        public string? ActualUnit { get; set; }
        public decimal? LimitValue { get; set; }
        public string? LimitUnit { get; set; }
        public decimal? DeviationPercent { get; set; }
        public string? EventMessage { get; set; }
        public DateTime? EventStartedAt { get; set; }
        public DateTime? EventEndedAt { get; set; }
        public string? WorkflowStatus { get; set; }
        public decimal? EventTemperature { get; set; }
        public decimal? EventHumidity { get; set; }
        public decimal? EventDifferentialPressure { get; set; }
        public string? ParameterName { get; set; }
        public string? ParameterLabel { get; set; }
        public string? EventType { get; set; }
        public string? EventStatus { get; set; }

        public DateTime? AcknowledgedAt { get; set; }
        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }

        public string? QaReviewStatus { get; set; }
        public bool? CapaRequired { get; set; }
        public bool? TrainingRequired { get; set; }

        public string? AiInitialAssessment { get; set; }
        public bool? AiAssisted { get; set; }
        public string? AiStageUsed { get; set; }

        public string? LimitSnapshotJson { get; set; }

        public string? ContainmentDataJson { get; set; }
        public string? InvestigationDataJson { get; set; }
        public string? RootCauseDataJson { get; set; }
        public string? CapaDataJson { get; set; }
        public string? ClosureDataJson { get; set; }
        public string? ReportDataJson { get; set; }
    }
}