using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public sealed class PostgresEnvironmentDeviationQueryService : IEnvironmentDeviationQueryService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentDeviationQueryService(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string missing.");
        }

        public async Task<EnvironmentDeviationWorkspaceDto?> GetByDeviationUidAsync(Guid deviationUid)
        {
            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
select
    d.id,
    d.deviation_no,
    d.investigation_ref,
    d.capa_ref,
    d.event_uid,
    d.event_log_id,
    d.room_uid,
    rm.room_id,
    rm.room_name,
    d.sensor_uid,
    sm.sensor_id,
    sm.sensor_name,
    d.deviation_type,
    d.severity,
    d.current_status,
    d.detected_temperature,
    d.detected_humidity,
    d.limit_snapshot,
    d.investigation_summary,
    d.root_cause,
    d.corrective_action,
    d.preventive_action,
    d.qa_owner,
    d.qa_owner_employee_id,
    d.qa_owner_name,
    d.assigned_department,
    d.target_closure_date,
    d.impact_assessment,
    d.product_impact,
    d.batch_impact,
    d.risk_rating,
    d.closure_comment,
    d.final_closure_note,
    d.opened_at,
    d.closed_at,
    d.normalized_at,
    d.acknowledged_at,
    d.acknowledged_by,
    d.acknowledged_by_employee_id,
    d.qa_review_status,
    d.capa_required,
    d.training_required,
    d.ai_initial_assessment,
    d.ai_assisted,
    d.ai_stage_used,
    d.containment_data,
    d.investigation_data,
    d.root_cause_data,
    d.capa_data,
    d.closure_data,
    d.report_data,

    e.room_uid as event_room_uid,
    e.room_id as event_room_id,
    e.room_name as event_room_name,
    e.sensor_uid as event_sensor_uid,
    e.sensor_id as event_sensor_id,
    e.sensor_name as event_sensor_name,
    e.alert_type,
    e.alert_severity,
    e.actual_value,
    e.actual_unit,
    e.limit_value,
    e.limit_unit,
    e.deviation_percent,
    e.message,
    e.event_started_at,
    e.event_ended_at,
    e.workflow_status,
    e.temperature as event_temperature,
    e.humidity as event_humidity,
    e.differential_pressure as event_differential_pressure,
    e.parameter_name,
    e.parameter_label,
    e.event_type,
    e.event_status,
    e.deviation_uid as linked_deviation_uid,
    e.deviation_no as linked_deviation_no,
    e.acknowledged_at as event_acknowledged_at,
    e.acknowledged_by as event_acknowledged_by,
    e.acknowledged_by_employee_id as event_acknowledged_by_employee_id,

    coalesce(d.deviation_no,e.deviation_no) as resolved_deviation_no,
    coalesce(d.room_uid,e.room_uid) as resolved_room_uid,
    coalesce(rm.room_id,e.room_id) as resolved_room_id,
    coalesce(rm.room_name,e.room_name) as resolved_room_name,
    coalesce(d.sensor_uid,e.sensor_uid) as resolved_sensor_uid,
    coalesce(sm.sensor_id,e.sensor_id) as resolved_sensor_id,
    coalesce(sm.sensor_name,e.sensor_name) as resolved_sensor_name,
    coalesce(d.deviation_type,e.alert_type) as resolved_deviation_type,
    coalesce(d.severity,e.alert_severity) as resolved_severity,
    coalesce(d.current_status,e.workflow_status,e.event_status) as resolved_current_status,

    coalesce(d.detected_temperature,e.temperature) as resolved_detected_temperature,
    coalesce(d.detected_humidity,e.humidity) as resolved_detected_humidity,
    e.differential_pressure as resolved_detected_differential_pressure,

    d.assigned_department as resolved_assigned_department,
    d.qa_owner_employee_id as resolved_assigned_to_employee_id,
    d.qa_owner_name as resolved_assigned_to_name,
    d.target_closure_date as resolved_target_closure_date,
    d.impact_assessment as resolved_impact_assessment,
    d.investigation_summary as resolved_investigation_summary,
    d.root_cause as resolved_root_cause,
    d.corrective_action as resolved_corrective_action,
    d.preventive_action as resolved_preventive_action,
    d.product_impact as resolved_product_impact,
    d.batch_impact as resolved_batch_impact,
    d.risk_rating as resolved_risk_rating,
    d.closure_comment as resolved_closure_comment,
    d.final_closure_note as resolved_final_closure_note,

    coalesce(d.opened_at,e.event_started_at) as resolved_opened_at,
    d.closed_at as resolved_closed_at,
    d.normalized_at as resolved_normalized_at,

    coalesce(d.acknowledged_at,e.acknowledged_at) as resolved_acknowledged_at,
    coalesce(d.acknowledged_by,e.acknowledged_by) as resolved_acknowledged_by,
    coalesce(d.acknowledged_by_employee_id,e.acknowledged_by_employee_id) as resolved_acknowledged_by_employee_id,

    e.alert_type as resolved_alert_type,
    e.alert_severity as resolved_alert_severity,
    e.actual_value as resolved_actual_value,
    e.actual_unit as resolved_actual_unit,
    e.limit_value as resolved_limit_value,
    e.limit_unit as resolved_limit_unit,
    e.deviation_percent as resolved_deviation_percent,
    e.message as resolved_event_message,
    e.event_started_at as resolved_event_started_at,
    e.event_ended_at as resolved_event_ended_at,
    e.workflow_status as resolved_workflow_status,
    e.temperature as resolved_event_temperature,
    e.humidity as resolved_event_humidity,
    e.differential_pressure as resolved_event_differential_pressure,
    e.parameter_name as resolved_parameter_name,
    e.parameter_label as resolved_parameter_label,
    e.event_type as resolved_event_type,
    e.event_status as resolved_event_status
from public.environment_deviations d
left join public.environment_event_log e
    on e.event_uid = d.event_uid
left join public.room_master rm
    on rm.id = d.room_uid
left join public.sensor_master sm
    on sm.id = d.sensor_uid
where d.id = @uid
limit 1;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("uid",deviationUid);

            await using var reader = await cmd.ExecuteReaderAsync();

            if(!await reader.ReadAsync())
            {
                return null;
            }

            return new EnvironmentDeviationWorkspaceDto
            {
                Id = reader.GetGuid(reader.GetOrdinal("id")),
                DeviationUid = reader.GetGuid(reader.GetOrdinal("id")),
                DeviationNo = GetString(reader,"resolved_deviation_no"),

                InvestigationRef = GetString(reader,"investigation_ref"),
                CapaRef = GetString(reader,"capa_ref"),

                EventUid = GetGuid(reader,"event_uid"),
                EventLogId = GetInt64(reader,"event_log_id"),

                RoomUid = GetGuid(reader,"resolved_room_uid"),
                RoomId = GetString(reader,"resolved_room_id"),
                RoomName = GetString(reader,"resolved_room_name"),

                SensorUid = GetGuid(reader,"resolved_sensor_uid"),
                SensorId = GetString(reader,"resolved_sensor_id"),
                SensorName = GetString(reader,"resolved_sensor_name"),

                DeviationType = GetString(reader,"resolved_deviation_type"),
                Severity = GetString(reader,"resolved_severity"),
                CurrentStatus = GetString(reader,"resolved_current_status"),

                DetectedTemperature = GetDecimal(reader,"resolved_detected_temperature"),
                DetectedHumidity = GetDecimal(reader,"resolved_detected_humidity"),
                DetectedDifferentialPressure = GetDecimal(reader,"resolved_detected_differential_pressure"),

                OpeningComment = null,
                InitialContainmentAction = null,

                AssignedDepartment = GetString(reader,"resolved_assigned_department"),
                AssignedToEmployeeId = GetString(reader,"resolved_assigned_to_employee_id"),
                AssignedToName = GetString(reader,"resolved_assigned_to_name"),
                TargetClosureDate = GetDateTime(reader,"resolved_target_closure_date"),

                ImpactAssessment = GetString(reader,"resolved_impact_assessment"),
                InvestigationSummary = GetString(reader,"resolved_investigation_summary"),
                RootCause = GetString(reader,"resolved_root_cause"),
                CorrectiveAction = GetString(reader,"resolved_corrective_action"),
                PreventiveAction = GetString(reader,"resolved_preventive_action"),
                ProductImpact = GetString(reader,"resolved_product_impact"),
                BatchImpact = GetString(reader,"resolved_batch_impact"),
                RiskRating = GetString(reader,"resolved_risk_rating"),
                ClosureComment = GetString(reader,"resolved_closure_comment"),
                FinalClosureNote = GetString(reader,"resolved_final_closure_note"),

                OpenedAt = GetDateTime(reader,"resolved_opened_at"),
                ClosedAt = GetDateTime(reader,"resolved_closed_at"),
                NormalizedAt = GetDateTime(reader,"resolved_normalized_at"),

                AlertType = GetString(reader,"resolved_alert_type"),
                AlertSeverity = GetString(reader,"resolved_alert_severity"),
                ActualValue = GetDecimal(reader,"resolved_actual_value"),
                ActualUnit = GetString(reader,"resolved_actual_unit"),
                LimitValue = GetDecimal(reader,"resolved_limit_value"),
                LimitUnit = GetString(reader,"resolved_limit_unit"),
                DeviationPercent = GetDecimal(reader,"resolved_deviation_percent"),
                EventMessage = GetString(reader,"resolved_event_message"),
                EventStartedAt = GetDateTime(reader,"resolved_event_started_at"),
                EventEndedAt = GetDateTime(reader,"resolved_event_ended_at"),
                WorkflowStatus = GetString(reader,"resolved_workflow_status"),
                EventTemperature = GetDecimal(reader,"resolved_event_temperature"),
                EventHumidity = GetDecimal(reader,"resolved_event_humidity"),
                EventDifferentialPressure = GetDecimal(reader,"resolved_event_differential_pressure"),
                ParameterName = GetString(reader,"resolved_parameter_name"),
                ParameterLabel = GetString(reader,"resolved_parameter_label"),
                EventType = GetString(reader,"resolved_event_type"),
                EventStatus = GetString(reader,"resolved_event_status"),

                AcknowledgedAt = GetDateTime(reader,"resolved_acknowledged_at"),
                AcknowledgedBy = GetGuid(reader,"resolved_acknowledged_by"),
                AcknowledgedByEmployeeId = GetString(reader,"resolved_acknowledged_by_employee_id"),

                QaReviewStatus = GetString(reader,"qa_review_status"),
                CapaRequired = GetBoolean(reader,"capa_required"),
                TrainingRequired = GetBoolean(reader,"training_required"),
                AiInitialAssessment = GetString(reader,"ai_initial_assessment"),
                AiAssisted = GetBoolean(reader,"ai_assisted"),
                AiStageUsed = GetString(reader,"ai_stage_used"),

                LimitSnapshotJson = GetJsonString(reader,"limit_snapshot"),

                ContainmentDataJson = GetJsonString(reader,"containment_data"),
                InvestigationDataJson = GetJsonString(reader,"investigation_data"),
                RootCauseDataJson = GetJsonString(reader,"root_cause_data"),
                CapaDataJson = GetJsonString(reader,"capa_data"),
                ClosureDataJson = GetJsonString(reader,"closure_data"),
                ReportDataJson = GetJsonString(reader,"report_data")
            };
        }

        private static string? GetString(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
        }

        private static string? GetJsonString(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? null : reader.GetValue(ordinal)?.ToString();
        }

        private static Guid? GetGuid(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? (Guid?)null : reader.GetGuid(ordinal);
        }

        private static long? GetInt64(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? (long?)null : reader.GetInt64(ordinal);
        }

        private static decimal? GetDecimal(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? (decimal?)null : reader.GetDecimal(ordinal);
        }

        private static DateTime? GetDateTime(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? (DateTime?)null : reader.GetDateTime(ordinal);
        }

        private static bool? GetBoolean(NpgsqlDataReader reader,string columnName)
        {
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? (bool?)null : reader.GetBoolean(ordinal);
        }
    }
}