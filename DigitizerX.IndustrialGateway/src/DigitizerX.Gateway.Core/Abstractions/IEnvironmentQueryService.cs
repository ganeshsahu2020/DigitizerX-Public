using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentQueryService
    {
        Task<IReadOnlyList<EnvironmentLatestStatusDto>> GetLatestStatusAsync(
            string? sensorId,
            IReadOnlyCollection<string>? roomIds,
            IReadOnlyCollection<Guid>? roomUids
        );
    }

    public sealed class EnvironmentLatestStatusDto
    {
        public long Id { get; set; }

        public Guid RoomUid { get; set; }
        public string RoomId { get; set; } = string.Empty;
        public string RoomName { get; set; } = string.Empty;

        public Guid SensorUid { get; set; }

        public string SensorId { get; set; } = string.Empty;
        public string SensorName { get; set; } = string.Empty;
        public string SensorType { get; set; } = string.Empty;

        public decimal? Temperature { get; set; }
        public decimal? Humidity { get; set; }

        public decimal? DifferentialPressure { get; set; }
        public string DpUnit { get; set; } = "Pa";

        public DateTime ReadingTime { get; set; }
        public string Source { get; set; } = string.Empty;

        public string? EvaluatedStatus { get; set; }
        public bool DeviationFlag { get; set; }
        public bool WarningFlag { get; set; }
        public bool AlertFlag { get; set; }

        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }

        public DateTime CreatedAt { get; set; }
    }
}