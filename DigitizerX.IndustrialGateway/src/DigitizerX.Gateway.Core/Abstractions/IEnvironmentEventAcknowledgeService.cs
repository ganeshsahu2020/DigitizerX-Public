using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentEventAcknowledgeService
    {
        Task<EnvironmentEventAcknowledgeResult> AcknowledgeAsync(
            Guid eventUid,
            EnvironmentEventAcknowledgeRequest request
        );
    }

    public sealed class EnvironmentEventAcknowledgeRequest
    {
        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? AcknowledgedByName { get; set; }
        public string? Comment { get; set; }
        public string? SourceModule { get; set; } = "EnvironmentEventLogbook";
        public string? SourceScreen { get; set; } = "Environment Event Logbook";
        public string? SourceSystem { get; set; } = "DigitizerX UI";
    }

    public sealed class EnvironmentEventAcknowledgeResult
    {
        public Guid EventUid { get; set; }
        public bool Acknowledged { get; set; }
        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? AcknowledgedByName { get; set; }
        public DateTime AcknowledgedAt { get; set; }
        public string? Comment { get; set; }
    }
}