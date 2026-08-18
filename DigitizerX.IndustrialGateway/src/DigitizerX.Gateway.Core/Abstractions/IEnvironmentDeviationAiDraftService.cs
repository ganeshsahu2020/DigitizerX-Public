using System;
using System.Threading;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentDeviationAiDraftService
    {
        Task<EnvironmentDeviationAiDraftResponse> GenerateDraftAsync(
            EnvironmentDeviationAiDraftRequest request,
            CancellationToken cancellationToken = default
        );
    }

    public sealed class EnvironmentDeviationAiDraftRequest
    {
        public string? Stage { get; set; }

        public string? EventUid { get; set; }
        public string? DeviationUid { get; set; }

        public string? RoomId { get; set; }
        public string? RoomName { get; set; }
        public string? RoomCategory { get; set; }
        public string? SensorId { get; set; }

        public string? EventType { get; set; }
        public string? EventStatus { get; set; }
        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }
        public string? ParameterType { get; set; }

        public decimal? ActualValue { get; set; }
        public string? ActualUnit { get; set; }
        public decimal? LimitValue { get; set; }
        public string? LimitUnit { get; set; }

        public DateTimeOffset? EventStartedAt { get; set; }
        public DateTimeOffset? EventEndedAt { get; set; }
        public int? EventDurationMinutes { get; set; }

        public bool Acknowledged { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }

        public string? Source { get; set; }
        public string? AssignedDepartment { get; set; }
        public string? AssignedToEmployeeId { get; set; }
        public string? AssignedToName { get; set; }
        public DateOnly? TargetClosureDate { get; set; }

        public string? InvestigationSummary { get; set; }
        public string? RootCause { get; set; }
        public string? CorrectiveAction { get; set; }
        public string? PreventiveAction { get; set; }
        public string? ImpactAssessment { get; set; }
        public string? ProductImpact { get; set; }
        public string? BatchImpact { get; set; }
        public string? RiskRating { get; set; }
        public string? FinalClosureNote { get; set; }
        public string? ClosureComment { get; set; }
        public string? AiInitialAssessment { get; set; }

        public string? LimitSnapshotJson { get; set; }
        public string? ContainmentDataJson { get; set; }
        public string? InvestigationDataJson { get; set; }
        public string? RootCauseDataJson { get; set; }
        public string? CapaDataJson { get; set; }
        public string? ClosureDataJson { get; set; }
        public string? ReportDataJson { get; set; }

        public string? AdditionalContext { get; set; }
    }

    public sealed class EnvironmentDeviationAiDraftResponse
    {
        public bool Success { get; set; }
        public string Stage { get; set; } = string.Empty;
        public DateTimeOffset GeneratedAt { get; set; }
        public string Provider { get; set; } = "template-engine";
        public string Model { get; set; } = "digitizerx-env-draft-v1";
        public EnvironmentDeviationAiDraftFields Draft { get; set; } = new();
    }

    public sealed class EnvironmentDeviationAiDraftFields
    {
        public string? OpeningComment { get; set; }
        public string? InitialContainmentAction { get; set; }
        public string? ProductionDisposition { get; set; }
        public string? ContainmentComment { get; set; }

        public string? ImpactAssessment { get; set; }
        public string? ProblemStatement { get; set; }
        public string? SuspectedCause { get; set; }
        public string? ActualCause { get; set; }
        public string? ProductImpact { get; set; }
        public string? BatchImpact { get; set; }
        public string? AreaImpact { get; set; }
        public string? RiskRating { get; set; }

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

        public string? CorrectiveAction { get; set; }
        public string? PreventiveAction { get; set; }
        public string? CapaOwner { get; set; }
        public string? DueDate { get; set; }
        public string? CompletionDate { get; set; }
        public bool? EffectivenessRequired { get; set; }
        public string? EffectivenessReviewDate { get; set; }
        public string? EffectivenessCriteria { get; set; }

        public string? NormalizedValue { get; set; }
        public string? InvestigationCompletedBy { get; set; }
        public string? QaApprovedBy { get; set; }
        public string? ClosureCategory { get; set; }
        public string? FinalDisposition { get; set; }
        public string? LessonLearned { get; set; }
        public string? FinalClosureNote { get; set; }
        public string? ClosureComment { get; set; }

        public string? ExecutiveSummary { get; set; }
        public string? Chronology { get; set; }
        public string? ImpactConclusion { get; set; }
        public string? RootCauseConclusion { get; set; }
        public string? CapaSummary { get; set; }
        public string? ClosureSummary { get; set; }
        public string? AiSummary { get; set; }
    }
}