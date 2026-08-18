using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentReadingRequest
    {
        public string SensorId { get; set; } = string.Empty;
        public decimal? Temperature { get; set; }
        public decimal? Humidity { get; set; }
        public decimal? DifferentialPressure { get; set; }
        public string? DpUnit { get; set; }
        public DateTime? ReadingTime { get; set; }
        public string? Source { get; set; }
    }
}