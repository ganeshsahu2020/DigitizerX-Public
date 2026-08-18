using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentEventAcknowledgeService : IEnvironmentEventAcknowledgeService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentEventAcknowledgeService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task<EnvironmentEventAcknowledgeResult> AcknowledgeAsync(
            Guid eventUid,
            EnvironmentEventAcknowledgeRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            Guid? roomUid = null;
            string? roomId = null;
            string? roomName = null;
            Guid? sensorUid = null;
            string? sensorId = null;
            bool eventExists = false;
            bool alreadyAcknowledged = false;

            const string selectSql = @"
                select
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    acknowledged
                from public.environment_event_log
                where event_uid = @event_uid
                limit 1;";

            await using(var selectCmd = new NpgsqlCommand(selectSql,conn))
            {
                selectCmd.Parameters.AddWithValue("event_uid",eventUid);

                await using var reader = await selectCmd.ExecuteReaderAsync();

                if(await reader.ReadAsync())
                {
                    eventExists = true;
                    roomUid = reader.IsDBNull(0) ? (Guid?)null : reader.GetGuid(0);
                    roomId = reader.IsDBNull(1) ? null : reader.GetString(1);
                    roomName = reader.IsDBNull(2) ? null : reader.GetString(2);
                    sensorUid = reader.IsDBNull(3) ? (Guid?)null : reader.GetGuid(3);
                    sensorId = reader.IsDBNull(4) ? null : reader.GetString(4);
                    alreadyAcknowledged = !reader.IsDBNull(5) && reader.GetBoolean(5);
                }
            }

            if(!eventExists)
            {
                throw new InvalidOperationException("Event not found.");
            }

            if(alreadyAcknowledged)
            {
                throw new InvalidOperationException("Event is already acknowledged.");
            }

            var acknowledgedAt = DateTime.UtcNow;

            const string updateSql = @"
                update public.environment_event_log
                set
                    acknowledged = true,
                    acknowledged_by = @acknowledged_by,
                    acknowledged_by_employee_id = @acknowledged_by_employee_id,
                    acknowledged_at = @acknowledged_at,
                    acknowledgement_comment = @acknowledgement_comment,
                    updated_at = now()
                where event_uid = @event_uid;";

            await using(var updateCmd = new NpgsqlCommand(updateSql,conn))
            {
                updateCmd.Parameters.AddWithValue("event_uid",eventUid);
                updateCmd.Parameters.AddWithValue("acknowledged_by",(object?)request.AcknowledgedBy ?? DBNull.Value);
                updateCmd.Parameters.AddWithValue("acknowledged_by_employee_id",(object?)request.AcknowledgedByEmployeeId ?? DBNull.Value);
                updateCmd.Parameters.AddWithValue("acknowledged_at",acknowledgedAt);
                updateCmd.Parameters.AddWithValue("acknowledgement_comment",(object?)request.Comment ?? DBNull.Value);

                await updateCmd.ExecuteNonQueryAsync();
            }

            const string auditSql = @"
                insert into public.environment_monitor_audit(
                    action_type,
                    action_scope,
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    previous_value,
                    new_value,
                    reason,
                    comment,
                    performed_by,
                    performed_by_employee_id,
                    performed_by_name,
                    source_module,
                    source_screen,
                    source_system,
                    performed_at,
                    created_at
                )
                values(
                    'acknowledge_event',
                    'event',
                    @room_uid,
                    @room_id,
                    @room_name,
                    @sensor_uid,
                    @sensor_id,
                    CAST(@previous_value AS jsonb),
                    CAST(@new_value AS jsonb),
                    @reason,
                    @comment,
                    @performed_by,
                    @performed_by_employee_id,
                    @performed_by_name,
                    @source_module,
                    @source_screen,
                    @source_system,
                    @performed_at,
                    now()
                );";

            await using(var auditCmd = new NpgsqlCommand(auditSql,conn))
            {
                auditCmd.Parameters.AddWithValue("room_uid",(object?)roomUid ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("room_id",(object?)roomId ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("room_name",(object?)roomName ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("sensor_uid",(object?)sensorUid ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("sensor_id",(object?)sensorId ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("previous_value","{\"acknowledged\":false}");
                auditCmd.Parameters.AddWithValue("new_value",$@"{{""acknowledged"":true,""acknowledged_at"":""{acknowledgedAt:O}""}}");
                auditCmd.Parameters.AddWithValue("reason","Event acknowledged by user");
                auditCmd.Parameters.AddWithValue("comment",(object?)request.Comment ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("performed_by",(object?)request.AcknowledgedBy ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("performed_by_employee_id",(object?)request.AcknowledgedByEmployeeId ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("performed_by_name",(object?)request.AcknowledgedByName ?? DBNull.Value);
                auditCmd.Parameters.AddWithValue("source_module",(object?)request.SourceModule ?? "EnvironmentEventLogbook");
                auditCmd.Parameters.AddWithValue("source_screen",(object?)request.SourceScreen ?? "Environment Event Logbook");
                auditCmd.Parameters.AddWithValue("source_system",(object?)request.SourceSystem ?? "DigitizerX UI");
                auditCmd.Parameters.AddWithValue("performed_at",acknowledgedAt);

                await auditCmd.ExecuteNonQueryAsync();
            }

            return new EnvironmentEventAcknowledgeResult
            {
                EventUid = eventUid,
                Acknowledged = true,
                AcknowledgedBy = request.AcknowledgedBy,
                AcknowledgedByEmployeeId = request.AcknowledgedByEmployeeId,
                AcknowledgedByName = request.AcknowledgedByName,
                AcknowledgedAt = acknowledgedAt,
                Comment = request.Comment
            };
        }
    }
}