using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentDeviationReportService
    {
        Task<EnvironmentDeviationReportDto?> GetDeviationReportAsync(Guid deviationUid);
    }

    public sealed class EnvironmentDeviationReportDto
    {
        public Guid DeviationUid { get; set; }
        public string? DeviationNo { get; set; }
        public string? InvestigationRef { get; set; }
        public string? CapaRef { get; set; }

        public string? CurrentStatus { get; set; }
        public string? Severity { get; set; }
        public string? DeviationType { get; set; }

        public Guid? EventUid { get; set; }
        public long? EventLogId { get; set; }

        public string? RoomId { get; set; }
        public string? RoomName { get; set; }
        public string? SensorId { get; set; }
        public string? SensorName { get; set; }

        public decimal? DetectedTemperature { get; set; }
        public decimal? DetectedHumidity { get; set; }
        public decimal? DetectedDifferentialPressure { get; set; }

        public DateTime? OpenedAt { get; set; }
        public DateTime? AcknowledgedAt { get; set; }
        public DateTime? NormalizedAt { get; set; }
        public DateTime? ClosedAt { get; set; }

        public string? OpenedByEmployeeId { get; set; }
        public string? OpenedByName { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? QaOwnerEmployeeId { get; set; }
        public string? QaOwnerName { get; set; }

        public string? OpeningComment { get; set; }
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

        public string? WorkflowStatus { get; set; }
        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }
        public string? EventMessage { get; set; }

        public IReadOnlyList<EnvironmentDeviationAuditItemDto> AuditTrail { get; set; }
            = Array.Empty<EnvironmentDeviationAuditItemDto>();

        public string? AiDraftExecutiveSummary { get; set; }
        public string? AiDraftRootCauseSummary { get; set; }
        public string? AiDraftClosureSummary { get; set; }
    }

    public sealed class EnvironmentDeviationAuditItemDto
    {
        public string? ActionType { get; set; }
        public string? ActionScope { get; set; }
        public string? PerformedByEmployeeId { get; set; }
        public string? PerformedByName { get; set; }
        public string? Comment { get; set; }
        public DateTime? PerformedAt { get; set; }
    }
}