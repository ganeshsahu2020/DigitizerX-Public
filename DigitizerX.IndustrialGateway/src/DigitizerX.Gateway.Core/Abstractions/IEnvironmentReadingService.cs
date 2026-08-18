using DigitizerX.Gateway.Core.Models;

namespace DigitizerX.Gateway.Core.Abstractions;

public interface IEnvironmentReadingService
{
    Task<EnvironmentReadingResult> SaveAsync(
        string sensorId,
        decimal? temperature,
        decimal? humidity,
        decimal? differentialPressure,
        string? dpUnit,
        DateTime? readingTime,
        string? source
    );

    Task<EnvironmentReadingResult> SaveSimulatorAsync(
        EnvironmentSimulatorReadingRequest request
    );
}

public sealed class EnvironmentReadingResult
{
    public long ReadingId { get; set; }
    public Guid SensorUid { get; set; }
    public Guid RoomUid { get; set; }
    public string SensorId { get; set; } = string.Empty;
    public decimal? Temperature { get; set; }
    public decimal? Humidity { get; set; }
    public decimal? DifferentialPressure { get; set; }
    public string DpUnit { get; set; } = "Pa";
    public DateTime ReadingTime { get; set; }
    public string Source { get; set; } = "gateway";
    public string EvaluatedStatus { get; set; } = "Normal";
    public bool DeviationFlag { get; set; }
    public bool WarningFlag { get; set; }
    public bool AlertFlag { get; set; }
}