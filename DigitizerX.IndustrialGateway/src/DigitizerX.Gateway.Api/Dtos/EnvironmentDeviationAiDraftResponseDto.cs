using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationAiDraftResponseDto
    {
        public bool Success { get; set; }
        public string Stage { get; set; } = string.Empty;
        public DateTimeOffset GeneratedAt { get; set; }
        public string Provider { get; set; } = "template-engine";
        public string Model { get; set; } = "digitizerx-env-draft-v1";
        public EnvironmentDeviationAiDraftFieldsDto Draft { get; set; } = new();
    }

    public sealed class EnvironmentDeviationAiDraftFieldsDto
    {
        public string? OpeningComment { get; set; }
        public string? InitialContainmentAction { get; set; }
        public string? ImpactAssessment { get; set; }
        public string? ProblemStatement { get; set; }
        public string? SuspectedCause { get; set; }
        public string? ActualCause { get; set; }
        public string? CorrectiveAction { get; set; }
        public string? PreventiveAction { get; set; }
        public string? FinalClosureNote { get; set; }
        public string? ClosureComment { get; set; }
        public string? AiSummary { get; set; }
    }
}