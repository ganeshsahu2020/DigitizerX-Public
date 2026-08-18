using System;
using System.Text.Json;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using DigitizerX.Gateway.Core.Models;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentReadingService : IEnvironmentReadingService
    {
        private readonly string _connectionString;
        private readonly IEnvironmentEventLogService _environmentEventLogService;

        public PostgresEnvironmentReadingService(
            IConfiguration config,
            IEnvironmentEventLogService environmentEventLogService
        )
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");

            _environmentEventLogService = environmentEventLogService;
        }

        public async Task<EnvironmentReadingResult> SaveAsync(
            string sensorId,
            decimal? temperature,
            decimal? humidity,
            decimal? differentialPressure,
            string? dpUnit,
            DateTime? readingTime,
            string? source
        )
        {
            if(string.IsNullOrWhiteSpace(sensorId))
            {
                throw new InvalidOperationException("SensorId is required.");
            }

            if(temperature == null && humidity == null && differentialPressure == null)
            {
                throw new InvalidOperationException("At least one of Temperature, Humidity, or DifferentialPressure is required.");
            }

            var effectiveReadingTime = readingTime ?? DateTime.UtcNow;
            var effectiveSource = string.IsNullOrWhiteSpace(source) ? "gateway" : source.Trim();

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            Guid sensorUid;
            Guid roomUid;
            string roomId = string.Empty;
            string roomName = string.Empty;
            string sensorName = string.Empty;
            string sensorType = string.Empty;

            const string sensorSql = @"
                select
                    sm.id,
                    sm.room_uid,
                    sm.sensor_name,
                    sm.sensor_type,
                    rm.room_id,
                    rm.room_name
                from public.sensor_master sm
                inner join public.room_master rm
                    on rm.id = sm.room_uid
                where sm.sensor_id = @sensor_id
                  and sm.status = 'Active'
                limit 1;";

            await using(var sensorCmd = new NpgsqlCommand(sensorSql,conn))
            {
                sensorCmd.Parameters.AddWithValue("sensor_id",sensorId.Trim());

                await using var reader = await sensorCmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException($"Active sensor not found for SensorId '{sensorId}'.");
                }

                sensorUid = reader.GetGuid(0);
                roomUid = reader.GetGuid(1);
                sensorName = reader.IsDBNull(2) ? string.Empty : reader.GetString(2);
                sensorType = reader.IsDBNull(3) ? string.Empty : reader.GetString(3);
                roomId = reader.IsDBNull(4) ? string.Empty : reader.GetString(4);
                roomName = reader.IsDBNull(5) ? string.Empty : reader.GetString(5);
            }

            string evaluatedStatus = "Normal";
            bool deviationFlag = false;

            decimal? temperatureMin = null;
            decimal? temperatureMax = null;
            decimal? humidityMin = null;
            decimal? humidityMax = null;
            decimal? dpMin = null;
            decimal? dpMax = null;
            decimal warningBandPercent = 10.00m;
            int alertDelaySeconds = 60;
            int deviationDelaySeconds = 300;
            string effectiveDpUnit = string.IsNullOrWhiteSpace(dpUnit) ? "Pa" : dpUnit.Trim();

            const string limitSql = @"
                select
                    temperature_min,
                    temperature_max,
                    humidity_min,
                    humidity_max,
                    dp_min,
                    dp_max,
                    warning_band_percent,
                    alert_delay_seconds,
                    deviation_delay_seconds,
                    dp_unit
                from public.sensor_master
                where id = @sensor_uid
                limit 1;";

            await using(var limitCmd = new NpgsqlCommand(limitSql,conn))
            {
                limitCmd.Parameters.AddWithValue("sensor_uid",sensorUid);

                await using var limitReader = await limitCmd.ExecuteReaderAsync();

                if(await limitReader.ReadAsync())
                {
                    temperatureMin = limitReader.IsDBNull(0) ? (decimal?)null : limitReader.GetDecimal(0);
                    temperatureMax = limitReader.IsDBNull(1) ? (decimal?)null : limitReader.GetDecimal(1);
                    humidityMin = limitReader.IsDBNull(2) ? (decimal?)null : limitReader.GetDecimal(2);
                    humidityMax = limitReader.IsDBNull(3) ? (decimal?)null : limitReader.GetDecimal(3);
                    dpMin = limitReader.IsDBNull(4) ? (decimal?)null : limitReader.GetDecimal(4);
                    dpMax = limitReader.IsDBNull(5) ? (decimal?)null : limitReader.GetDecimal(5);
                    warningBandPercent = limitReader.IsDBNull(6) ? 10.00m : limitReader.GetDecimal(6);
                    alertDelaySeconds = limitReader.IsDBNull(7) ? 60 : limitReader.GetInt32(7);
                    deviationDelaySeconds = limitReader.IsDBNull(8) ? 300 : limitReader.GetInt32(8);

                    effectiveDpUnit = limitReader.IsDBNull(9) || string.IsNullOrWhiteSpace(limitReader.GetString(9))
                        ? effectiveDpUnit
                        : limitReader.GetString(9);
                }
            }

            var temperatureState = EvaluateParameterState(
                temperature,
                temperatureMin,
                temperatureMax,
                warningBandPercent
            );

            var humidityState = EvaluateParameterState(
                humidity,
                humidityMin,
                humidityMax,
                warningBandPercent
            );

            var differentialPressureState = EvaluateParameterState(
                differentialPressure,
                dpMin,
                dpMax,
                warningBandPercent
            );

            var currentlyOutOfLimit =
                temperatureState == ParameterState.Alert ||
                humidityState == ParameterState.Alert ||
                differentialPressureState == ParameterState.Alert;

            var currentlyWarningOnly =
                !currentlyOutOfLimit &&
                (
                    temperatureState == ParameterState.Warning ||
                    humidityState == ParameterState.Warning ||
                    differentialPressureState == ParameterState.Warning
                );

            if(currentlyOutOfLimit)
            {
                var excursionStartTime = await GetExcursionStartTimeAsync(
                    conn,
                    sensorUid,
                    effectiveReadingTime,
                    temperatureMin,
                    temperatureMax,
                    humidityMin,
                    humidityMax,
                    dpMin,
                    dpMax
                );

                var elapsedSeconds = Math.Max(
                    0,
                    (int)(effectiveReadingTime - excursionStartTime).TotalSeconds
                );

                if(elapsedSeconds >= deviationDelaySeconds)
                {
                    evaluatedStatus = "Alert";
                    deviationFlag = true;
                }
                else if(elapsedSeconds >= alertDelaySeconds)
                {
                    evaluatedStatus = "Alert";
                    deviationFlag = false;
                }
                else
                {
                    evaluatedStatus = "Warning";
                    deviationFlag = false;
                }
            }
            else if(currentlyWarningOnly)
            {
                evaluatedStatus = "Warning";
                deviationFlag = false;
            }
            else
            {
                evaluatedStatus = "Normal";
                deviationFlag = false;
            }

            var temperatureOutOfRange = temperatureState == ParameterState.Alert;
            var humidityOutOfRange = humidityState == ParameterState.Alert;
            var differentialPressureOutOfRange = differentialPressureState == ParameterState.Alert;

            var actualValue = ResolveActualValue(
                temperature,
                humidity,
                differentialPressure,
                temperatureOutOfRange,
                humidityOutOfRange,
                differentialPressureOutOfRange
            );

            var actualUnit = ResolveActualUnit(
                temperatureOutOfRange,
                humidityOutOfRange,
                differentialPressureOutOfRange,
                effectiveDpUnit,
                temperature,
                humidity,
                differentialPressure
            );

            var limitValue = ResolveLimitValue(
                temperatureOutOfRange,
                humidityOutOfRange,
                differentialPressureOutOfRange,
                temperature,
                humidity,
                differentialPressure,
                temperatureMin,
                temperatureMax,
                humidityMin,
                humidityMax,
                dpMin,
                dpMax
            );

            var limitUnit = actualUnit;

            var deviationPercent = ResolveDeviationPercent(
                actualValue,
                limitValue
            );

            var eventType = ResolveEventType(evaluatedStatus,deviationFlag);

            var eventStatus = evaluatedStatus == "Normal"
                ? "normal"
                : evaluatedStatus.ToLowerInvariant();

            var alertType = ResolveAlertType(
                temperature,
                humidity,
                differentialPressure,
                temperatureState,
                humidityState,
                differentialPressureState,
                temperatureMin,
                temperatureMax,
                humidityMin,
                humidityMax,
                dpMin,
                dpMax
            );

            var alertSeverity = evaluatedStatus == "Alert"
                ? "high"
                : evaluatedStatus == "Warning"
                    ? "warning"
                    : "normal";

            var rawPayload = JsonSerializer.Serialize(new
            {
                sensorId = sensorId.Trim(),
                sensorType,
                temperature,
                humidity,
                differentialPressure,
                readingTime = effectiveReadingTime,
                source = effectiveSource,
                evaluatedStatus,
                deviationFlag
            });

            const string insertSql = @"
                insert into public.environment_readings(
                    room_uid,
                    sensor_uid,
                    reading_time,
                    temperature,
                    humidity,
                    differential_pressure,
                    source,
                    raw_payload,
                    evaluated_status,
                    deviation_flag,
                    created_at
                )
                values(
                    @room_uid,
                    @sensor_uid,
                    @reading_time,
                    @temperature,
                    @humidity,
                    @differential_pressure,
                    @source,
                    CAST(@raw_payload AS jsonb),
                    @evaluated_status,
                    @deviation_flag,
                    now()
                )
                returning id;";

            long readingId;

            await using(var insertCmd = new NpgsqlCommand(insertSql,conn))
            {
                insertCmd.Parameters.AddWithValue("room_uid",roomUid);
                insertCmd.Parameters.AddWithValue("sensor_uid",sensorUid);
                insertCmd.Parameters.AddWithValue("reading_time",effectiveReadingTime);
                insertCmd.Parameters.AddWithValue("temperature",(object?)temperature ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("humidity",(object?)humidity ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("differential_pressure",(object?)differentialPressure ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("source",effectiveSource);
                insertCmd.Parameters.AddWithValue("raw_payload",rawPayload);
                insertCmd.Parameters.AddWithValue("evaluated_status",evaluatedStatus);
                insertCmd.Parameters.AddWithValue("deviation_flag",deviationFlag);

                var insertedId = await insertCmd.ExecuteScalarAsync();

                if(insertedId == null || insertedId == DBNull.Value)
                {
                    throw new InvalidOperationException("Failed to insert environment reading.");
                }

                readingId = Convert.ToInt64(insertedId);
            }

            await _environmentEventLogService.ProcessReadingTransitionAsync(
                new EnvironmentEventTransitionRequest
                {
                    RoomUid = roomUid,
                    SensorUid = sensorUid,
                    RoomId = roomId,
                    RoomName = roomName,
                    SensorId = sensorId.Trim(),
                    SensorName = sensorName,
                    Temperature = temperature,
                    Humidity = humidity,
                    DifferentialPressure = differentialPressure,
                    ActualValue = actualValue,
                    ActualUnit = actualUnit,
                    LimitValue = limitValue,
                    LimitUnit = limitUnit,
                    DeviationPercent = deviationPercent,
                    EventType = eventType,
                    EventStatus = eventStatus,
                    AlertType = alertType,
                    AlertSeverity = alertSeverity,
                    Source = effectiveSource,
                    EvaluatedStatus = evaluatedStatus,
                    DeviationFlag = deviationFlag,
                    ReadingTime = effectiveReadingTime
                }
            );

            return new EnvironmentReadingResult
            {
                ReadingId = readingId,
                SensorUid = sensorUid,
                RoomUid = roomUid,
                SensorId = sensorId.Trim(),
                Temperature = temperature,
                Humidity = humidity,
                DifferentialPressure = differentialPressure,
                DpUnit = effectiveDpUnit,
                ReadingTime = effectiveReadingTime,
                Source = effectiveSource,
                EvaluatedStatus = evaluatedStatus,
                DeviationFlag = deviationFlag,
                WarningFlag = evaluatedStatus == "Warning",
                AlertFlag = evaluatedStatus == "Alert"
            };
        }

        public async Task<EnvironmentReadingResult> SaveSimulatorAsync(
            EnvironmentSimulatorReadingRequest request
        )
        {
            if(request.RoomUid == Guid.Empty)
            {
                throw new InvalidOperationException("RoomUid is required.");
            }

            if(request.SensorUid == Guid.Empty)
            {
                throw new InvalidOperationException("SensorUid is required.");
            }

            if(string.IsNullOrWhiteSpace(request.SensorId))
            {
                throw new InvalidOperationException("SensorId is required.");
            }

            var effectiveReadingTime = request.ReadingTime == default
                ? DateTime.UtcNow
                : request.ReadingTime;

            var effectiveSource = string.IsNullOrWhiteSpace(request.Source)
                ? "manual_simulator"
                : request.Source.Trim();

            var effectiveCaptureMode = string.IsNullOrWhiteSpace(request.CaptureMode)
                ? "manual_adjustment"
                : request.CaptureMode.Trim();

            var simulatorEventType = ResolveEventType(request.EvaluatedStatus,request.DeviationFlag);

            var simulatorEventStatus = request.EvaluatedStatus == "Normal"
                ? "normal"
                : request.EvaluatedStatus.ToLowerInvariant();

            var simulatorAlertType = request.DifferentialPressure != null && request.ActualUnit == "Pa"
                ? "dp_manual"
                : request.Temperature != null
                    ? "temperature_manual"
                    : request.Humidity != null
                        ? "humidity_manual"
                        : "environment_manual";

            var simulatorAlertSeverity = request.EvaluatedStatus == "Alert"
                ? "high"
                : request.EvaluatedStatus == "Warning"
                    ? "warning"
                    : "normal";

            var rawPayload = JsonSerializer.Serialize(new
            {
                roomUid = request.RoomUid,
                roomId = request.RoomId,
                roomName = request.RoomName,
                sensorUid = request.SensorUid,
                sensorId = request.SensorId,
                sensorName = request.SensorName,
                temperature = request.Temperature,
                humidity = request.Humidity,
                differentialPressure = request.DifferentialPressure,
                readingTime = effectiveReadingTime,
                source = effectiveSource,
                captureMode = effectiveCaptureMode,
                evaluatedStatus = request.EvaluatedStatus,
                warningFlag = request.WarningFlag,
                alertFlag = request.AlertFlag,
                deviationFlag = request.DeviationFlag,
                actualValue = request.ActualValue,
                actualUnit = request.ActualUnit,
                limitValue = request.LimitValue,
                limitUnit = request.LimitUnit,
                deviationPercent = request.DeviationPercent,
                comment = request.Comment
            });

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string insertSql = @"
                insert into public.environment_readings(
                    reading_uid,
                    room_uid,
                    sensor_uid,
                    reading_time,
                    temperature,
                    humidity,
                    differential_pressure,
                    source,
                    capture_mode,
                    raw_payload,
                    evaluated_status,
                    warning_flag,
                    alert_flag,
                    deviation_flag,
                    received_at,
                    created_at
                )
                values(
                    @reading_uid,
                    @room_uid,
                    @sensor_uid,
                    @reading_time,
                    @temperature,
                    @humidity,
                    @differential_pressure,
                    @source,
                    @capture_mode,
                    CAST(@raw_payload AS jsonb),
                    @evaluated_status,
                    @warning_flag,
                    @alert_flag,
                    @deviation_flag,
                    now(),
                    now()
                )
                returning id;";

            long readingId;
            var readingUid = Guid.NewGuid();

            await using(var insertCmd = new NpgsqlCommand(insertSql,conn))
            {
                insertCmd.Parameters.AddWithValue("reading_uid",readingUid);
                insertCmd.Parameters.AddWithValue("room_uid",request.RoomUid);
                insertCmd.Parameters.AddWithValue("sensor_uid",request.SensorUid);
                insertCmd.Parameters.AddWithValue("reading_time",effectiveReadingTime);
                insertCmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
                insertCmd.Parameters.AddWithValue("source",effectiveSource);
                insertCmd.Parameters.AddWithValue("capture_mode",effectiveCaptureMode);
                insertCmd.Parameters.AddWithValue("raw_payload",rawPayload);
                insertCmd.Parameters.AddWithValue("evaluated_status",request.EvaluatedStatus);
                insertCmd.Parameters.AddWithValue("warning_flag",request.WarningFlag);
                insertCmd.Parameters.AddWithValue("alert_flag",request.AlertFlag);
                insertCmd.Parameters.AddWithValue("deviation_flag",request.DeviationFlag);

                var insertedId = await insertCmd.ExecuteScalarAsync();

                if(insertedId == null || insertedId == DBNull.Value)
                {
                    throw new InvalidOperationException("Failed to insert simulator environment reading.");
                }

                readingId = Convert.ToInt64(insertedId);
            }

            await _environmentEventLogService.ProcessReadingTransitionAsync(
                new EnvironmentEventTransitionRequest
                {
                    RoomUid = request.RoomUid,
                    SensorUid = request.SensorUid,
                    RoomId = request.RoomId,
                    RoomName = request.RoomName,
                    SensorId = request.SensorId,
                    SensorName = request.SensorName,
                    Temperature = request.Temperature,
                    Humidity = request.Humidity,
                    DifferentialPressure = request.DifferentialPressure,
                    ActualValue = request.ActualValue,
                    ActualUnit = request.ActualUnit,
                    LimitValue = request.LimitValue,
                    LimitUnit = request.LimitUnit,
                    DeviationPercent = request.DeviationPercent,
                    EventType = simulatorEventType,
                    EventStatus = simulatorEventStatus,
                    AlertType = simulatorAlertType,
                    AlertSeverity = simulatorAlertSeverity,
                    Source = effectiveSource,
                    EvaluatedStatus = request.EvaluatedStatus,
                    DeviationFlag = request.DeviationFlag,
                    ReadingTime = effectiveReadingTime
                }
            );

            return new EnvironmentReadingResult
            {
                ReadingId = readingId,
                SensorUid = request.SensorUid,
                RoomUid = request.RoomUid,
                SensorId = request.SensorId,
                Temperature = request.Temperature,
                Humidity = request.Humidity,
                DifferentialPressure = request.DifferentialPressure,
                DpUnit = "Pa",
                ReadingTime = effectiveReadingTime,
                Source = effectiveSource,
                EvaluatedStatus = request.EvaluatedStatus,
                DeviationFlag = request.DeviationFlag,
                WarningFlag = request.WarningFlag,
                AlertFlag = request.AlertFlag
            };
        }

        private static string ResolveEventType(string? evaluatedStatus,bool deviationFlag)
        {
            var normalizedStatus = string.IsNullOrWhiteSpace(evaluatedStatus)
                ? "normal"
                : evaluatedStatus.Trim().ToLowerInvariant();

            if(normalizedStatus == "alert")
            {
                return deviationFlag ? "deviation_confirmed" : "alert_raised";
            }

            if(normalizedStatus == "warning")
            {
                return "parameter_warning";
            }

            return "event_cleared";
        }

        private static ParameterState EvaluateParameterState(
            decimal? value,
            decimal? min,
            decimal? max,
            decimal warningBandPercent
        )
        {
            if(value == null)
            {
                return ParameterState.Normal;
            }

            if(min != null && value.Value < min.Value)
            {
                return ParameterState.Alert;
            }

            if(max != null && value.Value > max.Value)
            {
                return ParameterState.Alert;
            }

            if(min != null && max != null && max > min)
            {
                var range = max.Value - min.Value;
                var band = range * (warningBandPercent / 100m);

                if(value.Value <= min.Value + band || value.Value >= max.Value - band)
                {
                    return ParameterState.Warning;
                }
            }

            return ParameterState.Normal;
        }

        private async Task<DateTime> GetExcursionStartTimeAsync(
            NpgsqlConnection conn,
            Guid sensorUid,
            DateTime effectiveReadingTime,
            decimal? temperatureMin,
            decimal? temperatureMax,
            decimal? humidityMin,
            decimal? humidityMax,
            decimal? dpMin,
            decimal? dpMax
        )
        {
            const string historySql = @"
                select
                    reading_time,
                    temperature,
                    humidity,
                    differential_pressure
                from public.environment_readings
                where sensor_uid = @sensor_uid
                  and reading_time <= @reading_time
                order by reading_time desc;";

            await using var cmd = new NpgsqlCommand(historySql,conn);
            cmd.Parameters.AddWithValue("sensor_uid",sensorUid);
            cmd.Parameters.AddWithValue("reading_time",effectiveReadingTime);

            await using var reader = await cmd.ExecuteReaderAsync();

            var excursionStart = effectiveReadingTime;

            while(await reader.ReadAsync())
            {
                var historicalReadingTime = reader.GetDateTime(0);
                var historicalTemperature = reader.IsDBNull(1) ? (decimal?)null : reader.GetDecimal(1);
                var historicalHumidity = reader.IsDBNull(2) ? (decimal?)null : reader.GetDecimal(2);
                var historicalDifferentialPressure = reader.IsDBNull(3) ? (decimal?)null : reader.GetDecimal(3);

                var historicalTemperatureState = EvaluateParameterState(
                    historicalTemperature,
                    temperatureMin,
                    temperatureMax,
                    0m
                );

                var historicalHumidityState = EvaluateParameterState(
                    historicalHumidity,
                    humidityMin,
                    humidityMax,
                    0m
                );

                var historicalDifferentialPressureState = EvaluateParameterState(
                    historicalDifferentialPressure,
                    dpMin,
                    dpMax,
                    0m
                );

                var historicalOutOfRange =
                    historicalTemperatureState == ParameterState.Alert ||
                    historicalHumidityState == ParameterState.Alert ||
                    historicalDifferentialPressureState == ParameterState.Alert;

                if(!historicalOutOfRange)
                {
                    break;
                }

                excursionStart = historicalReadingTime;
            }

            return excursionStart;
        }

        private static decimal? ResolveActualValue(
            decimal? temperature,
            decimal? humidity,
            decimal? differentialPressure,
            bool temperatureOutOfRange,
            bool humidityOutOfRange,
            bool differentialPressureOutOfRange
        )
        {
            if(temperatureOutOfRange && temperature != null)
            {
                return temperature;
            }

            if(humidityOutOfRange && humidity != null)
            {
                return humidity;
            }

            if(differentialPressureOutOfRange && differentialPressure != null)
            {
                return differentialPressure;
            }

            if(temperature != null)
            {
                return temperature;
            }

            if(humidity != null)
            {
                return humidity;
            }

            return differentialPressure;
        }

        private static string? ResolveActualUnit(
            bool temperatureOutOfRange,
            bool humidityOutOfRange,
            bool differentialPressureOutOfRange,
            string dpUnit,
            decimal? temperature,
            decimal? humidity,
            decimal? differentialPressure
        )
        {
            if(temperatureOutOfRange)
            {
                return "°C";
            }

            if(humidityOutOfRange)
            {
                return "%RH";
            }

            if(differentialPressureOutOfRange)
            {
                return string.IsNullOrWhiteSpace(dpUnit) ? "Pa" : dpUnit;
            }

            if(temperature != null)
            {
                return "°C";
            }

            if(humidity != null)
            {
                return "%RH";
            }

            if(differentialPressure != null)
            {
                return string.IsNullOrWhiteSpace(dpUnit) ? "Pa" : dpUnit;
            }

            return null;
        }

        private static decimal? ResolveLimitValue(
            bool temperatureOutOfRange,
            bool humidityOutOfRange,
            bool differentialPressureOutOfRange,
            decimal? temperature,
            decimal? humidity,
            decimal? differentialPressure,
            decimal? temperatureMin,
            decimal? temperatureMax,
            decimal? humidityMin,
            decimal? humidityMax,
            decimal? dpMin,
            decimal? dpMax
        )
        {
            if(temperatureOutOfRange && temperature != null)
            {
                if(temperatureMax != null && temperature > temperatureMax)
                {
                    return temperatureMax;
                }

                if(temperatureMin != null && temperature < temperatureMin)
                {
                    return temperatureMin;
                }

                return temperatureMax ?? temperatureMin;
            }

            if(humidityOutOfRange && humidity != null)
            {
                if(humidityMax != null && humidity > humidityMax)
                {
                    return humidityMax;
                }

                if(humidityMin != null && humidity < humidityMin)
                {
                    return humidityMin;
                }

                return humidityMax ?? humidityMin;
            }

            if(differentialPressureOutOfRange && differentialPressure != null)
            {
                if(dpMax != null && differentialPressure > dpMax)
                {
                    return dpMax;
                }

                if(dpMin != null && differentialPressure < dpMin)
                {
                    return dpMin;
                }

                return dpMax ?? dpMin;
            }

            if(temperature != null)
            {
                return temperatureMax ?? temperatureMin;
            }

            if(humidity != null)
            {
                return humidityMax ?? humidityMin;
            }

            if(differentialPressure != null)
            {
                return dpMax ?? dpMin;
            }

            return null;
        }

        private static decimal? ResolveDeviationPercent(
            decimal? actualValue,
            decimal? limitValue
        )
        {
            if(actualValue == null || limitValue == null || limitValue == 0)
            {
                return null;
            }

            var deviation = ((actualValue.Value - limitValue.Value) / limitValue.Value) * 100m;
            return Math.Round(deviation,2,MidpointRounding.AwayFromZero);
        }

        private static string ResolveAlertType(
            decimal? temperature,
            decimal? humidity,
            decimal? differentialPressure,
            ParameterState temperatureState,
            ParameterState humidityState,
            ParameterState differentialPressureState,
            decimal? temperatureMin,
            decimal? temperatureMax,
            decimal? humidityMin,
            decimal? humidityMax,
            decimal? dpMin,
            decimal? dpMax
        )
        {
            if(differentialPressureState == ParameterState.Alert && differentialPressure != null)
            {
                if(dpMax != null && differentialPressure > dpMax)
                {
                    return "dp_high";
                }

                if(dpMin != null && differentialPressure < dpMin)
                {
                    return "dp_low";
                }
            }

            if(temperatureState == ParameterState.Alert && temperature != null)
            {
                if(temperatureMax != null && temperature > temperatureMax)
                {
                    return "temperature_high";
                }

                if(temperatureMin != null && temperature < temperatureMin)
                {
                    return "temperature_low";
                }
            }

            if(humidityState == ParameterState.Alert && humidity != null)
            {
                if(humidityMax != null && humidity > humidityMax)
                {
                    return "humidity_high";
                }

                if(humidityMin != null && humidity < humidityMin)
                {
                    return "humidity_low";
                }
            }

            if(differentialPressureState == ParameterState.Warning)
            {
                return "dp_warning";
            }

            if(temperatureState == ParameterState.Warning)
            {
                return "temperature_warning";
            }

            if(humidityState == ParameterState.Warning)
            {
                return "humidity_warning";
            }

            return "environment_normal";
        }

        private enum ParameterState
        {
            Normal = 0,
            Warning = 1,
            Alert = 2
        }
    }
}