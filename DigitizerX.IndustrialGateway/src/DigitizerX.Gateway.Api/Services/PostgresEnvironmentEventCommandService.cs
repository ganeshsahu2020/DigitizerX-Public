using System;
using System.Globalization;
using System.Text;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentEventCommandService : IEnvironmentEventCommandService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentEventCommandService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task<EnvironmentEventInvestigateResult> InvestigateAsync(
            Guid eventUid,
            EnvironmentEventInvestigateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            await using var tx = await conn.BeginTransactionAsync();

            try
            {
                var existingEvent = await GetEventAsync(conn,tx,eventUid);

                if(existingEvent == null)
                {
                    throw new InvalidOperationException($"Environment event not found for EventUid '{eventUid}'.");
                }

                var comment = Normalize(request.Comment);
                var assignedToEmployeeId = Normalize(request.AssignedToEmployeeId);
                var assignedToName = Normalize(request.AssignedToName);
                var impactAssessment = Normalize(request.ImpactAssessment);
                var initialContainmentAction = Normalize(request.InitialContainmentAction);

                var resolvedAcknowledgedAt = existingEvent.AcknowledgedAt ?? DateTime.UtcNow;
                var resolvedAcknowledgedBy = existingEvent.AcknowledgedBy ?? request.PerformedBy;
                var resolvedAcknowledgedByEmployeeId = existingEvent.AcknowledgedByEmployeeId ?? Normalize(request.PerformedByEmployeeId);

                var deviation = await GetExistingDeviationAsync(conn,tx,existingEvent);

                Guid deviationUid;
                string deviationNo;
                string investigationRef;
                string capaRef;

                if(deviation != null)
                {
                    deviationUid = deviation.Id;
                    deviationNo = deviation.DeviationNo;
                    investigationRef = deviation.InvestigationRef;
                    capaRef = deviation.CapaRef;

                    await UpdateDeviationAsync(
                        conn,
                        tx,
                        deviationUid,
                        request,
                        comment,
                        impactAssessment,
                        initialContainmentAction
                    );
                }
                else
                {
                    await AcquireNumberingLockAsync(conn,tx);

                    deviationNo = existingEvent.DeviationNo ?? await GenerateDocumentNumberAsync(conn,tx,"DEV");
                    investigationRef = existingEvent.InvestigationRef ?? await GenerateDocumentNumberAsync(conn,tx,"INV");
                    capaRef = existingEvent.CapaRef ?? await GenerateDocumentNumberAsync(conn,tx,"CAPA");

                    deviationUid = await InsertDeviationAsync(
                        conn,
                        tx,
                        existingEvent,
                        request,
                        deviationNo,
                        investigationRef,
                        capaRef,
                        comment,
                        impactAssessment,
                        initialContainmentAction,
                        resolvedAcknowledgedAt,
                        resolvedAcknowledgedBy,
                        resolvedAcknowledgedByEmployeeId
                    );
                }

                await UpdateEventAsync(
                    conn,
                    tx,
                    existingEvent,
                    deviationUid,
                    deviationNo,
                    investigationRef,
                    capaRef,
                    resolvedAcknowledgedAt,
                    resolvedAcknowledgedBy,
                    resolvedAcknowledgedByEmployeeId
                );

                await InsertAuditAsync(
                    conn,
                    tx,
                    existingEvent,
                    request,
                    comment,
                    deviationUid,
                    deviationNo,
                    investigationRef,
                    capaRef
                );

                await tx.CommitAsync();

                return new EnvironmentEventInvestigateResult
                {
                    EventUid = eventUid,
                    DeviationUid = deviationUid,
                    RoomId = existingEvent.RoomId,
                    SensorId = existingEvent.SensorId,
                    DeviationNo = deviationNo,
                    InvestigationRef = investigationRef,
                    CapaRef = capaRef,
                    WorkflowStatus = "Under Investigation",
                    InvestigationRequired = true,
                    UpdatedAt = DateTime.UtcNow
                };
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }

        private static async Task AcquireNumberingLockAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx
        )
        {
            const string sql = @"select pg_advisory_xact_lock(hashtext('environment_deviation_numbering'));";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            await cmd.ExecuteNonQueryAsync();
        }

        private static async Task<string> GenerateDocumentNumberAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            string prefix
        )
        {
            var year = DateTime.UtcNow.Year;
            var likePattern = $"{prefix}-{year}-%";

            const string sql = @"
                select coalesce(
                    max(
                        cast(right(deviation_no,4) as integer)
                    ),
                    0
                )
                from public.environment_deviations
                where deviation_no like @like_pattern;";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            cmd.Parameters.AddWithValue("like_pattern",likePattern);

            var result = await cmd.ExecuteScalarAsync();
            var lastNumber = result == null || result == DBNull.Value
                ? 0
                : Convert.ToInt32(result,CultureInfo.InvariantCulture);

            var nextNumber = lastNumber + 1;
            return $"{prefix}-{year}-{nextNumber:0000}";
        }

        private static async Task<DeviationRow?> GetExistingDeviationAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            EventRow existingEvent
        )
        {
            if(existingEvent.DeviationUid.HasValue)
            {
                const string byIdSql = @"
                    select
                        id,
                        deviation_no,
                        investigation_ref,
                        capa_ref
                    from public.environment_deviations
                    where id = @id
                    limit 1;";

                await using var byIdCmd = new NpgsqlCommand(byIdSql,conn,tx);
                byIdCmd.Parameters.AddWithValue("id",existingEvent.DeviationUid.Value);

                await using var reader = await byIdCmd.ExecuteReaderAsync();

                if(await reader.ReadAsync())
                {
                    return new DeviationRow
                    {
                        Id = reader.GetGuid(0),
                        DeviationNo = reader.IsDBNull(1) ? string.Empty : reader.GetString(1),
                        InvestigationRef = reader.IsDBNull(2) ? string.Empty : reader.GetString(2),
                        CapaRef = reader.IsDBNull(3) ? string.Empty : reader.GetString(3)
                    };
                }
            }

            const string byEventUidSql = @"
                select
                    id,
                    deviation_no,
                    investigation_ref,
                    capa_ref
                from public.environment_deviations
                where event_uid = @event_uid
                limit 1;";

            await using var byEventUidCmd = new NpgsqlCommand(byEventUidSql,conn,tx);
            byEventUidCmd.Parameters.AddWithValue("event_uid",existingEvent.EventUid);

            await using var eventReader = await byEventUidCmd.ExecuteReaderAsync();

            if(await eventReader.ReadAsync())
            {
                return new DeviationRow
                {
                    Id = eventReader.GetGuid(0),
                    DeviationNo = eventReader.IsDBNull(1) ? string.Empty : eventReader.GetString(1),
                    InvestigationRef = eventReader.IsDBNull(2) ? string.Empty : eventReader.GetString(2),
                    CapaRef = eventReader.IsDBNull(3) ? string.Empty : eventReader.GetString(3)
                };
            }

            return null;
        }

        private static async Task<Guid> InsertDeviationAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            EventRow existingEvent,
            EnvironmentEventInvestigateRequest request,
            string deviationNo,
            string investigationRef,
            string capaRef,
            string? comment,
            string? impactAssessment,
            string? initialContainmentAction,
            DateTime resolvedAcknowledgedAt,
            Guid? resolvedAcknowledgedBy,
            string? resolvedAcknowledgedByEmployeeId
        )
        {
            if(existingEvent.RoomUid == null)
            {
                throw new InvalidOperationException("Event is missing RoomUid and cannot open a deviation.");
            }

            if(existingEvent.SensorUid == null)
            {
                throw new InvalidOperationException("Event is missing SensorUid and cannot open a deviation.");
            }

            var deviationUid = Guid.NewGuid();
            var severity = MapDeviationSeverity(existingEvent.AlertSeverity);
            var deviationType = ResolveDeviationType(existingEvent);
            var summary = BuildInvestigationSummary(comment,initialContainmentAction);
            var limitSnapshotJson = BuildLimitSnapshotJson(existingEvent);

            const string sql = @"
                insert into public.environment_deviations(
                    id,
                    deviation_no,
                    room_uid,
                    sensor_uid,
                    opened_at,
                    deviation_type,
                    severity,
                    current_status,
                    detected_temperature,
                    detected_humidity,
                    limit_snapshot,
                    investigation_summary,
                    capa_required,
                    training_required,
                    event_uid,
                    acknowledged_at,
                    acknowledged_by,
                    acknowledged_by_employee_id,
                    investigation_ref,
                    capa_ref,
                    opened_by,
                    opened_by_employee_id,
                    opened_by_name,
                    qa_owner,
                    qa_owner_employee_id,
                    qa_owner_name,
                    assigned_department,
                    target_closure_date,
                    impact_assessment
                )
                values(
                    @id,
                    @deviation_no,
                    @room_uid,
                    @sensor_uid,
                    now(),
                    @deviation_type,
                    @severity,
                    'Under Investigation',
                    @detected_temperature,
                    @detected_humidity,
                    CAST(@limit_snapshot AS jsonb),
                    @investigation_summary,
                    true,
                    false,
                    @event_uid,
                    @acknowledged_at,
                    @acknowledged_by,
                    @acknowledged_by_employee_id,
                    @investigation_ref,
                    @capa_ref,
                    @opened_by,
                    @opened_by_employee_id,
                    @opened_by_name,
                    @qa_owner,
                    @qa_owner_employee_id,
                    @qa_owner_name,
                    @assigned_department,
                    @target_closure_date,
                    @impact_assessment
                );";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            cmd.Parameters.AddWithValue("id",deviationUid);
            cmd.Parameters.AddWithValue("deviation_no",deviationNo);
            cmd.Parameters.AddWithValue("room_uid",existingEvent.RoomUid.Value);
            cmd.Parameters.AddWithValue("sensor_uid",existingEvent.SensorUid.Value);
            cmd.Parameters.AddWithValue("deviation_type",deviationType);
            cmd.Parameters.AddWithValue("severity",severity);
            cmd.Parameters.AddWithValue("detected_temperature",(object?)existingEvent.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("detected_humidity",(object?)existingEvent.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_snapshot",limitSnapshotJson);
            cmd.Parameters.AddWithValue("investigation_summary",(object?)summary ?? DBNull.Value);
            cmd.Parameters.AddWithValue("event_uid",existingEvent.EventUid);
            cmd.Parameters.AddWithValue("acknowledged_at",resolvedAcknowledgedAt);
            cmd.Parameters.AddWithValue("acknowledged_by",(object?)resolvedAcknowledgedBy ?? DBNull.Value);
            cmd.Parameters.AddWithValue("acknowledged_by_employee_id",(object?)resolvedAcknowledgedByEmployeeId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("investigation_ref",investigationRef);
            cmd.Parameters.AddWithValue("capa_ref",capaRef);
            cmd.Parameters.AddWithValue("opened_by",(object?)request.PerformedBy ?? DBNull.Value);
            cmd.Parameters.AddWithValue("opened_by_employee_id",(object?)Normalize(request.PerformedByEmployeeId) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("opened_by_name",(object?)Normalize(request.PerformedByName) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner",(object?)request.AssignedTo ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner_employee_id",(object?)Normalize(request.AssignedToEmployeeId) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner_name",(object?)Normalize(request.AssignedToName) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("assigned_department",(object?)Normalize(request.AssignedDepartment) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("target_closure_date",(object?)request.TargetClosureDate ?? DBNull.Value);
            cmd.Parameters.AddWithValue("impact_assessment",(object?)impactAssessment ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();

            if(existingEvent.EventLogId.HasValue)
            {
                const string linkSql = @"
                    update public.environment_deviations
                    set event_log_id = @event_log_id
                    where id = @id;";

                await using var linkCmd = new NpgsqlCommand(linkSql,conn,tx);
                linkCmd.Parameters.AddWithValue("id",deviationUid);
                linkCmd.Parameters.AddWithValue("event_log_id",existingEvent.EventLogId.Value);
                await linkCmd.ExecuteNonQueryAsync();
            }

            return deviationUid;
        }

        private static async Task UpdateDeviationAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            Guid deviationUid,
            EnvironmentEventInvestigateRequest request,
            string? comment,
            string? impactAssessment,
            string? initialContainmentAction
        )
        {
            var summary = BuildInvestigationSummary(comment,initialContainmentAction);

            const string sql = @"
                update public.environment_deviations
                set
                    current_status = 'Under Investigation',
                    investigation_summary = coalesce(@investigation_summary, investigation_summary),
                    impact_assessment = coalesce(@impact_assessment, impact_assessment),
                    qa_owner = coalesce(@qa_owner, qa_owner),
                    qa_owner_employee_id = coalesce(@qa_owner_employee_id, qa_owner_employee_id),
                    qa_owner_name = coalesce(@qa_owner_name, qa_owner_name),
                    assigned_department = coalesce(@assigned_department, assigned_department),
                    target_closure_date = coalesce(@target_closure_date, target_closure_date)
                where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            cmd.Parameters.AddWithValue("id",deviationUid);
            cmd.Parameters.AddWithValue("investigation_summary",(object?)summary ?? DBNull.Value);
            cmd.Parameters.AddWithValue("impact_assessment",(object?)impactAssessment ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner",(object?)request.AssignedTo ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner_employee_id",(object?)Normalize(request.AssignedToEmployeeId) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("qa_owner_name",(object?)Normalize(request.AssignedToName) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("assigned_department",(object?)Normalize(request.AssignedDepartment) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("target_closure_date",(object?)request.TargetClosureDate ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }

        private static async Task UpdateEventAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            EventRow existingEvent,
            Guid deviationUid,
            string deviationNo,
            string investigationRef,
            string capaRef,
            DateTime resolvedAcknowledgedAt,
            Guid? resolvedAcknowledgedBy,
            string? resolvedAcknowledgedByEmployeeId
        )
        {
            const string sql = @"
                update public.environment_event_log
                set
                    deviation_uid = @deviation_uid,
                    deviation_no = @deviation_no,
                    investigation_ref = @investigation_ref,
                    capa_ref = @capa_ref,
                    deviation_required = true,
                    investigation_required = true,
                    acknowledged = true,
                    acknowledged_at = coalesce(acknowledged_at,@acknowledged_at),
                    acknowledged_by = coalesce(acknowledged_by,@acknowledged_by),
                    acknowledged_by_employee_id = coalesce(acknowledged_by_employee_id,@acknowledged_by_employee_id),
                    workflow_status = 'Under Investigation',
                    updated_at = now()
                where event_uid = @event_uid;";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            cmd.Parameters.AddWithValue("event_uid",existingEvent.EventUid);
            cmd.Parameters.AddWithValue("deviation_uid",deviationUid);
            cmd.Parameters.AddWithValue("deviation_no",deviationNo);
            cmd.Parameters.AddWithValue("investigation_ref",investigationRef);
            cmd.Parameters.AddWithValue("capa_ref",capaRef);
            cmd.Parameters.AddWithValue("acknowledged_at",resolvedAcknowledgedAt);
            cmd.Parameters.AddWithValue("acknowledged_by",(object?)resolvedAcknowledgedBy ?? DBNull.Value);
            cmd.Parameters.AddWithValue("acknowledged_by_employee_id",(object?)resolvedAcknowledgedByEmployeeId ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }

        private static async Task InsertAuditAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            EventRow existingEvent,
            EnvironmentEventInvestigateRequest request,
            string? comment,
            Guid deviationUid,
            string deviationNo,
            string investigationRef,
            string capaRef
        )
        {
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
                    @action_type,
                    @action_scope,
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
                    now(),
                    now()
                );";

            var previousValueJson =
                $$"""
                {
                  "deviation_uid": {{ToJsonValue(existingEvent.DeviationUid?.ToString())}},
                  "deviation_no": {{ToJsonValue(existingEvent.DeviationNo)}},
                  "investigation_ref": {{ToJsonValue(existingEvent.InvestigationRef)}},
                  "capa_ref": {{ToJsonValue(existingEvent.CapaRef)}},
                  "workflow_status": {{ToJsonValue(existingEvent.WorkflowStatus)}},
                  "investigation_required": {{existingEvent.InvestigationRequired.ToString().ToLowerInvariant()}}
                }
                """;

            var newValueJson =
                $$"""
                {
                  "deviation_uid": {{ToJsonValue(deviationUid.ToString())}},
                  "deviation_no": {{ToJsonValue(deviationNo)}},
                  "investigation_ref": {{ToJsonValue(investigationRef)}},
                  "capa_ref": {{ToJsonValue(capaRef)}},
                  "workflow_status": "Under Investigation",
                  "investigation_required": true
                }
                """;

            await using var auditCmd = new NpgsqlCommand(auditSql,conn,tx);
            auditCmd.Parameters.AddWithValue("action_type","investigate_event");
            auditCmd.Parameters.AddWithValue("action_scope","event");
            auditCmd.Parameters.AddWithValue("room_uid",(object?)existingEvent.RoomUid ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("room_id",(object?)existingEvent.RoomId ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("room_name",(object?)existingEvent.RoomName ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("sensor_uid",(object?)existingEvent.SensorUid ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("sensor_id",(object?)existingEvent.SensorId ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("previous_value",previousValueJson);
            auditCmd.Parameters.AddWithValue("new_value",newValueJson);
            auditCmd.Parameters.AddWithValue("reason","Formal deviation investigation opened");
            auditCmd.Parameters.AddWithValue("comment",(object?)comment ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("performed_by",(object?)request.PerformedBy ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("performed_by_employee_id",(object?)Normalize(request.PerformedByEmployeeId) ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("performed_by_name",(object?)Normalize(request.PerformedByName) ?? DBNull.Value);
            auditCmd.Parameters.AddWithValue("source_module",(object?)Normalize(request.SourceModule) ?? "EnvironmentEventLogbook");
            auditCmd.Parameters.AddWithValue("source_screen",(object?)Normalize(request.SourceScreen) ?? "Environment Event Logbook");
            auditCmd.Parameters.AddWithValue("source_system",(object?)Normalize(request.SourceSystem) ?? "DigitizerX UI");

            await auditCmd.ExecuteNonQueryAsync();
        }

        private static string MapDeviationSeverity(string? alertSeverity)
        {
            var safe = Normalize(alertSeverity)?.ToLowerInvariant();

            if(safe == "critical") return "Critical";
            if(safe == "high") return "Critical";
            if(safe == "warning") return "Major";
            return "Major";
        }

        private static string ResolveDeviationType(EventRow existingEvent)
        {
            var parameter = Normalize(existingEvent.ParameterName);
            if(!string.IsNullOrWhiteSpace(parameter))
            {
                return parameter!;
            }

            var alertType = Normalize(existingEvent.AlertType);
            if(!string.IsNullOrWhiteSpace(alertType))
            {
                return alertType!;
            }

            return "environment";
        }

        private static string BuildInvestigationSummary(
            string? comment,
            string? initialContainmentAction
        )
        {
            if(string.IsNullOrWhiteSpace(comment) && string.IsNullOrWhiteSpace(initialContainmentAction))
            {
                return string.Empty;
            }

            var sb = new StringBuilder();

            if(!string.IsNullOrWhiteSpace(comment))
            {
                sb.Append("Opening Comment: ");
                sb.Append(comment.Trim());
            }

            if(!string.IsNullOrWhiteSpace(initialContainmentAction))
            {
                if(sb.Length > 0) sb.Append(" | ");
                sb.Append("Initial Containment Action: ");
                sb.Append(initialContainmentAction.Trim());
            }

            return sb.ToString();
        }

        private static string BuildLimitSnapshotJson(EventRow existingEvent)
        {
            return $$"""
            {
              "alert_type": {{ToJsonValue(existingEvent.AlertType)}},
              "alert_severity": {{ToJsonValue(existingEvent.AlertSeverity)}},
              "actual_value": {{ToJsonNumber(existingEvent.ActualValue)}},
              "actual_unit": {{ToJsonValue(existingEvent.ActualUnit)}},
              "limit_value": {{ToJsonNumber(existingEvent.LimitValue)}},
              "limit_unit": {{ToJsonValue(existingEvent.LimitUnit)}},
              "temperature": {{ToJsonNumber(existingEvent.Temperature)}},
              "humidity": {{ToJsonNumber(existingEvent.Humidity)}},
              "differential_pressure": {{ToJsonNumber(existingEvent.DifferentialPressure)}}
            }
            """;
        }

        private static string? Normalize(string? value)
        {
            if(string.IsNullOrWhiteSpace(value))
            {
                return null;
            }

            return value.Trim();
        }

        private static string ToJsonValue(string? value)
        {
            if(string.IsNullOrWhiteSpace(value))
            {
                return "null";
            }

            return $"\"{value.Replace("\\","\\\\").Replace("\"","\\\"")}\"";
        }

        private static string ToJsonNumber(decimal? value)
        {
            if(value == null)
            {
                return "null";
            }

            return value.Value.ToString(CultureInfo.InvariantCulture);
        }

        private static async Task<EventRow?> GetEventAsync(
            NpgsqlConnection conn,
            NpgsqlTransaction tx,
            Guid eventUid
        )
        {
            const string sql = @"
                select
                    id,
                    event_uid,
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    deviation_uid,
                    deviation_no,
                    investigation_ref,
                    capa_ref,
                    investigation_required,
                    workflow_status,
                    alert_type,
                    alert_severity,
                    parameter_name,
                    temperature,
                    humidity,
                    differential_pressure,
                    actual_value,
                    actual_unit,
                    limit_value,
                    limit_unit,
                    acknowledged_at,
                    acknowledged_by,
                    acknowledged_by_employee_id
                from public.environment_event_log
                where event_uid = @event_uid
                limit 1;";

            await using var cmd = new NpgsqlCommand(sql,conn,tx);
            cmd.Parameters.AddWithValue("event_uid",eventUid);

            await using var reader = await cmd.ExecuteReaderAsync();

            if(!await reader.ReadAsync())
            {
                return null;
            }

            return new EventRow
            {
                EventLogId = reader.IsDBNull(0) ? (long?)null : reader.GetInt64(0),
                EventUid = reader.GetGuid(1),
                RoomUid = reader.IsDBNull(2) ? (Guid?)null : reader.GetGuid(2),
                RoomId = reader.IsDBNull(3) ? null : reader.GetString(3),
                RoomName = reader.IsDBNull(4) ? null : reader.GetString(4),
                SensorUid = reader.IsDBNull(5) ? (Guid?)null : reader.GetGuid(5),
                SensorId = reader.IsDBNull(6) ? null : reader.GetString(6),
                DeviationUid = reader.IsDBNull(7) ? (Guid?)null : reader.GetGuid(7),
                DeviationNo = reader.IsDBNull(8) ? null : reader.GetString(8),
                InvestigationRef = reader.IsDBNull(9) ? null : reader.GetString(9),
                CapaRef = reader.IsDBNull(10) ? null : reader.GetString(10),
                InvestigationRequired = !reader.IsDBNull(11) && reader.GetBoolean(11),
                WorkflowStatus = reader.IsDBNull(12) ? null : reader.GetString(12),
                AlertType = reader.IsDBNull(13) ? null : reader.GetString(13),
                AlertSeverity = reader.IsDBNull(14) ? null : reader.GetString(14),
                ParameterName = reader.IsDBNull(15) ? null : reader.GetString(15),
                Temperature = reader.IsDBNull(16) ? (decimal?)null : reader.GetDecimal(16),
                Humidity = reader.IsDBNull(17) ? (decimal?)null : reader.GetDecimal(17),
                DifferentialPressure = reader.IsDBNull(18) ? (decimal?)null : reader.GetDecimal(18),
                ActualValue = reader.IsDBNull(19) ? (decimal?)null : reader.GetDecimal(19),
                ActualUnit = reader.IsDBNull(20) ? null : reader.GetString(20),
                LimitValue = reader.IsDBNull(21) ? (decimal?)null : reader.GetDecimal(21),
                LimitUnit = reader.IsDBNull(22) ? null : reader.GetString(22),
                AcknowledgedAt = reader.IsDBNull(23) ? (DateTime?)null : reader.GetDateTime(23),
                AcknowledgedBy = reader.IsDBNull(24) ? (Guid?)null : reader.GetGuid(24),
                AcknowledgedByEmployeeId = reader.IsDBNull(25) ? null : reader.GetString(25)
            };
        }

        private sealed class EventRow
        {
            public long? EventLogId { get; set; }
            public Guid EventUid { get; set; }
            public Guid? RoomUid { get; set; }
            public string? RoomId { get; set; }
            public string? RoomName { get; set; }
            public Guid? SensorUid { get; set; }
            public string? SensorId { get; set; }
            public Guid? DeviationUid { get; set; }
            public string? DeviationNo { get; set; }
            public string? InvestigationRef { get; set; }
            public string? CapaRef { get; set; }
            public bool InvestigationRequired { get; set; }
            public string? WorkflowStatus { get; set; }
            public string? AlertType { get; set; }
            public string? AlertSeverity { get; set; }
            public string? ParameterName { get; set; }
            public decimal? Temperature { get; set; }
            public decimal? Humidity { get; set; }
            public decimal? DifferentialPressure { get; set; }
            public decimal? ActualValue { get; set; }
            public string? ActualUnit { get; set; }
            public decimal? LimitValue { get; set; }
            public string? LimitUnit { get; set; }
            public DateTime? AcknowledgedAt { get; set; }
            public Guid? AcknowledgedBy { get; set; }
            public string? AcknowledgedByEmployeeId { get; set; }
        }

        private sealed class DeviationRow
        {
            public Guid Id { get; set; }
            public string DeviationNo { get; set; } = string.Empty;
            public string InvestigationRef { get; set; } = string.Empty;
            public string CapaRef { get; set; } = string.Empty;
        }
    }
}