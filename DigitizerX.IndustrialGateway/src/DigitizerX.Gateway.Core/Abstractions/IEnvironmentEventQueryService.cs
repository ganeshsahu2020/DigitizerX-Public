using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentEventQueryService
    {
        Task<IReadOnlyList<EnvironmentEventQueryItem>> GetEventsAsync(
            string? roomId,
            string? sensorId,
            string? eventType,
            string? eventStatus,
            bool? isActive,
            bool? acknowledged,
            DateTime? from,
            DateTime? to
        );

        Task<EnvironmentEventQueryItem?> GetByEventUidAsync(Guid eventUid);
    }

    public sealed class EnvironmentEventQueryItem
    {
        public Guid EventUid { get; set; }

        public Guid? RoomUid { get; set; }
        public string? RoomId { get; set; }
        public string? RoomName { get; set; }

        public Guid? SensorUid { get; set; }
        public string? SensorId { get; set; }
        public string? SensorName { get; set; }

        public string? EventType { get; set; }
        public string? EventStatus { get; set; }
        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }
        public string? MonitoringState { get; set; }

        public string? Source { get; set; }

        public decimal? Temperature { get; set; }
        public decimal? Humidity { get; set; }

        public decimal? ActualValue { get; set; }
        public string? ActualUnit { get; set; }

        public decimal? LimitValue { get; set; }
        public string? LimitUnit { get; set; }

        public decimal? DeviationPercent { get; set; }

        public string? Message { get; set; }

        public DateTime? EventStartedAt { get; set; }
        public DateTime? EventEndedAt { get; set; }
        public DateTime? EventClearedAt { get; set; }

        public bool IsActive { get; set; }
        public bool RequiresAcknowledgement { get; set; }
        public bool Acknowledged { get; set; }

        public Guid? AcknowledgedBy { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public DateTime? AcknowledgedAt { get; set; }
        public string? AcknowledgementComment { get; set; }

        public bool DeviationRequired { get; set; }
        public bool DeviationFlag { get; set; }
        public string? DeviationNo { get; set; }

        public bool InvestigationRequired { get; set; }
        public string? InvestigationRef { get; set; }
        public string? CapaRef { get; set; }

        public DateTime? CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }
}