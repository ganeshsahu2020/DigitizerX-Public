using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentEventLogService
    {
        Task ProcessReadingTransitionAsync(EnvironmentEventTransitionRequest request);
    }

    public sealed class EnvironmentEventTransitionRequest
    {
        public Guid RoomUid { get; set; }
        public Guid SensorUid { get; set; }

        public string? RoomId { get; set; }
        public string? RoomName { get; set; }

        public string? SensorId { get; set; }
        public string? SensorName { get; set; }

        public decimal? Temperature { get; set; }
        public decimal? Humidity { get; set; }
        public decimal? DifferentialPressure { get; set; }

        public string? EventType { get; set; }
        public string? EventStatus { get; set; }
        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }

        public decimal? ActualValue { get; set; }
        public string? ActualUnit { get; set; }

        public decimal? LimitValue { get; set; }
        public string? LimitUnit { get; set; }

        public decimal? DeviationPercent { get; set; }

        public string? Source { get; set; }
        public string? EvaluatedStatus { get; set; }
        public bool DeviationFlag { get; set; }

        public DateTime ReadingTime { get; set; }
    }
}