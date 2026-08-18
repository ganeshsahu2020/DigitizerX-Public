using DigitizerX.Gateway.Core.Abstractions;
using DigitizerX.Gateway.Core.Models;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services;

public sealed class PostgresEnvironmentRoomStatusQueryService : IEnvironmentRoomStatusQueryService
{
    private readonly string _connectionString;

    public PostgresEnvironmentRoomStatusQueryService(IConfiguration config)
    {
        _connectionString =
            config.GetConnectionString("AuditDb")
            ?? throw new InvalidOperationException("AuditDb connection string not configured.");
    }

    public async Task<EnvironmentRoomStatusDto?> GetRoomStatusAsync(Guid roomUid,CancellationToken cancellationToken = default)
    {
        const string sql = @"
            select
                room_uid,
                room_id,
                room_name,
                description,
                room_type,
                cleanroom_class,
                room_limit_uid,
                temperature_target,
                temperature_tolerance_plus,
                temperature_tolerance_minus,
                temperature_min,
                temperature_max,
                temperature_limit_mode,
                humidity_min,
                humidity_max,
                humidity_limit_mode,
                dp_target,
                dp_tolerance_plus,
                dp_tolerance_minus,
                dp_min,
                dp_max,
                dp_limit_mode,
                dp_unit,
                alert_delay_seconds,
                deviation_delay_seconds,
                limit_status,
                sensor_uid,
                sensor_id,
                sensor_name,
                sensor_type,
                reading_uid,
                reading_time,
                temperature,
                humidity,
                differential_pressure,
                source,
                capture_mode,
                evaluated_status,
                warning_flag,
                alert_flag,
                reading_deviation_flag,
                event_uid,
                event_type,
                event_status,
                workflow_status,
                alert_type,
                alert_severity,
                monitoring_state,
                event_differential_pressure,
                event_started_at,
                event_cleared_at,
                normalized_at,
                active_event_exists,
                requires_acknowledgement,
                acknowledged,
                active_event_deviation_no,
                active_event_investigation_ref,
                active_event_capa_ref
            from public.vw_environment_room_status
            where room_uid = @room_uid
            limit 1;";

        await using var conn = new NpgsqlConnection(_connectionString);
        await conn.OpenAsync(cancellationToken);

        await using var cmd = new NpgsqlCommand(sql,conn);
        cmd.Parameters.AddWithValue("room_uid",roomUid);

        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);

        if(!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        return new EnvironmentRoomStatusDto
        {
            RoomUid = reader.GetGuid(0),
            RoomId = reader.IsDBNull(1) ? string.Empty : reader.GetString(1),
            RoomName = reader.IsDBNull(2) ? string.Empty : reader.GetString(2),
            Description = reader.IsDBNull(3) ? null : reader.GetString(3),
            RoomType = reader.IsDBNull(4) ? null : reader.GetString(4),
            CleanroomClass = reader.IsDBNull(5) ? null : reader.GetString(5),
            RoomLimitUid = reader.IsDBNull(6) ? null : reader.GetGuid(6),

            TemperatureTarget = reader.IsDBNull(7) ? null : reader.GetDecimal(7),
            TemperatureTolerancePlus = reader.IsDBNull(8) ? null : reader.GetDecimal(8),
            TemperatureToleranceMinus = reader.IsDBNull(9) ? null : reader.GetDecimal(9),
            TemperatureMin = reader.IsDBNull(10) ? null : reader.GetDecimal(10),
            TemperatureMax = reader.IsDBNull(11) ? null : reader.GetDecimal(11),
            TemperatureLimitMode = reader.IsDBNull(12) ? "range" : reader.GetString(12),

            HumidityMin = reader.IsDBNull(13) ? null : reader.GetDecimal(13),
            HumidityMax = reader.IsDBNull(14) ? null : reader.GetDecimal(14),
            HumidityLimitMode = reader.IsDBNull(15) ? "max_only" : reader.GetString(15),

            DpTarget = reader.IsDBNull(16) ? null : reader.GetDecimal(16),
            DpTolerancePlus = reader.IsDBNull(17) ? null : reader.GetDecimal(17),
            DpToleranceMinus = reader.IsDBNull(18) ? null : reader.GetDecimal(18),
            DpMin = reader.IsDBNull(19) ? null : reader.GetDecimal(19),
            DpMax = reader.IsDBNull(20) ? null : reader.GetDecimal(20),
            DpLimitMode = reader.IsDBNull(21) ? "range" : reader.GetString(21),
            DpUnit = reader.IsDBNull(22) ? "Pa" : reader.GetString(22),

            AlertDelaySeconds = reader.IsDBNull(23) ? 60 : reader.GetInt32(23),
            DeviationDelaySeconds = reader.IsDBNull(24) ? 300 : reader.GetInt32(24),
            LimitStatus = reader.IsDBNull(25) ? null : reader.GetString(25),

            SensorUid = reader.IsDBNull(26) ? null : reader.GetGuid(26),
            SensorId = reader.IsDBNull(27) ? null : reader.GetString(27),
            SensorName = reader.IsDBNull(28) ? null : reader.GetString(28),
            SensorType = reader.IsDBNull(29) ? null : reader.GetString(29),

            ReadingUid = reader.IsDBNull(30) ? null : reader.GetGuid(30),
            ReadingTime = reader.IsDBNull(31) ? null : reader.GetDateTime(31),
            Temperature = reader.IsDBNull(32) ? null : reader.GetDecimal(32),
            Humidity = reader.IsDBNull(33) ? null : reader.GetDecimal(33),
            DifferentialPressure = reader.IsDBNull(34) ? null : reader.GetDecimal(34),
            Source = reader.IsDBNull(35) ? null : reader.GetString(35),
            CaptureMode = reader.IsDBNull(36) ? null : reader.GetString(36),
            EvaluatedStatus = reader.IsDBNull(37) ? null : reader.GetString(37),
            WarningFlag = !reader.IsDBNull(38) && reader.GetBoolean(38),
            AlertFlag = !reader.IsDBNull(39) && reader.GetBoolean(39),
            ReadingDeviationFlag = !reader.IsDBNull(40) && reader.GetBoolean(40),

            EventUid = reader.IsDBNull(41) ? null : reader.GetGuid(41),
            EventType = reader.IsDBNull(42) ? null : reader.GetString(42),
            EventStatus = reader.IsDBNull(43) ? null : reader.GetString(43),
            WorkflowStatus = reader.IsDBNull(44) ? null : reader.GetString(44),
            AlertType = reader.IsDBNull(45) ? null : reader.GetString(45),
            AlertSeverity = reader.IsDBNull(46) ? null : reader.GetString(46),
            MonitoringState = reader.IsDBNull(47) ? null : reader.GetString(47),
            EventDifferentialPressure = reader.IsDBNull(48) ? null : reader.GetDecimal(48),
            EventStartedAt = reader.IsDBNull(49) ? null : reader.GetDateTime(49),
            EventClearedAt = reader.IsDBNull(50) ? null : reader.GetDateTime(50),
            NormalizedAt = reader.IsDBNull(51) ? null : reader.GetDateTime(51),
            ActiveEventExists = !reader.IsDBNull(52) && reader.GetBoolean(52),
            RequiresAcknowledgement = !reader.IsDBNull(53) && reader.GetBoolean(53),
            Acknowledged = !reader.IsDBNull(54) && reader.GetBoolean(54),
            ActiveEventDeviationNo = reader.IsDBNull(55) ? null : reader.GetString(55),
            ActiveEventInvestigationRef = reader.IsDBNull(56) ? null : reader.GetString(56),
            ActiveEventCapaRef = reader.IsDBNull(57) ? null : reader.GetString(57)
        };
    }
}