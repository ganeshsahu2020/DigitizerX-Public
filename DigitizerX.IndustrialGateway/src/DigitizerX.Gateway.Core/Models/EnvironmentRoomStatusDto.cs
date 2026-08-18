namespace DigitizerX.Gateway.Core.Models;

public sealed class EnvironmentRoomStatusDto
{
    public Guid RoomUid { get; set; }
    public string RoomId { get; set; } = string.Empty;
    public string RoomName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? RoomType { get; set; }
    public string? CleanroomClass { get; set; }

    public Guid? RoomLimitUid { get; set; }

    public decimal? TemperatureTarget { get; set; }
    public decimal? TemperatureTolerancePlus { get; set; }
    public decimal? TemperatureToleranceMinus { get; set; }
    public decimal? TemperatureMin { get; set; }
    public decimal? TemperatureMax { get; set; }
    public string TemperatureLimitMode { get; set; } = "range";

    public decimal? HumidityMin { get; set; }
    public decimal? HumidityMax { get; set; }
    public string HumidityLimitMode { get; set; } = "max_only";

    public decimal? DpTarget { get; set; }
    public decimal? DpTolerancePlus { get; set; }
    public decimal? DpToleranceMinus { get; set; }
    public decimal? DpMin { get; set; }
    public decimal? DpMax { get; set; }
    public string DpLimitMode { get; set; } = "range";
    public string DpUnit { get; set; } = "Pa";

    public int AlertDelaySeconds { get; set; } = 60;
    public int DeviationDelaySeconds { get; set; } = 300;
    public string? LimitStatus { get; set; }

    public Guid? SensorUid { get; set; }
    public string? SensorId { get; set; }
    public string? SensorName { get; set; }
    public string? SensorType { get; set; }

    public Guid? ReadingUid { get; set; }
    public DateTime? ReadingTime { get; set; }
    public decimal? Temperature { get; set; }
    public decimal? Humidity { get; set; }
    public decimal? DifferentialPressure { get; set; }
    public string? Source { get; set; }
    public string? CaptureMode { get; set; }
    public string? EvaluatedStatus { get; set; }
    public bool WarningFlag { get; set; }
    public bool AlertFlag { get; set; }
    public bool ReadingDeviationFlag { get; set; }

    public Guid? EventUid { get; set; }
    public string? EventType { get; set; }
    public string? EventStatus { get; set; }
    public string? WorkflowStatus { get; set; }
    public string? AlertType { get; set; }
    public string? AlertSeverity { get; set; }
    public string? MonitoringState { get; set; }
    public decimal? EventDifferentialPressure { get; set; }
    public DateTime? EventStartedAt { get; set; }
    public DateTime? EventClearedAt { get; set; }
    public DateTime? NormalizedAt { get; set; }
    public bool ActiveEventExists { get; set; }
    public bool RequiresAcknowledgement { get; set; }
    public bool Acknowledged { get; set; }
    public string? ActiveEventDeviationNo { get; set; }
    public string? ActiveEventInvestigationRef { get; set; }
    public string? ActiveEventCapaRef { get; set; }
}