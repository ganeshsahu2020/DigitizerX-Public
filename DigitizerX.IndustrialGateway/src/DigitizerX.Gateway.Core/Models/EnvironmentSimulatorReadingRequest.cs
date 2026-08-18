namespace DigitizerX.Gateway.Core.Models;

public sealed class EnvironmentSimulatorReadingRequest
{
    public Guid RoomUid { get; set; }
    public string? RoomId { get; set; }
    public string? RoomName { get; set; }

    public Guid SensorUid { get; set; }
    public string SensorId { get; set; } = string.Empty;
    public string? SensorName { get; set; }

    public decimal? Temperature { get; set; }
    public decimal? Humidity { get; set; }
    public decimal? DifferentialPressure { get; set; }

    public DateTime ReadingTime { get; set; }
    public string? Source { get; set; }
    public string? CaptureMode { get; set; }
    public string? Comment { get; set; }

    public string EvaluatedStatus { get; set; } = "Normal";
    public bool WarningFlag { get; set; }
    public bool AlertFlag { get; set; }
    public bool DeviationFlag { get; set; }

    public string? AlertType { get; set; }
    public string? AlertSeverity { get; set; }
    public string? EventType { get; set; }
    public string? EventStatus { get; set; }

    public decimal? ActualValue { get; set; }
    public string? ActualUnit { get; set; }
    public decimal? LimitValue { get; set; }
    public string? LimitUnit { get; set; }
    public decimal? DeviationPercent { get; set; }
    public string? Message { get; set; }
    public string? DeviationSeverity { get; set; }
}