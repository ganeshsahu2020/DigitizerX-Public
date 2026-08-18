using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public sealed class PostgresEnvironmentDeviationReportService : IEnvironmentDeviationReportService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentDeviationReportService(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string missing.");
        }

        public async Task<EnvironmentDeviationReportDto?> GetDeviationReportAsync(Guid deviationUid)
        {
            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string headerSql = @"
select
    d.deviation_uid,
    d.deviation_no,
    d.investigation_ref,
    d.capa_ref,
    d.current_status,
    d.severity,
    d.deviation_type,
    d.event_uid,
    d.event_log_id,
    rm.room_id,
    rm.room_name,
    sm.sensor_id,
    sm.sensor_name,
    d.detected_temperature,
    d.detected_humidity,
    e.differential_pressure,
    d.opened_at,
    d.acknowledged_at,
    d.normalized_at,
    d.closed_at,
    d.opened_by_employee_id,
    d.opened_by_name,
    d.acknowledged_by_employee_id,
    d.qa_owner_employee_id,
    d.qa_owner_name,
    d.opening_comment,
    d.initial_containment_action,
    d.impact_assessment,
    d.investigation_summary,
    d.root_cause,
    d.corrective_action,
    d.preventive_action,
    d.product_impact,
    d.batch_impact,
    d.risk_rating,
    d.closure_comment,
    d.final_closure_note,
    e.workflow_status,
    e.alert_type,
    e.alert_severity,
    e.message
from public.environment_deviations d
left join public.environment_event_log e
    on e.event_uid = d.event_uid
left join public.room_master rm
    on rm.id = d.room_uid
left join public.sensor_master sm
    on sm.id = d.sensor_uid
where d.deviation_uid = @deviation_uid
limit 1;";

            await using var headerCmd = new NpgsqlCommand(headerSql, conn);
            headerCmd.Parameters.AddWithValue("deviation_uid", deviationUid);

            EnvironmentDeviationReportDto? report = null;

            await using(var reader = await headerCmd.ExecuteReaderAsync())
            {
                if(!await reader.ReadAsync())
                {
                    return null;
                }

                report = new EnvironmentDeviationReportDto
                {
                    DeviationUid = reader.GetGuid(0),
                    DeviationNo = reader.IsDBNull(1) ? null : reader.GetString(1),
                    InvestigationRef = reader.IsDBNull(2) ? null : reader.GetString(2),
                    CapaRef = reader.IsDBNull(3) ? null : reader.GetString(3),
                    CurrentStatus = reader.IsDBNull(4) ? null : reader.GetString(4),
                    Severity = reader.IsDBNull(5) ? null : reader.GetString(5),
                    DeviationType = reader.IsDBNull(6) ? null : reader.GetString(6),
                    EventUid = reader.IsDBNull(7) ? (Guid?)null : reader.GetGuid(7),
                    EventLogId = reader.IsDBNull(8) ? (long?)null : reader.GetInt64(8),
                    RoomId = reader.IsDBNull(9) ? null : reader.GetString(9),
                    RoomName = reader.IsDBNull(10) ? null : reader.GetString(10),
                    SensorId = reader.IsDBNull(11) ? null : reader.GetString(11),
                    SensorName = reader.IsDBNull(12) ? null : reader.GetString(12),
                    DetectedTemperature = reader.IsDBNull(13) ? (decimal?)null : reader.GetDecimal(13),
                    DetectedHumidity = reader.IsDBNull(14) ? (decimal?)null : reader.GetDecimal(14),
                    DetectedDifferentialPressure = reader.IsDBNull(15) ? (decimal?)null : reader.GetDecimal(15),
                    OpenedAt = reader.IsDBNull(16) ? (DateTime?)null : reader.GetDateTime(16),
                    AcknowledgedAt = reader.IsDBNull(17) ? (DateTime?)null : reader.GetDateTime(17),
                    NormalizedAt = reader.IsDBNull(18) ? (DateTime?)null : reader.GetDateTime(18),
                    ClosedAt = reader.IsDBNull(19) ? (DateTime?)null : reader.GetDateTime(19),
                    OpenedByEmployeeId = reader.IsDBNull(20) ? null : reader.GetString(20),
                    OpenedByName = reader.IsDBNull(21) ? null : reader.GetString(21),
                    AcknowledgedByEmployeeId = reader.IsDBNull(22) ? null : reader.GetString(22),
                    QaOwnerEmployeeId = reader.IsDBNull(23) ? null : reader.GetString(23),
                    QaOwnerName = reader.IsDBNull(24) ? null : reader.GetString(24),
                    OpeningComment = reader.IsDBNull(25) ? null : reader.GetString(25),
                    InitialContainmentAction = reader.IsDBNull(26) ? null : reader.GetString(26),
                    ImpactAssessment = reader.IsDBNull(27) ? null : reader.GetString(27),
                    InvestigationSummary = reader.IsDBNull(28) ? null : reader.GetString(28),
                    RootCause = reader.IsDBNull(29) ? null : reader.GetString(29),
                    CorrectiveAction = reader.IsDBNull(30) ? null : reader.GetString(30),
                    PreventiveAction = reader.IsDBNull(31) ? null : reader.GetString(31),
                    ProductImpact = reader.IsDBNull(32) ? null : reader.GetString(32),
                    BatchImpact = reader.IsDBNull(33) ? null : reader.GetString(33),
                    RiskRating = reader.IsDBNull(34) ? null : reader.GetString(34),
                    ClosureComment = reader.IsDBNull(35) ? null : reader.GetString(35),
                    FinalClosureNote = reader.IsDBNull(36) ? null : reader.GetString(36),
                    WorkflowStatus = reader.IsDBNull(37) ? null : reader.GetString(37),
                    AlertType = reader.IsDBNull(38) ? null : reader.GetString(38),
                    AlertSeverity = reader.IsDBNull(39) ? null : reader.GetString(39),
                    EventMessage = reader.IsDBNull(40) ? null : reader.GetString(40)
                };
            }

            const string auditSql = @"
select
    action_type,
    action_scope,
    performed_by_employee_id,
    performed_by_name,
    comment,
    performed_at
from public.environment_monitor_audit
where new_value::text ilike @deviation_like
   or comment ilike @deviation_like
order by performed_at asc;";

            await using var auditCmd = new NpgsqlCommand(auditSql, conn);
            auditCmd.Parameters.AddWithValue("deviation_like", $"%{report.DeviationNo ?? deviationUid.ToString()}%");

            var auditItems = new List<EnvironmentDeviationAuditItemDto>();

            await using(var auditReader = await auditCmd.ExecuteReaderAsync())
            {
                while(await auditReader.ReadAsync())
                {
                    auditItems.Add(new EnvironmentDeviationAuditItemDto
                    {
                        ActionType = auditReader.IsDBNull(0) ? null : auditReader.GetString(0),
                        ActionScope = auditReader.IsDBNull(1) ? null : auditReader.GetString(1),
                        PerformedByEmployeeId = auditReader.IsDBNull(2) ? null : auditReader.GetString(2),
                        PerformedByName = auditReader.IsDBNull(3) ? null : auditReader.GetString(3),
                        Comment = auditReader.IsDBNull(4) ? null : auditReader.GetString(4),
                        PerformedAt = auditReader.IsDBNull(5) ? (DateTime?)null : auditReader.GetDateTime(5)
                    });
                }
            }

            report.AuditTrail = auditItems;

            report.AiDraftExecutiveSummary = BuildExecutiveSummary(report);
            report.AiDraftRootCauseSummary = BuildRootCauseSummary(report);
            report.AiDraftClosureSummary = BuildClosureSummary(report);

            return report;
        }

        private static string BuildExecutiveSummary(EnvironmentDeviationReportDto report)
        {
            return
                $"Deviation {report.DeviationNo ?? "N/A"} was recorded for room {report.RoomId ?? "N/A"} " +
                $"and sensor {report.SensorId ?? "N/A"} with severity {report.Severity ?? "N/A"}. " +
                $"The event type was {report.DeviationType ?? "N/A"} and workflow status is {report.WorkflowStatus ?? report.CurrentStatus ?? "N/A"}. " +
                $"Initial containment: {report.InitialContainmentAction ?? "Not recorded"}. " +
                $"Impact assessment: {report.ImpactAssessment ?? "Not recorded"}.";
        }

        private static string BuildRootCauseSummary(EnvironmentDeviationReportDto report)
        {
            return
                $"Recorded root cause: {report.RootCause ?? "Not yet completed"}. " +
                $"Investigation summary: {report.InvestigationSummary ?? "Not yet completed"}. " +
                $"Risk rating: {report.RiskRating ?? "Not assessed"}.";
        }

        private static string BuildClosureSummary(EnvironmentDeviationReportDto report)
        {
            return
                $"Corrective action: {report.CorrectiveAction ?? "Not recorded"}. " +
                $"Preventive action: {report.PreventiveAction ?? "Not recorded"}. " +
                $"Closure comment: {report.ClosureComment ?? "Not recorded"}. " +
                $"Final closure note: {report.FinalClosureNote ?? "Not recorded"}.";
        }
    }
}