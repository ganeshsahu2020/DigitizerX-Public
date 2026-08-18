namespace DigitizerX.Gateway.Api.Models;

public sealed class EnvironmentEvaluationResult
{
    public string EvaluatedStatus { get; set; } = "Normal";
    public bool WarningFlag { get; set; }
    public bool AlertFlag { get; set; }
    public bool DeviationFlag { get; set; }

    public string AlertType { get; set; } = "environment_normal";
    public string AlertSeverity { get; set; } = "normal";
    public string EventType { get; set; } = "normal";
    public string EventStatus { get; set; } = "normal";

    public decimal? ActualValue { get; set; }
    public string ActualUnit { get; set; } = string.Empty;
    public decimal? LimitValue { get; set; }
    public string LimitUnit { get; set; } = string.Empty;
    public decimal? DeviationPercent { get; set; }

    public string Message { get; set; } = string.Empty;
    public string DeviationSeverity { get; set; } = "Minor";
}