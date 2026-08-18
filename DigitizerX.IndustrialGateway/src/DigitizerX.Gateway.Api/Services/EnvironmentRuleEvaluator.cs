using DigitizerX.Gateway.Api.Models;
using DigitizerX.Gateway.Core.Models;

namespace DigitizerX.Gateway.Api.Services;

public sealed class EnvironmentRuleEvaluator
{
    public EnvironmentEvaluationResult Evaluate(
        EnvironmentRoomStatusDto room,
        decimal? nextTemperature,
        decimal? nextHumidity,
        decimal? nextDifferentialPressure = null
    )
    {
        var temperatureEval = EvaluateTemperature(room,nextTemperature);
        var humidityEval = EvaluateHumidity(room,nextHumidity);
        var dpEval = EvaluateDifferentialPressure(room,nextDifferentialPressure);

        var candidates = new List<SignalEvaluation>();

        if(temperatureEval is not null) candidates.Add(temperatureEval);
        if(humidityEval is not null) candidates.Add(humidityEval);
        if(dpEval is not null) candidates.Add(dpEval);

        if(candidates.Count == 0)
        {
            return new EnvironmentEvaluationResult
            {
                EvaluatedStatus = "Normal",
                WarningFlag = false,
                AlertFlag = false,
                DeviationFlag = false,
                AlertType = "environment_normal",
                AlertSeverity = "normal",
                EventType = "normal",
                EventStatus = "normal",
                ActualValue = null,
                ActualUnit = string.Empty,
                LimitValue = null,
                LimitUnit = string.Empty,
                DeviationPercent = null,
                Message = $"Environmental condition is within configured limit for {room.RoomId}.",
                DeviationSeverity = "Minor"
            };
        }

        var selected = candidates
            .OrderByDescending((x)=>x.SeverityRank)
            .ThenByDescending((x)=>x.AbsoluteDeviationPercent ?? 0m)
            .First();

        return new EnvironmentEvaluationResult
        {
            EvaluatedStatus = selected.EvaluatedStatus,
            WarningFlag = selected.EvaluatedStatus == "Warning",
            AlertFlag = selected.EvaluatedStatus == "Alert",
            DeviationFlag = selected.EvaluatedStatus == "Alert",
            AlertType = selected.AlertType,
            AlertSeverity = selected.AlertSeverity,
            EventType = selected.EventType,
            EventStatus = selected.EventStatus,
            ActualValue = selected.ActualValue,
            ActualUnit = selected.ActualUnit,
            LimitValue = selected.LimitValue,
            LimitUnit = selected.LimitUnit,
            DeviationPercent = selected.DeviationPercent,
            Message = selected.Message,
            DeviationSeverity = selected.DeviationSeverity
        };
    }

    private static SignalEvaluation? EvaluateTemperature(EnvironmentRoomStatusDto room,decimal? value)
    {
        if(value == null) return null;

        if(IsAboveMax(value,room.TemperatureMax,room.TemperatureLimitMode))
        {
            var deviationPercent = CalculatePercentAbove(value.Value,room.TemperatureMax);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "temperature_high",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: "°C",
                limitValue: room.TemperatureMax,
                limitUnit: "°C",
                deviationPercent: deviationPercent,
                message: $"Temperature is above configured maximum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 400 : 300
            );
        }

        if(IsBelowMin(value,room.TemperatureMin,room.TemperatureLimitMode))
        {
            var deviationPercent = CalculatePercentBelow(value.Value,room.TemperatureMin);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "temperature_low",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: "°C",
                limitValue: room.TemperatureMin,
                limitUnit: "°C",
                deviationPercent: deviationPercent,
                message: $"Temperature is below configured minimum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 400 : 300
            );
        }

        if(IsNearTemperatureBoundary(room,value.Value))
        {
            return BuildAlert(
                evaluatedStatus: "Warning",
                alertType: "environment_warning",
                alertSeverity: "warning",
                eventType: "parameter_warning",
                eventStatus: "warning",
                actualValue: value,
                actualUnit: "°C",
                limitValue: room.TemperatureTarget,
                limitUnit: "°C",
                deviationPercent: null,
                message: $"Environmental condition is approaching configured limit for {room.RoomId}.",
                deviationSeverity: "Minor",
                severityRank: 100
            );
        }

        return null;
    }

    private static SignalEvaluation? EvaluateHumidity(EnvironmentRoomStatusDto room,decimal? value)
    {
        if(value == null) return null;

        if(IsAboveMax(value,room.HumidityMax,room.HumidityLimitMode))
        {
            var deviationPercent = CalculatePercentAbove(value.Value,room.HumidityMax);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "humidity_high",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: "%RH",
                limitValue: room.HumidityMax,
                limitUnit: "%RH",
                deviationPercent: deviationPercent,
                message: $"Humidity is above configured maximum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 390 : 290
            );
        }

        if(IsBelowMin(value,room.HumidityMin,room.HumidityLimitMode))
        {
            var deviationPercent = CalculatePercentBelow(value.Value,room.HumidityMin);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "humidity_low",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: "%RH",
                limitValue: room.HumidityMin,
                limitUnit: "%RH",
                deviationPercent: deviationPercent,
                message: $"Humidity is below configured minimum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 390 : 290
            );
        }

        if(IsNearHumidityBoundary(room,value.Value))
        {
            return BuildAlert(
                evaluatedStatus: "Warning",
                alertType: "environment_warning",
                alertSeverity: "warning",
                eventType: "parameter_warning",
                eventStatus: "warning",
                actualValue: value,
                actualUnit: "%RH",
                limitValue: room.HumidityMax ?? room.HumidityMin,
                limitUnit: "%RH",
                deviationPercent: null,
                message: $"Environmental condition is approaching configured limit for {room.RoomId}.",
                deviationSeverity: "Minor",
                severityRank: 90
            );
        }

        return null;
    }

    private static SignalEvaluation? EvaluateDifferentialPressure(EnvironmentRoomStatusDto room,decimal? value)
    {
        if(value == null) return null;

        var unit = string.IsNullOrWhiteSpace(room.DpUnit) ? "Pa" : room.DpUnit;

        if(IsAboveMax(value,room.DpMax,room.DpLimitMode))
        {
            var deviationPercent = CalculatePercentAbove(value.Value,room.DpMax);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "differential_pressure_high",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: unit,
                limitValue: room.DpMax,
                limitUnit: unit,
                deviationPercent: deviationPercent,
                message: $"Differential pressure is above configured maximum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 380 : 280
            );
        }

        if(IsBelowMin(value,room.DpMin,room.DpLimitMode))
        {
            var deviationPercent = CalculatePercentBelow(value.Value,room.DpMin);
            return BuildAlert(
                evaluatedStatus: "Alert",
                alertType: "differential_pressure_low",
                alertSeverity: deviationPercent >= 20m ? "critical" : "high",
                eventType: "deviation_confirmed",
                eventStatus: "alert",
                actualValue: value,
                actualUnit: unit,
                limitValue: room.DpMin,
                limitUnit: unit,
                deviationPercent: deviationPercent,
                message: $"Differential pressure is below configured minimum limit for {room.RoomId}.",
                deviationSeverity: deviationPercent >= 20m ? "Critical" : "Major",
                severityRank: deviationPercent >= 20m ? 380 : 280
            );
        }

        if(IsNearDpBoundary(room,value.Value))
        {
            return BuildAlert(
                evaluatedStatus: "Warning",
                alertType: "environment_warning",
                alertSeverity: "warning",
                eventType: "parameter_warning",
                eventStatus: "warning",
                actualValue: value,
                actualUnit: unit,
                limitValue: room.DpTarget ?? room.DpMin ?? room.DpMax,
                limitUnit: unit,
                deviationPercent: null,
                message: $"Environmental condition is approaching configured limit for {room.RoomId}.",
                deviationSeverity: "Minor",
                severityRank: 80
            );
        }

        return null;
    }

    private static bool IsAboveMax(decimal? value,decimal? max,string? mode)
    {
        if(value == null || max == null) return false;
        var normalized = NormalizeMode(mode);
        return normalized is "range" or "max_only" && value.Value > max.Value;
    }

    private static bool IsBelowMin(decimal? value,decimal? min,string? mode)
    {
        if(value == null || min == null) return false;
        var normalized = NormalizeMode(mode);
        return normalized is "range" or "min_only" && value.Value < min.Value;
    }

    private static string NormalizeMode(string? mode)
    {
        return string.IsNullOrWhiteSpace(mode) ? "range" : mode.Trim().ToLowerInvariant();
    }

    private static bool IsNearTemperatureBoundary(EnvironmentRoomStatusDto room,decimal value)
    {
        if(room.TemperatureMax.HasValue && value >= room.TemperatureMax.Value - 0.5m && value <= room.TemperatureMax.Value) return true;
        if(room.TemperatureMin.HasValue && value <= room.TemperatureMin.Value + 0.5m && value >= room.TemperatureMin.Value) return true;
        return false;
    }

    private static bool IsNearHumidityBoundary(EnvironmentRoomStatusDto room,decimal value)
    {
        if(room.HumidityMax.HasValue && value >= room.HumidityMax.Value - 2m && value <= room.HumidityMax.Value) return true;
        if(room.HumidityMin.HasValue && value <= room.HumidityMin.Value + 2m && value >= room.HumidityMin.Value) return true;
        return false;
    }

    private static bool IsNearDpBoundary(EnvironmentRoomStatusDto room,decimal value)
    {
        if(room.DpMax.HasValue && value >= room.DpMax.Value - 1m && value <= room.DpMax.Value) return true;
        if(room.DpMin.HasValue && value <= room.DpMin.Value + 1m && value >= room.DpMin.Value) return true;
        return false;
    }

    private static decimal? CalculatePercentAbove(decimal actual,decimal? limit)
    {
        if(limit == null || limit.Value == 0m) return null;
        return Math.Round(((actual - limit.Value) / limit.Value) * 100m,2,MidpointRounding.AwayFromZero);
    }

    private static decimal? CalculatePercentBelow(decimal actual,decimal? limit)
    {
        if(limit == null || limit.Value == 0m) return null;
        return Math.Round(((limit.Value - actual) / limit.Value) * 100m,2,MidpointRounding.AwayFromZero);
    }

    private static SignalEvaluation BuildAlert(
        string evaluatedStatus,
        string alertType,
        string alertSeverity,
        string eventType,
        string eventStatus,
        decimal? actualValue,
        string actualUnit,
        decimal? limitValue,
        string limitUnit,
        decimal? deviationPercent,
        string message,
        string deviationSeverity,
        int severityRank
    )
    {
        return new SignalEvaluation
        {
            EvaluatedStatus = evaluatedStatus,
            AlertType = alertType,
            AlertSeverity = alertSeverity,
            EventType = eventType,
            EventStatus = eventStatus,
            ActualValue = actualValue,
            ActualUnit = actualUnit,
            LimitValue = limitValue,
            LimitUnit = limitUnit,
            DeviationPercent = deviationPercent,
            Message = message,
            DeviationSeverity = deviationSeverity,
            SeverityRank = severityRank,
            AbsoluteDeviationPercent = deviationPercent == null ? null : Math.Abs(deviationPercent.Value)
        };
    }

    private sealed class SignalEvaluation
    {
        public string EvaluatedStatus { get; set; } = "Normal";
        public string AlertType { get; set; } = "environment_normal";
        public string AlertSeverity { get; set; } = "normal";
        public string EventType { get; set; } = "normal";
        public string EventStatus { get; set; } = "normal";
        public decimal? ActualValue { get; set; }
        public string ActualUnit { get; set; } = string.Empty;
        public decimal? LimitValue { get; set; }
        public string LimitUnit { get; set; } = string.Empty;
        public decimal? DeviationPercent { get; set; }
        public decimal? AbsoluteDeviationPercent { get; set; }
        public string Message { get; set; } = string.Empty;
        public string DeviationSeverity { get; set; } = "Minor";
        public int SeverityRank { get; set; }
    }
}