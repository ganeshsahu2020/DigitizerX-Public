using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentDeviationCommandService
    {
        Task<EnvironmentDeviationSectionUpdateResult> UpdateContainmentAsync(
            Guid deviationUid,
            EnvironmentDeviationContainmentUpdateRequest request
        );

        Task<EnvironmentDeviationSectionUpdateResult> UpdateInvestigationAsync(
            Guid deviationUid,
            EnvironmentDeviationInvestigationUpdateRequest request
        );

        Task<EnvironmentDeviationSectionUpdateResult> UpdateRootCauseAsync(
            Guid deviationUid,
            EnvironmentDeviationRootCauseUpdateRequest request
        );

        Task<EnvironmentDeviationSectionUpdateResult> UpdateCapaAsync(
            Guid deviationUid,
            EnvironmentDeviationCapaUpdateRequest request
        );

        Task<EnvironmentDeviationSectionUpdateResult> UpdateClosureAsync(
            Guid deviationUid,
            EnvironmentDeviationClosureUpdateRequest request
        );
    }

    public sealed class EnvironmentDeviationSectionUpdateResult
    {
        public Guid DeviationUid { get; set; }
        public string? DeviationNo { get; set; }
        public string? CurrentStatus { get; set; }
        public string Section { get; set; } = string.Empty;
        public DateTime UpdatedAt { get; set; }
    }

    public sealed class EnvironmentDeviationContainmentUpdateRequest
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

        public string? SourceModule { get; set; } = "EnvironmentInvestigation";
        public string? SourceScreen { get; set; } = "Containment";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentDeviationInvestigationUpdateRequest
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

        public string? SourceModule { get; set; } = "EnvironmentInvestigation";
        public string? SourceScreen { get; set; } = "Investigation";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentDeviationRootCauseUpdateRequest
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

        public string? SourceModule { get; set; } = "EnvironmentInvestigation";
        public string? SourceScreen { get; set; } = "Root Cause";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentDeviationCapaUpdateRequest
    {
        public string? CorrectiveAction { get; set; }
        public string? PreventiveAction { get; set; }

        public string? Owner { get; set; }
        public DateTime? DueDate { get; set; }
        public DateTime? CompletionDate { get; set; }

        public bool? EffectivenessRequired { get; set; }
        public DateTime? EffectivenessReviewDate { get; set; }
        public string? EffectivenessCriteria { get; set; }

        public bool? AiAssisted { get; set; }
        public string? AiStageUsed { get; set; }

        public Guid? PerformedBy { get; set; }
        public string? PerformedByEmployeeId { get; set; }
        public string? PerformedByName { get; set; }

        public string? SourceModule { get; set; } = "EnvironmentInvestigation";
        public string? SourceScreen { get; set; } = "CAPA";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentDeviationClosureUpdateRequest
    {
        public DateTime? NormalizedAt { get; set; }
        public string? NormalizedValue { get; set; }

        public string? InvestigationCompletedBy { get; set; }
        public string? QaApprovedBy { get; set; }

        public string? ClosureCategory { get; set; }
        public string? FinalDisposition { get; set; }
        public string? LessonLearned { get; set; }
        public string? FinalClosureNote { get; set; }
        public string? ClosureComment { get; set; }

        public bool? AiAssisted { get; set; }
        public string? AiStageUsed { get; set; }

        public Guid? PerformedBy { get; set; }
        public string? PerformedByEmployeeId { get; set; }
        public string? PerformedByName { get; set; }

        public string? SourceModule { get; set; } = "EnvironmentInvestigation";
        public string? SourceScreen { get; set; } = "Closure";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }
}