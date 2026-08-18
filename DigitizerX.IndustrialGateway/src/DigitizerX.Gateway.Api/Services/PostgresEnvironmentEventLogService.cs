using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentEventLogService : IEnvironmentEventLogService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentEventLogService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task ProcessReadingTransitionAsync(EnvironmentEventTransitionRequest request)
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var previousActive = await GetActiveEventAsync(conn,request.SensorUid);
            var currentStatus = NormalizeStatus(request.EvaluatedStatus);

            if(previousActive == null)
            {
                if(currentStatus == "warning" || currentStatus == "alert")
                {
                    var eventLogId = await InsertNewEventAsync(conn,request,currentStatus);

                    if(request.DeviationFlag || IsDeviationEventType(request.EventType,currentStatus))
                    {
                        await EnsureDeviationCreatedAndLinkedAsync(conn,eventLogId,request);
                    }
                }

                return;
            }

            if(currentStatus == "normal")
            {
                var normalizationRequest = request;

                if(IsDpDrivenEvent(previousActive.AlertType))
                {
                    var normalizedDpLimitValue = ResolveNormalizedDpLimitValue(
                        previousActive.LimitValue,
                        request.DifferentialPressure
                    );

                    normalizationRequest = new EnvironmentEventTransitionRequest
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
                        EventType = request.EventType,
                        EventStatus = request.EventStatus,
                        AlertType = request.AlertType,
                        AlertSeverity = request.AlertSeverity,
                        ActualValue = request.DifferentialPressure,
                        ActualUnit = !string.IsNullOrWhiteSpace(previousActive.ActualUnit)
                            ? previousActive.ActualUnit
                            : "Pa",
                        LimitValue = normalizedDpLimitValue,
                        LimitUnit = !string.IsNullOrWhiteSpace(previousActive.LimitUnit)
                            ? previousActive.LimitUnit
                            : "Pa",
                        DeviationPercent = ResolveDeviationPercent(
                            request.DifferentialPressure,
                            normalizedDpLimitValue
                        ),
                        Source = request.Source,
                        EvaluatedStatus = request.EvaluatedStatus,
                        DeviationFlag = request.DeviationFlag,
                        ReadingTime = request.ReadingTime
                    };
                }

                await NormalizeExistingEventAsync(conn,previousActive.Id,normalizationRequest);
                return;
            }

            var targetStatus = currentStatus;
            var previousStatus = NormalizeStatus(previousActive.EventStatus);

            if(previousStatus == targetStatus)
            {
                if(targetStatus == "alert" && request.DeviationFlag && !previousActive.DeviationFlag)
                {
                    await UpgradeExistingEventToDeviationAsync(conn,previousActive.Id,request);
                }
                else
                {
                    await RefreshExistingActiveEventAsync(conn,previousActive.Id,request,targetStatus);
                }

                return;
            }

            if(previousStatus == "warning" && targetStatus == "alert")
            {
                await EscalateExistingEventAsync(conn,previousActive.Id,request);
                return;
            }

            if(previousStatus == "alert" && targetStatus == "warning")
            {
                await RefreshExistingActiveEventAsync(conn,previousActive.Id,request,targetStatus);
                return;
            }

            await RefreshExistingActiveEventAsync(conn,previousActive.Id,request,targetStatus);
        }

        private async Task<ActiveEventRow?> GetActiveEventAsync(NpgsqlConnection conn,Guid sensorUid)
        {
            const string sql = @"
                select
                    id,
                    event_status,
                    deviation_flag,
                    alert_type,
                    actual_unit,
                    limit_unit,
                    limit_value,
                    acknowledged,
                    acknowledged_at,
                    acknowledged_by,
                    acknowledged_by_employee_id,
                    acknowledgement_comment
                from public.environment_event_log
                where sensor_uid = @sensor_uid
                  and is_active = true
                order by event_started_at desc
                limit 1;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("sensor_uid",sensorUid);

            await using var reader = await cmd.ExecuteReaderAsync();

            if(!await reader.ReadAsync())
            {
                return null;
            }

            return new ActiveEventRow
            {
                Id = reader.GetInt64(0),
                EventStatus = reader.IsDBNull(1) ? "normal" : NormalizeStatus(reader.GetString(1)),
                DeviationFlag = !reader.IsDBNull(2) && reader.GetBoolean(2),
                AlertType = reader.IsDBNull(3) ? null : reader.GetString(3),
                ActualUnit = reader.IsDBNull(4) ? null : reader.GetString(4),
                LimitUnit = reader.IsDBNull(5) ? null : reader.GetString(5),
                LimitValue = reader.IsDBNull(6) ? (decimal?)null : reader.GetDecimal(6),
                Acknowledged = !reader.IsDBNull(7) && reader.GetBoolean(7),
                AcknowledgedAt = reader.IsDBNull(8) ? (DateTime?)null : reader.GetDateTime(8),
                AcknowledgedBy = reader.IsDBNull(9) ? (Guid?)null : reader.GetGuid(9),
                AcknowledgedByEmployeeId = reader.IsDBNull(10) ? null : reader.GetString(10),
                AcknowledgementComment = reader.IsDBNull(11) ? null : reader.GetString(11)
            };
        }

        private async Task<long> InsertNewEventAsync(
            NpgsqlConnection conn,
            EnvironmentEventTransitionRequest request,
            string normalizedStatus
        )
        {
            var eventType = !string.IsNullOrWhiteSpace(request.EventType)
                ? request.EventType!
                : GetEventType(normalizedStatus,request.DeviationFlag);

            var eventStatus = !string.IsNullOrWhiteSpace(request.EventStatus)
                ? request.EventStatus!
                : normalizedStatus == "alert"
                    ? "alert"
                    : normalizedStatus == "warning"
                        ? "warning"
                        : "normal";

            var workflowStatus = request.DeviationFlag
                ? "Open"
                : normalizedStatus == "alert" || normalizedStatus == "warning"
                    ? "Open"
                    : "Normalized";

            var alertType = !string.IsNullOrWhiteSpace(request.AlertType)
                ? request.AlertType!
                : request.DeviationFlag
                    ? "deviation"
                    : "limit_excursion";

            var alertSeverity = !string.IsNullOrWhiteSpace(request.AlertSeverity)
                ? request.AlertSeverity!
                : normalizedStatus == "alert"
                    ? "high"
                    : normalizedStatus == "warning"
                        ? "warning"
                        : "normal";

            var monitoringState = normalizedStatus == "normal" ? "normal" : "active";
            var requiresAcknowledgement = normalizedStatus == "warning" || normalizedStatus == "alert";
            var deviationRequired = request.DeviationFlag || normalizedStatus == "alert";
            var investigationRequired = request.DeviationFlag;

            var message = BuildMessage(request,normalizedStatus);

            const string sql = @"
                insert into public.environment_event_log(
                    room_uid,
                    room_id,
                    room_name,
                    sensor_uid,
                    sensor_id,
                    sensor_name,
                    event_type,
                    event_status,
                    workflow_status,
                    alert_type,
                    alert_severity,
                    monitoring_state,
                    source,
                    temperature,
                    humidity,
                    differential_pressure,
                    actual_value,
                    actual_unit,
                    limit_value,
                    limit_unit,
                    deviation_percent,
                    message,
                    event_started_at,
                    first_detected_at,
                    last_observed_at,
                    occurrence_count,
                    is_active,
                    requires_acknowledgement,
                    acknowledged,
                    deviation_required,
                    deviation_flag,
                    investigation_required,
                    created_at,
                    updated_at
                )
                values(
                    @room_uid,
                    @room_id,
                    @room_name,
                    @sensor_uid,
                    @sensor_id,
                    @sensor_name,
                    @event_type,
                    @event_status,
                    @workflow_status,
                    @alert_type,
                    @alert_severity,
                    @monitoring_state,
                    @source,
                    @temperature,
                    @humidity,
                    @differential_pressure,
                    @actual_value,
                    @actual_unit,
                    @limit_value,
                    @limit_unit,
                    @deviation_percent,
                    @message,
                    @event_started_at,
                    @first_detected_at,
                    @last_observed_at,
                    1,
                    true,
                    @requires_acknowledgement,
                    false,
                    @deviation_required,
                    @deviation_flag,
                    @investigation_required,
                    now(),
                    now()
                )
                returning id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("room_uid",request.RoomUid);
            cmd.Parameters.AddWithValue("room_id",(object?)request.RoomId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("room_name",(object?)request.RoomName ?? DBNull.Value);
            cmd.Parameters.AddWithValue("sensor_uid",request.SensorUid);
            cmd.Parameters.AddWithValue("sensor_id",(object?)request.SensorId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("sensor_name",(object?)request.SensorName ?? DBNull.Value);
            cmd.Parameters.AddWithValue("event_type",eventType);
            cmd.Parameters.AddWithValue("event_status",eventStatus);
            cmd.Parameters.AddWithValue("workflow_status",workflowStatus);
            cmd.Parameters.AddWithValue("alert_type",alertType);
            cmd.Parameters.AddWithValue("alert_severity",alertSeverity);
            cmd.Parameters.AddWithValue("monitoring_state",monitoringState);
            cmd.Parameters.AddWithValue("source",(object?)request.Source ?? "gateway");
            cmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_value",(object?)request.ActualValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_unit",(object?)request.ActualUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_value",(object?)request.LimitValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_unit",(object?)request.LimitUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("deviation_percent",(object?)request.DeviationPercent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("message",message);
            cmd.Parameters.AddWithValue("event_started_at",request.ReadingTime);
            cmd.Parameters.AddWithValue("first_detected_at",request.ReadingTime);
            cmd.Parameters.AddWithValue("last_observed_at",request.ReadingTime);
            cmd.Parameters.AddWithValue("requires_acknowledgement",requiresAcknowledgement);
            cmd.Parameters.AddWithValue("deviation_required",deviationRequired);
            cmd.Parameters.AddWithValue("deviation_flag",request.DeviationFlag);
            cmd.Parameters.AddWithValue("investigation_required",investigationRequired);

            var insertedId = await cmd.ExecuteScalarAsync();

            if(insertedId == null || insertedId == DBNull.Value)
            {
                throw new InvalidOperationException("Failed to insert environment event log row.");
            }

            return Convert.ToInt64(insertedId);
        }

        private async Task NormalizeExistingEventAsync(
            NpgsqlConnection conn,
            long id,
            EnvironmentEventTransitionRequest request
        )
        {
            var eventType = !string.IsNullOrWhiteSpace(request.EventType)
                ? request.EventType!
                : "event_cleared";

            var eventStatus = !string.IsNullOrWhiteSpace(request.EventStatus)
                ? request.EventStatus!
                : "normal";

            var alertType = !string.IsNullOrWhiteSpace(request.AlertType)
                ? request.AlertType!
                : "environment_normal";

            var alertSeverity = !string.IsNullOrWhiteSpace(request.AlertSeverity)
                ? request.AlertSeverity!
                : "normal";

            const string sql = @"
                update public.environment_event_log
                set
                    event_type = @event_type,
                    event_status = @event_status,
                    workflow_status = 'Normalized',
                    monitoring_state = 'normal',
                    alert_type = @alert_type,
                    alert_severity = @alert_severity,
                    source = @source,
                    temperature = @temperature,
                    humidity = @humidity,
                    differential_pressure = @differential_pressure,
                    actual_value = @actual_value,
                    actual_unit = @actual_unit,
                    limit_value = @limit_value,
                    limit_unit = @limit_unit,
                    deviation_percent = @deviation_percent,
                    message = @message,
                    event_ended_at = @reading_time,
                    event_cleared_at = @reading_time,
                    normalized_at = @reading_time,
                    last_observed_at = @reading_time,
                    is_active = false,
                    updated_at = now()
                where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",id);
            cmd.Parameters.AddWithValue("event_type",eventType);
            cmd.Parameters.AddWithValue("event_status",eventStatus);
            cmd.Parameters.AddWithValue("alert_type",alertType);
            cmd.Parameters.AddWithValue("alert_severity",alertSeverity);
            cmd.Parameters.AddWithValue("source",(object?)request.Source ?? "gateway");
            cmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_value",(object?)request.ActualValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_unit",(object?)request.ActualUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_value",(object?)request.LimitValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_unit",(object?)request.LimitUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("deviation_percent",(object?)request.DeviationPercent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("message",BuildMessage(request,"normal"));
            cmd.Parameters.AddWithValue("reading_time",request.ReadingTime);

            await cmd.ExecuteNonQueryAsync();
        }

        private async Task RefreshExistingActiveEventAsync(
            NpgsqlConnection conn,
            long id,
            EnvironmentEventTransitionRequest request,
            string normalizedStatus
        )
        {
            var eventType = !string.IsNullOrWhiteSpace(request.EventType)
                ? request.EventType!
                : GetEventType(normalizedStatus,request.DeviationFlag);

            var eventStatus = normalizedStatus == "alert"
                ? "alert"
                : normalizedStatus == "warning"
                    ? "warning"
                    : "normal";

            var workflowStatus = request.DeviationFlag
                ? "Open"
                : normalizedStatus == "alert" || normalizedStatus == "warning"
                    ? "Open"
                    : "Normalized";

            var alertType = !string.IsNullOrWhiteSpace(request.AlertType)
                ? request.AlertType!
                : request.DeviationFlag
                    ? "deviation"
                    : "limit_excursion";

            var alertSeverity = !string.IsNullOrWhiteSpace(request.AlertSeverity)
                ? request.AlertSeverity!
                : normalizedStatus == "alert"
                    ? "high"
                    : normalizedStatus == "warning"
                        ? "warning"
                        : "normal";

            const string sql = @"
                update public.environment_event_log
                set
                    event_type = @event_type,
                    event_status = @event_status,
                    workflow_status = @workflow_status,
                    alert_type = @alert_type,
                    alert_severity = @alert_severity,
                    monitoring_state = 'active',
                    source = @source,
                    temperature = @temperature,
                    humidity = @humidity,
                    differential_pressure = @differential_pressure,
                    actual_value = @actual_value,
                    actual_unit = @actual_unit,
                    limit_value = @limit_value,
                    limit_unit = @limit_unit,
                    deviation_percent = @deviation_percent,
                    message = @message,
                    deviation_required = @deviation_required,
                    deviation_flag = @deviation_flag,
                    investigation_required = @investigation_required,
                    last_observed_at = @last_observed_at,
                    occurrence_count = coalesce(occurrence_count,0) + 1,
                    updated_at = now()
                where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",id);
            cmd.Parameters.AddWithValue("event_type",eventType);
            cmd.Parameters.AddWithValue("event_status",eventStatus);
            cmd.Parameters.AddWithValue("workflow_status",workflowStatus);
            cmd.Parameters.AddWithValue("alert_type",alertType);
            cmd.Parameters.AddWithValue("alert_severity",alertSeverity);
            cmd.Parameters.AddWithValue("source",(object?)request.Source ?? "gateway");
            cmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_value",(object?)request.ActualValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_unit",(object?)request.ActualUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_value",(object?)request.LimitValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_unit",(object?)request.LimitUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("deviation_percent",(object?)request.DeviationPercent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("message",BuildMessage(request,normalizedStatus));
            cmd.Parameters.AddWithValue("deviation_required",request.DeviationFlag || normalizedStatus == "alert");
            cmd.Parameters.AddWithValue("deviation_flag",request.DeviationFlag);
            cmd.Parameters.AddWithValue("investigation_required",request.DeviationFlag);
            cmd.Parameters.AddWithValue("last_observed_at",request.ReadingTime);

            await cmd.ExecuteNonQueryAsync();
        }

        private async Task EscalateExistingEventAsync(
            NpgsqlConnection conn,
            long id,
            EnvironmentEventTransitionRequest request
        )
        {
            var eventType = !string.IsNullOrWhiteSpace(request.EventType)
                ? request.EventType!
                : request.DeviationFlag
                    ? "deviation_confirmed"
                    : "alert_raised";

            var eventStatus = !string.IsNullOrWhiteSpace(request.EventStatus)
                ? request.EventStatus!
                : "alert";

            var workflowStatus = request.DeviationFlag
                ? "Open"
                : "Open";

            var alertType = !string.IsNullOrWhiteSpace(request.AlertType)
                ? request.AlertType!
                : request.DeviationFlag
                    ? "deviation"
                    : "limit_excursion";

            var alertSeverity = !string.IsNullOrWhiteSpace(request.AlertSeverity)
                ? request.AlertSeverity!
                : "high";

            const string sql = @"
                update public.environment_event_log
                set
                    event_type = @event_type,
                    event_status = @event_status,
                    workflow_status = @workflow_status,
                    alert_type = @alert_type,
                    alert_severity = @alert_severity,
                    monitoring_state = 'active',
                    source = @source,
                    temperature = @temperature,
                    humidity = @humidity,
                    differential_pressure = @differential_pressure,
                    actual_value = @actual_value,
                    actual_unit = @actual_unit,
                    limit_value = @limit_value,
                    limit_unit = @limit_unit,
                    deviation_percent = @deviation_percent,
                    message = @message,
                    requires_acknowledgement = true,
                    deviation_required = @deviation_required,
                    deviation_flag = @deviation_flag,
                    investigation_required = @investigation_required,
                    last_observed_at = @last_observed_at,
                    occurrence_count = coalesce(occurrence_count,0) + 1,
                    updated_at = now()
                where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",id);
            cmd.Parameters.AddWithValue("event_type",eventType);
            cmd.Parameters.AddWithValue("event_status",eventStatus);
            cmd.Parameters.AddWithValue("workflow_status",workflowStatus);
            cmd.Parameters.AddWithValue("alert_type",alertType);
            cmd.Parameters.AddWithValue("alert_severity",alertSeverity);
            cmd.Parameters.AddWithValue("source",(object?)request.Source ?? "gateway");
            cmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_value",(object?)request.ActualValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_unit",(object?)request.ActualUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_value",(object?)request.LimitValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_unit",(object?)request.LimitUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("deviation_percent",(object?)request.DeviationPercent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("message",BuildMessage(request,"alert"));
            cmd.Parameters.AddWithValue("deviation_required",true);
            cmd.Parameters.AddWithValue("deviation_flag",request.DeviationFlag);
            cmd.Parameters.AddWithValue("investigation_required",request.DeviationFlag);
            cmd.Parameters.AddWithValue("last_observed_at",request.ReadingTime);

            await cmd.ExecuteNonQueryAsync();

            if(request.DeviationFlag || eventType == "deviation_confirmed")
            {
                await EnsureDeviationCreatedAndLinkedAsync(conn,id,request);
            }
        }

        private async Task UpgradeExistingEventToDeviationAsync(
            NpgsqlConnection conn,
            long id,
            EnvironmentEventTransitionRequest request
        )
        {
            var eventType = !string.IsNullOrWhiteSpace(request.EventType)
                ? request.EventType!
                : "deviation_confirmed";

            var eventStatus = !string.IsNullOrWhiteSpace(request.EventStatus)
                ? request.EventStatus!
                : "alert";

            var alertType = !string.IsNullOrWhiteSpace(request.AlertType)
                ? request.AlertType!
                : "deviation";

            var alertSeverity = !string.IsNullOrWhiteSpace(request.AlertSeverity)
                ? request.AlertSeverity!
                : "high";

            const string sql = @"
                update public.environment_event_log
                set
                    event_type = @event_type,
                    event_status = @event_status,
                    workflow_status = 'Open',
                    alert_type = @alert_type,
                    alert_severity = @alert_severity,
                    monitoring_state = 'active',
                    source = @source,
                    temperature = @temperature,
                    humidity = @humidity,
                    differential_pressure = @differential_pressure,
                    actual_value = @actual_value,
                    actual_unit = @actual_unit,
                    limit_value = @limit_value,
                    limit_unit = @limit_unit,
                    deviation_percent = @deviation_percent,
                    message = @message,
                    requires_acknowledgement = true,
                    deviation_required = true,
                    deviation_flag = true,
                    investigation_required = true,
                    last_observed_at = @last_observed_at,
                    occurrence_count = coalesce(occurrence_count,0) + 1,
                    updated_at = now()
                where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",id);
            cmd.Parameters.AddWithValue("event_type",eventType);
            cmd.Parameters.AddWithValue("event_status",eventStatus);
            cmd.Parameters.AddWithValue("alert_type",alertType);
            cmd.Parameters.AddWithValue("alert_severity",alertSeverity);
            cmd.Parameters.AddWithValue("source",(object?)request.Source ?? "gateway");
            cmd.Parameters.AddWithValue("temperature",(object?)request.Temperature ?? DBNull.Value);
            cmd.Parameters.AddWithValue("humidity",(object?)request.Humidity ?? DBNull.Value);
            cmd.Parameters.AddWithValue("differential_pressure",(object?)request.DifferentialPressure ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_value",(object?)request.ActualValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("actual_unit",(object?)request.ActualUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_value",(object?)request.LimitValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("limit_unit",(object?)request.LimitUnit ?? DBNull.Value);
            cmd.Parameters.AddWithValue("deviation_percent",(object?)request.DeviationPercent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("message",BuildMessage(request,"alert"));
            cmd.Parameters.AddWithValue("last_observed_at",request.ReadingTime);

            await cmd.ExecuteNonQueryAsync();

            await EnsureDeviationCreatedAndLinkedAsync(conn,id,request);
        }

        private async Task EnsureDeviationCreatedAndLinkedAsync(
            NpgsqlConnection conn,
            long eventLogId,
            EnvironmentEventTransitionRequest request
        )
        {
            var eventRow = await GetEventDeviationLinkRowAsync(conn,eventLogId);

            if(eventRow == null)
            {
                throw new InvalidOperationException($"Environment event log row '{eventLogId}' was not found.");
            }

            if(eventRow.DeviationUid != null)
            {
                return;
            }

            var isDeviationEvent =
                request.DeviationFlag
                || string.Equals(eventRow.EventType,"deviation_confirmed",StringComparison.OrdinalIgnoreCase)
                || string.Equals(eventRow.AlertType,"deviation",StringComparison.OrdinalIgnoreCase);

            if(!isDeviationEvent)
            {
                return;
            }

            var deviationNo = await GenerateDeviationNumberAsync(conn);
            var deviationUid = Guid.NewGuid();

            await InsertDeviationAsync(conn,eventRow,deviationUid,deviationNo);
            await LinkEventToDeviationAsync(conn,eventLogId,deviationUid,deviationNo);
        }

        private async Task<EventDeviationLinkRow?> GetEventDeviationLinkRowAsync(
            NpgsqlConnection conn,
            long eventLogId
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
    sensor_name,
    event_type,
    event_status,
    workflow_status,
    alert_type,
    alert_severity,
    source,
    temperature,
    humidity,
    differential_pressure,
    actual_value,
    actual_unit,
    limit_value,
    limit_unit,
    deviation_percent,
    message,
    event_started_at,
    first_detected_at,
    last_observed_at,
    deviation_uid,
    deviation_no
from public.environment_event_log
where id = @id
limit 1;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",eventLogId);

            await using var reader = await cmd.ExecuteReaderAsync();

            if(!await reader.ReadAsync())
            {
                return null;
            }

            return new EventDeviationLinkRow
            {
                Id = reader.GetInt64(0),
                EventUid = reader.IsDBNull(1) ? (Guid?)null : reader.GetGuid(1),
                RoomUid = reader.IsDBNull(2) ? (Guid?)null : reader.GetGuid(2),
                RoomId = reader.IsDBNull(3) ? null : reader.GetString(3),
                RoomName = reader.IsDBNull(4) ? null : reader.GetString(4),
                SensorUid = reader.IsDBNull(5) ? (Guid?)null : reader.GetGuid(5),
                SensorId = reader.IsDBNull(6) ? null : reader.GetString(6),
                SensorName = reader.IsDBNull(7) ? null : reader.GetString(7),
                EventType = reader.IsDBNull(8) ? null : reader.GetString(8),
                EventStatus = reader.IsDBNull(9) ? null : reader.GetString(9),
                WorkflowStatus = reader.IsDBNull(10) ? null : reader.GetString(10),
                AlertType = reader.IsDBNull(11) ? null : reader.GetString(11),
                AlertSeverity = reader.IsDBNull(12) ? null : reader.GetString(12),
                Source = reader.IsDBNull(13) ? null : reader.GetString(13),
                Temperature = reader.IsDBNull(14) ? (decimal?)null : reader.GetDecimal(14),
                Humidity = reader.IsDBNull(15) ? (decimal?)null : reader.GetDecimal(15),
                DifferentialPressure = reader.IsDBNull(16) ? (decimal?)null : reader.GetDecimal(16),
                ActualValue = reader.IsDBNull(17) ? (decimal?)null : reader.GetDecimal(17),
                ActualUnit = reader.IsDBNull(18) ? null : reader.GetString(18),
                LimitValue = reader.IsDBNull(19) ? (decimal?)null : reader.GetDecimal(19),
                LimitUnit = reader.IsDBNull(20) ? null : reader.GetString(20),
                DeviationPercent = reader.IsDBNull(21) ? (decimal?)null : reader.GetDecimal(21),
                Message = reader.IsDBNull(22) ? null : reader.GetString(22),
                EventStartedAt = reader.IsDBNull(23) ? (DateTime?)null : reader.GetDateTime(23),
                FirstDetectedAt = reader.IsDBNull(24) ? (DateTime?)null : reader.GetDateTime(24),
                LastObservedAt = reader.IsDBNull(25) ? (DateTime?)null : reader.GetDateTime(25),
                DeviationUid = reader.IsDBNull(26) ? (Guid?)null : reader.GetGuid(26),
                DeviationNo = reader.IsDBNull(27) ? null : reader.GetString(27)
            };
        }

        private async Task<string> GenerateDeviationNumberAsync(NpgsqlConnection conn)
        {
            var year = DateTime.UtcNow.Year;

            const string sql = @"
select coalesce(max(
    case
        when deviation_no ~ ('^DEV-' || @year_text || '-[0-9]{4,}$')
        then cast(split_part(deviation_no,'-',3) as integer)
        else null
    end
),0)
from public.environment_deviations
where deviation_no like ('DEV-' || @year_text || '-%');";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("year_text",year.ToString());

            var result = await cmd.ExecuteScalarAsync();
            var currentMax = result == null || result == DBNull.Value
                ? 0
                : Convert.ToInt32(result);

            var nextNumber = currentMax + 1;
            return $"DEV-{year}-{nextNumber:D4}";
        }

        private async Task InsertDeviationAsync(
            NpgsqlConnection conn,
            EventDeviationLinkRow eventRow,
            Guid deviationUid,
            string deviationNo
        )
        {
            if(eventRow.EventUid == null)
            {
                throw new InvalidOperationException("Cannot create deviation because event_uid is null.");
            }

            const string sql = @"
insert into public.environment_deviations(
    id,
    deviation_no,
    event_uid,
    room_uid,
    sensor_uid,
    current_status,
    ai_assisted,
    ai_stage_used,
    impact_assessment,
    investigation_summary,
    root_cause,
    product_impact,
    batch_impact,
    risk_rating,
    created_at,
    opened_at,
    updated_at
)
values(
    @id,
    @deviation_no,
    @event_uid,
    @room_uid,
    @sensor_uid,
    @current_status,
    false,
    null,
    null,
    @investigation_summary,
    null,
    null,
    null,
    null,
    now(),
    now(),
    now()
);";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",deviationUid);
            cmd.Parameters.AddWithValue("deviation_no",deviationNo);
            cmd.Parameters.AddWithValue("event_uid",eventRow.EventUid.Value);
            cmd.Parameters.AddWithValue("room_uid",(object?)eventRow.RoomUid ?? DBNull.Value);
            cmd.Parameters.AddWithValue("sensor_uid",(object?)eventRow.SensorUid ?? DBNull.Value);
            cmd.Parameters.AddWithValue("current_status","Open");
            cmd.Parameters.AddWithValue(
                "investigation_summary",
                (object?)BuildInitialDeviationSummary(eventRow) ?? DBNull.Value
            );

            await cmd.ExecuteNonQueryAsync();
        }

        private async Task LinkEventToDeviationAsync(
            NpgsqlConnection conn,
            long eventLogId,
            Guid deviationUid,
            string deviationNo
        )
        {
            const string sql = @"
update public.environment_event_log
set
    deviation_uid = @deviation_uid,
    deviation_no = @deviation_no,
    workflow_status = 'Open',
    updated_at = now()
where id = @id;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("id",eventLogId);
            cmd.Parameters.AddWithValue("deviation_uid",deviationUid);
            cmd.Parameters.AddWithValue("deviation_no",deviationNo);

            await cmd.ExecuteNonQueryAsync();
        }

        private static bool IsDpDrivenEvent(string? alertType)
        {
            if(string.IsNullOrWhiteSpace(alertType))
            {
                return false;
            }

            var normalized = alertType.Trim().ToLowerInvariant();
            return normalized == "dp_high" || normalized == "dp_low" || normalized == "dp_manual" || normalized == "dp_warning";
        }

        private static bool IsDeviationEventType(string? eventType,string normalizedStatus)
        {
            var normalizedEventType = string.IsNullOrWhiteSpace(eventType)
                ? GetEventType(normalizedStatus,true)
                : eventType.Trim().ToLowerInvariant();

            return normalizedEventType == "deviation_confirmed";
        }

        private static decimal? ResolveNormalizedDpLimitValue(
            decimal? currentLimitValue,
            decimal? differentialPressure
        )
        {
            if(currentLimitValue != null)
            {
                return currentLimitValue;
            }

            return differentialPressure;
        }

        private static decimal? ResolveDeviationPercent(decimal? actualValue,decimal? limitValue)
        {
            if(actualValue == null || limitValue == null || limitValue == 0)
            {
                return null;
            }

            var deviation = ((actualValue.Value - limitValue.Value) / limitValue.Value) * 100m;
            return Math.Round(deviation,2,MidpointRounding.AwayFromZero);
        }

        private static string NormalizeStatus(string? status)
        {
            if(string.IsNullOrWhiteSpace(status))
            {
                return "normal";
            }

            return status.Trim().ToLowerInvariant() switch
            {
                "warning" => "warning",
                "alert" => "alert",
                "critical" => "alert",
                _ => "normal"
            };
        }

        private static string GetEventType(string normalizedStatus,bool deviationFlag)
        {
            if(normalizedStatus == "alert" && deviationFlag) return "deviation_confirmed";
            if(normalizedStatus == "alert") return "alert_raised";
            if(normalizedStatus == "warning") return "warning_raised";
            return "event_cleared";
        }

        private static string BuildMessage(EnvironmentEventTransitionRequest request,string normalizedStatus)
        {
            if(!string.IsNullOrWhiteSpace(request.RoomId))
            {
                if(normalizedStatus == "warning")
                {
                    return $"Environmental reading is approaching configured limits for {request.RoomId}.";
                }

                if(normalizedStatus == "alert")
                {
                    return request.DeviationFlag
                        ? $"Environmental deviation confirmed for {request.RoomId}."
                        : $"Environmental reading is outside configured limits for {request.RoomId}.";
                }

                return $"Environmental condition returned to normal for {request.RoomId}.";
            }

            var roomOrSensor = string.IsNullOrWhiteSpace(request.SensorId) ? "selected room" : request.SensorId!;

            if(normalizedStatus == "warning")
            {
                return $"Environmental reading is approaching configured limits for {roomOrSensor}.";
            }

            if(normalizedStatus == "alert")
            {
                return request.DeviationFlag
                    ? $"Environmental deviation confirmed for {roomOrSensor}."
                    : $"Environmental reading is outside configured limits for {roomOrSensor}.";
            }

            return $"Environmental condition returned to normal for {roomOrSensor}.";
        }

        private static string? BuildInitialDeviationSummary(EventDeviationLinkRow eventRow)
        {
            var roomLabel = !string.IsNullOrWhiteSpace(eventRow.RoomId)
                ? eventRow.RoomId
                : !string.IsNullOrWhiteSpace(eventRow.SensorId)
                    ? eventRow.SensorId
                    : "selected room";

            if(eventRow.ActualValue != null && eventRow.LimitValue != null)
            {
                var actualUnit = string.IsNullOrWhiteSpace(eventRow.ActualUnit) ? string.Empty : $" {eventRow.ActualUnit}";
                var limitUnit = string.IsNullOrWhiteSpace(eventRow.LimitUnit) ? string.Empty : $" {eventRow.LimitUnit}";

                return $"Auto-created deviation from environmental monitoring. Actual value {eventRow.ActualValue}{actualUnit} exceeded configured limit {eventRow.LimitValue}{limitUnit} in {roomLabel}.";
            }

            return $"Auto-created deviation from environmental monitoring for {roomLabel}.";
        }

        private sealed class EventDeviationLinkRow
        {
            public long Id { get; set; }
            public Guid? EventUid { get; set; }
            public Guid? RoomUid { get; set; }
            public string? RoomId { get; set; }
            public string? RoomName { get; set; }
            public Guid? SensorUid { get; set; }
            public string? SensorId { get; set; }
            public string? SensorName { get; set; }
            public string? EventType { get; set; }
            public string? EventStatus { get; set; }
            public string? WorkflowStatus { get; set; }
            public string? AlertType { get; set; }
            public string? AlertSeverity { get; set; }
            public string? Source { get; set; }
            public decimal? Temperature { get; set; }
            public decimal? Humidity { get; set; }
            public decimal? DifferentialPressure { get; set; }
            public decimal? ActualValue { get; set; }
            public string? ActualUnit { get; set; }
            public decimal? LimitValue { get; set; }
            public string? LimitUnit { get; set; }
            public decimal? DeviationPercent { get; set; }
            public string? Message { get; set; }
            public DateTime? EventStartedAt { get; set; }
            public DateTime? FirstDetectedAt { get; set; }
            public DateTime? LastObservedAt { get; set; }
            public Guid? DeviationUid { get; set; }
            public string? DeviationNo { get; set; }
        }

        private sealed class ActiveEventRow
        {
            public long Id { get; set; }
            public string EventStatus { get; set; } = "normal";
            public bool DeviationFlag { get; set; }
            public string? AlertType { get; set; }
            public string? ActualUnit { get; set; }
            public string? LimitUnit { get; set; }
            public decimal? LimitValue { get; set; }
            public bool Acknowledged { get; set; }
            public DateTime? AcknowledgedAt { get; set; }
            public Guid? AcknowledgedBy { get; set; }
            public string? AcknowledgedByEmployeeId { get; set; }
            public string? AcknowledgementComment { get; set; }
        }
    }
}