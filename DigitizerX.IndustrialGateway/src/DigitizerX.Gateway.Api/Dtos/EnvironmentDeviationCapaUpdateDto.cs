using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationCapaUpdateDto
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

        public string? SourceModule { get; set; }
        public string? SourceScreen { get; set; }
        public string? SourceSystem { get; set; }
    }
}