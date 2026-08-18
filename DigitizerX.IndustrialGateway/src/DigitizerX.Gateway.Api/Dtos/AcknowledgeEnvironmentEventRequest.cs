using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class AcknowledgeEnvironmentEventRequest
    {
        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? AcknowledgedByName { get; set; }
        public string? Comment { get; set; }
        public string? SourceModule { get; set; } = "EnvironmentEventLogbook";
        public string? SourceScreen { get; set; } = "Environment Event Logbook";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }
}