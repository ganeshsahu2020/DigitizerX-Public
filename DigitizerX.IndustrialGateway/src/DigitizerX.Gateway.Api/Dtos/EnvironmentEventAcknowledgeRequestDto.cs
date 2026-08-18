using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentEventAcknowledgeRequestDto
    {
        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? AcknowledgedByName { get; set; }
        public string? Comment { get; set; }
        public string? SourceModule { get; set; }
        public string? SourceScreen { get; set; }
        public string? SourceSystem { get; set; }
    }
}