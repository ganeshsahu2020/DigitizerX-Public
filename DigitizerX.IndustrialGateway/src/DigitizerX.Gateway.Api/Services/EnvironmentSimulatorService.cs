using DigitizerX.Gateway.Api.Models;
using DigitizerX.Gateway.Core.Abstractions;
using DigitizerX.Gateway.Core.Models;

namespace DigitizerX.Gateway.Api.Services;

public sealed class EnvironmentSimulatorService
{
    private readonly IEnvironmentRoomStatusQueryService _roomStatusQueryService;
    private readonly IEnvironmentReadingService _environmentReadingService;
    private readonly EnvironmentRuleEvaluator _ruleEvaluator;

    public EnvironmentSimulatorService(
        IEnvironmentRoomStatusQueryService roomStatusQueryService,
        IEnvironmentReadingService environmentReadingService,
        EnvironmentRuleEvaluator ruleEvaluator
    )
    {
        _roomStatusQueryService = roomStatusQueryService;
        _environmentReadingService = environmentReadingService;
        _ruleEvaluator = ruleEvaluator;
    }

    public async Task<EnvironmentEvaluationResult> EvaluateOnlyAsync(
        EnvironmentSimulationRequest request,
        CancellationToken cancellationToken = default
    )
    {
        var room = await _roomStatusQueryService.GetRoomStatusAsync(request.RoomUid,cancellationToken);

        if(room is null)
        {
            throw new InvalidOperationException("Selected room not found.");
        }

        if(room.SensorUid is null)
        {
            throw new InvalidOperationException("Selected room has no linked environmental sensor.");
        }

        var currentTemp = room.Temperature ?? room.TemperatureTarget ?? 22m;
        var currentHumidity = room.Humidity ?? GetNormalHumidity(room);
        var currentDp = room.DifferentialPressure ?? room.DpTarget ?? GetNormalDifferentialPressure(room);

        var nextTemp = request.ResetToNormal
            ? room.TemperatureTarget ?? 22m
            : currentTemp + request.TemperatureDelta;

        var nextHumidity = request.ResetToNormal
            ? GetNormalHumidity(room)
            : currentHumidity + request.HumidityDelta;

        var nextDp = request.ResetToNormal
            ? room.DpTarget ?? GetNormalDifferentialPressure(room)
            : currentDp + request.DifferentialPressureDelta;

        return _ruleEvaluator.Evaluate(room,nextTemp,nextHumidity,nextDp);
    }

    public async Task<EnvironmentSimulatorInsertResult> InsertReadingTestAsync(
        EnvironmentSimulationRequest request,
        CancellationToken cancellationToken = default
    )
    {
        var room = await _roomStatusQueryService.GetRoomStatusAsync(request.RoomUid,cancellationToken);

        if(room is null)
        {
            throw new InvalidOperationException("Selected room not found.");
        }

        if(room.SensorUid is null || string.IsNullOrWhiteSpace(room.SensorId))
        {
            throw new InvalidOperationException("Selected room has no linked environmental sensor.");
        }

        var currentTemp = room.Temperature ?? room.TemperatureTarget ?? 22m;
        var currentHumidity = room.Humidity ?? GetNormalHumidity(room);
        var currentDp = room.DifferentialPressure ?? room.DpTarget ?? GetNormalDifferentialPressure(room);

        var nextTemp = request.ResetToNormal
            ? room.TemperatureTarget ?? 22m
            : currentTemp + request.TemperatureDelta;

        var nextHumidity = request.ResetToNormal
            ? GetNormalHumidity(room)
            : currentHumidity + request.HumidityDelta;

        var nextDp = request.ResetToNormal
            ? room.DpTarget ?? GetNormalDifferentialPressure(room)
            : currentDp + request.DifferentialPressureDelta;

        var evaluation = _ruleEvaluator.Evaluate(room,nextTemp,nextHumidity,nextDp);

        var readingResult = await _environmentReadingService.SaveSimulatorAsync(
            new EnvironmentSimulatorReadingRequest
            {
                RoomUid = room.RoomUid,
                RoomId = room.RoomId,
                RoomName = room.RoomName,
                SensorUid = room.SensorUid.Value,
                SensorId = room.SensorId!,
                SensorName = room.SensorName,
                Temperature = nextTemp,
                Humidity = nextHumidity,
                DifferentialPressure = nextDp,
                ReadingTime = DateTime.UtcNow,
                Source = "manual_simulator",
                CaptureMode = request.ResetToNormal ? "reset_to_normal" : "manual_adjustment",
                Comment = request.Comment,
                EvaluatedStatus = evaluation.EvaluatedStatus,
                WarningFlag = evaluation.WarningFlag,
                AlertFlag = evaluation.AlertFlag,
                DeviationFlag = evaluation.DeviationFlag,
                AlertType = evaluation.AlertType,
                AlertSeverity = evaluation.AlertSeverity,
                EventType = evaluation.EventType,
                EventStatus = evaluation.EventStatus,
                ActualValue = evaluation.ActualValue,
                ActualUnit = evaluation.ActualUnit,
                LimitValue = evaluation.LimitValue,
                LimitUnit = evaluation.LimitUnit,
                DeviationPercent = evaluation.DeviationPercent,
                Message = evaluation.Message,
                DeviationSeverity = evaluation.DeviationSeverity
            }
        );

        return new EnvironmentSimulatorInsertResult
        {
            ReadingId = readingResult.ReadingId,
            RoomUid = room.RoomUid,
            SensorUid = room.SensorUid.Value,
            SensorId = room.SensorId!,
            Temperature = nextTemp,
            Humidity = nextHumidity,
            DifferentialPressure = nextDp,
            DpUnit = string.IsNullOrWhiteSpace(room.DpUnit) ? "Pa" : room.DpUnit,
            ReadingTime = readingResult.ReadingTime,
            Source = readingResult.Source,
            EvaluatedStatus = evaluation.EvaluatedStatus,
            DeviationFlag = evaluation.DeviationFlag,
            WarningFlag = evaluation.WarningFlag,
            AlertFlag = evaluation.AlertFlag,
            AlertType = evaluation.AlertType,
            AlertSeverity = evaluation.AlertSeverity,
            EventType = evaluation.EventType,
            EventStatus = evaluation.EventStatus,
            ActualValue = evaluation.ActualValue,
            ActualUnit = evaluation.ActualUnit,
            LimitValue = evaluation.LimitValue,
            LimitUnit = evaluation.LimitUnit,
            DeviationPercent = evaluation.DeviationPercent,
            Message = evaluation.Message,
            DeviationSeverity = evaluation.DeviationSeverity
        };
    }

    private static decimal GetNormalHumidity(EnvironmentRoomStatusDto room)
    {
        if(room.HumidityMin.HasValue && room.HumidityMax.HasValue)
        {
            return Math.Round((room.HumidityMin.Value + room.HumidityMax.Value) / 2m,2);
        }

        if(room.HumidityMax.HasValue) return room.HumidityMax.Value - 10m;
        if(room.HumidityMin.HasValue) return room.HumidityMin.Value + 10m;

        return 50m;
    }

    private static decimal GetNormalDifferentialPressure(EnvironmentRoomStatusDto room)
    {
        if(room.DpMin.HasValue && room.DpMax.HasValue)
        {
            return Math.Round((room.DpMin.Value + room.DpMax.Value) / 2m,2);
        }

        if(room.DpTarget.HasValue) return room.DpTarget.Value;
        if(room.DpMin.HasValue) return room.DpMin.Value + 1m;
        if(room.DpMax.HasValue) return room.DpMax.Value - 1m;

        return 15m;
    }
}