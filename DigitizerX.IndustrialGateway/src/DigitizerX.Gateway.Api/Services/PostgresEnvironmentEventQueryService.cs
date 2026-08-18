using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentEventQueryService : IEnvironmentEventQueryService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentEventQueryService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task<IReadOnlyList<EnvironmentEventQueryItem>> GetEventsAsync(
            string? roomId,
            string? sensorId,
            string? eventType,
            string? eventStatus,
            bool? isActive,
            bool? acknowledged,
            DateTime? from,
            DateTime? to
        )
        {
            var items = new List<EnvironmentEventQueryItem>();

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var sql = new StringBuilder(@"
                select
                    event_uid,
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    sensor_name,
                    event_type,
                    event_status,
                    alert_type,
                    alert_severity,
                    monitoring_state,
                    source,
                    temperature,
                    humidity,
                    actual_value,
                    actual_unit,
                    limit_value,
                    limit_unit,
                    deviation_percent,
                    message,
                    event_started_at,
                    event_ended_at,
                    event_cleared_at,
                    is_active,
                    requires_acknowledgement,
                    acknowledged,
                    acknowledged_by,
                    acknowledged_by_employee_id,
                    acknowledged_at,
                    acknowledgement_comment,
                    deviation_required,
                    deviation_flag,
                    deviation_no,
                    investigation_required,
                    investigation_ref,
                    capa_ref,
                    created_at,
                    updated_at
                from public.environment_event_log
                where 1 = 1
            ");

            await using var cmd = new NpgsqlCommand();
            cmd.Connection = conn;

            if(!string.IsNullOrWhiteSpace(roomId))
            {
                sql.Append(" and room_id = @room_id");
                cmd.Parameters.AddWithValue("room_id",roomId.Trim());
            }

            if(!string.IsNullOrWhiteSpace(sensorId))
            {
                sql.Append(" and sensor_id = @sensor_id");
                cmd.Parameters.AddWithValue("sensor_id",sensorId.Trim());
            }

            if(!string.IsNullOrWhiteSpace(eventType))
            {
                sql.Append(" and event_type = @event_type");
                cmd.Parameters.AddWithValue("event_type",eventType.Trim());
            }

            if(!string.IsNullOrWhiteSpace(eventStatus))
            {
                sql.Append(" and event_status = @event_status");
                cmd.Parameters.AddWithValue("event_status",eventStatus.Trim());
            }

            if(isActive.HasValue)
            {
                sql.Append(" and is_active = @is_active");
                cmd.Parameters.AddWithValue("is_active",isActive.Value);
            }

            if(acknowledged.HasValue)
            {
                sql.Append(" and acknowledged = @acknowledged");
                cmd.Parameters.AddWithValue("acknowledged",acknowledged.Value);
            }

            if(from.HasValue)
            {
                sql.Append(" and event_started_at >= @from");
                cmd.Parameters.AddWithValue("from",from.Value);
            }

            if(to.HasValue)
            {
                sql.Append(" and event_started_at <= @to");
                cmd.Parameters.AddWithValue("to",to.Value);
            }

            sql.Append(" order by event_started_at desc limit 500;");
            cmd.CommandText = sql.ToString();

            await using var reader = await cmd.ExecuteReaderAsync();

            while(await reader.ReadAsync())
            {
                items.Add(MapEvent(reader));
            }

            return items;
        }

        public async Task<EnvironmentEventQueryItem?> GetByEventUidAsync(Guid eventUid)
        {
            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                select
                    event_uid,
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    sensor_name,
                    event_type,
                    event_status,
                    alert_type,
                    alert_severity,
                    monitoring_state,
                    source,
                    temperature,
                    humidity,
                    actual_value,
                    actual_unit,
                    limit_value,
                    limit_unit,
                    deviation_percent,
                    message,
                    event_started_at,
                    event_ended_at,
                    event_cleared_at,
                    is_active,
                    requires_acknowledgement,
                    acknowledged,
                    acknowledged_by,
                    acknowledged_by_employee_id,
                    acknowledged_at,
                    acknowledgement_comment,
                    deviation_required,
                    deviation_flag,
                    deviation_no,
                    investigation_required,
                    investigation_ref,
                    capa_ref,
                    created_at,
                    updated_at
                from public.environment_event_log
                where event_uid = @event_uid
                limit 1;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("event_uid",eventUid);

            await using var reader = await cmd.ExecuteReaderAsync();

            if(!await reader.ReadAsync())
            {
                return null;
            }

            return MapEvent(reader);
        }

        private static EnvironmentEventQueryItem MapEvent(NpgsqlDataReader reader)
        {
            return new EnvironmentEventQueryItem
            {
                EventUid = reader.GetGuid(0),
                RoomUid = reader.IsDBNull(1) ? (Guid?)null : reader.GetGuid(1),
                RoomId = reader.IsDBNull(2) ? null : reader.GetString(2),
                RoomName = reader.IsDBNull(3) ? null : reader.GetString(3),
                SensorUid = reader.IsDBNull(4) ? (Guid?)null : reader.GetGuid(4),
                SensorId = reader.IsDBNull(5) ? null : reader.GetString(5),
                SensorName = reader.IsDBNull(6) ? null : reader.GetString(6),
                EventType = reader.IsDBNull(7) ? null : reader.GetString(7),
                EventStatus = reader.IsDBNull(8) ? null : reader.GetString(8),
                AlertType = reader.IsDBNull(9) ? null : reader.GetString(9),
                AlertSeverity = reader.IsDBNull(10) ? null : reader.GetString(10),
                MonitoringState = reader.IsDBNull(11) ? null : reader.GetString(11),
                Source = reader.IsDBNull(12) ? null : reader.GetString(12),
                Temperature = reader.IsDBNull(13) ? (decimal?)null : reader.GetDecimal(13),
                Humidity = reader.IsDBNull(14) ? (decimal?)null : reader.GetDecimal(14),
                ActualValue = reader.IsDBNull(15) ? (decimal?)null : reader.GetDecimal(15),
                ActualUnit = reader.IsDBNull(16) ? null : reader.GetString(16),
                LimitValue = reader.IsDBNull(17) ? (decimal?)null : reader.GetDecimal(17),
                LimitUnit = reader.IsDBNull(18) ? null : reader.GetString(18),
                DeviationPercent = reader.IsDBNull(19) ? (decimal?)null : reader.GetDecimal(19),
                Message = reader.IsDBNull(20) ? null : reader.GetString(20),
                EventStartedAt = reader.IsDBNull(21) ? (DateTime?)null : reader.GetDateTime(21),
                EventEndedAt = reader.IsDBNull(22) ? (DateTime?)null : reader.GetDateTime(22),
                EventClearedAt = reader.IsDBNull(23) ? (DateTime?)null : reader.GetDateTime(23),
                IsActive = !reader.IsDBNull(24) && reader.GetBoolean(24),
                RequiresAcknowledgement = !reader.IsDBNull(25) && reader.GetBoolean(25),
                Acknowledged = !reader.IsDBNull(26) && reader.GetBoolean(26),
                AcknowledgedBy = reader.IsDBNull(27) ? (Guid?)null : reader.GetGuid(27),
                AcknowledgedByEmployeeId = reader.IsDBNull(28) ? null : reader.GetString(28),
                AcknowledgedAt = reader.IsDBNull(29) ? (DateTime?)null : reader.GetDateTime(29),
                AcknowledgementComment = reader.IsDBNull(30) ? null : reader.GetString(30),
                DeviationRequired = !reader.IsDBNull(31) && reader.GetBoolean(31),
                DeviationFlag = !reader.IsDBNull(32) && reader.GetBoolean(32),
                DeviationNo = reader.IsDBNull(33) ? null : reader.GetString(33),
                InvestigationRequired = !reader.IsDBNull(34) && reader.GetBoolean(34),
                InvestigationRef = reader.IsDBNull(35) ? null : reader.GetString(35),
                CapaRef = reader.IsDBNull(36) ? null : reader.GetString(36),
                CreatedAt = reader.IsDBNull(37) ? (DateTime?)null : reader.GetDateTime(37),
                UpdatedAt = reader.IsDBNull(38) ? (DateTime?)null : reader.GetDateTime(38)
            };
        }
    }
}