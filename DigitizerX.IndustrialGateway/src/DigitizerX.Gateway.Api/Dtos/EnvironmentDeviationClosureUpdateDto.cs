using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationClosureUpdateDto
    {
        public DateTime? NormalizedAt { get; set; }
        public string? NormalizedValue { get; set; }

        public string? InvestigationCompletedBy { get; set; }
        public string? QaApprovedBy { get; set; }

        public string? ClosureCategory { get; set; }
        public string? FinalDisposition { get; set; }
        public string? LessonLearned { get; set; }
        public string? ClosureComment { get; set; }
        public string? FinalClosureNote { get; set; }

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