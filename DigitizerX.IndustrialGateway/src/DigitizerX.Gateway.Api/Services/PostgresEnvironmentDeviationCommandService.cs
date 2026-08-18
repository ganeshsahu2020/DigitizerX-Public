using System;
using System.Collections.Generic;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public sealed class PostgresEnvironmentDeviationCommandService : IEnvironmentDeviationCommandService
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNamingPolicy = null,
            WriteIndented = false
        };

        private readonly string _connectionString;

        public PostgresEnvironmentDeviationCommandService(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string missing.");
        }

        public async Task<EnvironmentDeviationSectionUpdateResult> UpdateContainmentAsync(
            Guid deviationUid,
            EnvironmentDeviationContainmentUpdateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetDeviationContextAsync(conn,deviationUid);

            if(existing == null)
            {
                throw new InvalidOperationException($"Deviation not found for id '{deviationUid}'.");
            }

            var containmentBlock = BuildContainmentBlock(request);
            var mergedSummary = MergeText(existing.InvestigationSummary,containmentBlock);

            const string sql = @"
update public.environment_deviations
set
    investigation_summary = @investigation_summary,
    containment_data = CAST(@containment_data AS jsonb),
    current_status = 'Under Investigation',
    ai_assisted = coalesce(@ai_assisted,false),
    ai_stage_used = @ai_stage_used
where id = @uid
returning deviation_no,current_status;";

            await using(var cmd = new NpgsqlCommand(sql,conn))
            {
                cmd.Parameters.AddWithValue("uid",deviationUid);
                cmd.Parameters.AddWithValue(
                    "investigation_summary",
                    (object?)mergedSummary ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "containment_data",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["doorClosureChecked"] = request.DoorClosureChecked,
                        ["ahuChecked"] = request.AhuChecked,
                        ["pressureCascadeChecked"] = request.PressureCascadeChecked,
                        ["roomEntryRestricted"] = request.RoomEntryRestricted,
                        ["materialExposureAssessed"] = request.MaterialExposureAssessed,
                        ["supervisorInformed"] = request.SupervisorInformed,
                        ["productionDisposition"] = Normalize(request.ProductionDisposition),
                        ["initialContainmentAction"] = Normalize(request.InitialContainmentAction),
                        ["comment"] = Normalize(request.Comment)
                    })
                );
                cmd.Parameters.AddWithValue(
                    "ai_assisted",
                    (object?)request.AiAssisted ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_stage_used",
                    (object?)Normalize(request.AiStageUsed) ?? DBNull.Value
                );

                await using var reader = await cmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException("Failed to update containment section.");
                }

                var result = new EnvironmentDeviationSectionUpdateResult
                {
                    DeviationUid = deviationUid,
                    DeviationNo = reader.IsDBNull(0) ? null : reader.GetString(0),
                    CurrentStatus = reader.IsDBNull(1) ? null : reader.GetString(1),
                    Section = "containment",
                    UpdatedAt = DateTime.UtcNow
                };

                await reader.CloseAsync();

                await UpdateLinkedEventWorkflowStatusAsync(conn,existing.EventUid,"Under Investigation");

                await WriteAuditAsync(
                    conn,
                    existing,
                    "deviation_containment_update",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["investigation_summary"] = existing.InvestigationSummary,
                        ["current_status"] = existing.CurrentStatus,
                        ["ai_assisted"] = existing.AiAssisted,
                        ["ai_stage_used"] = existing.AiStageUsed
                    }),
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["investigation_summary"] = mergedSummary,
                        ["current_status"] = "Under Investigation",
                        ["ai_assisted"] = request.AiAssisted,
                        ["ai_stage_used"] = Normalize(request.AiStageUsed)
                    }),
                    "Deviation containment details updated.",
                    request.Comment,
                    request.AiAssisted,
                    request.AiStageUsed,
                    request.PerformedBy,
                    request.PerformedByEmployeeId,
                    request.PerformedByName,
                    request.SourceModule,
                    request.SourceScreen,
                    request.SourceSystem
                );

                return result;
            }
        }

        public async Task<EnvironmentDeviationSectionUpdateResult> UpdateInvestigationAsync(
            Guid deviationUid,
            EnvironmentDeviationInvestigationUpdateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetDeviationContextAsync(conn,deviationUid);

            if(existing == null)
            {
                throw new InvalidOperationException($"Deviation not found for id '{deviationUid}'.");
            }

            var mergedInvestigationSummary = MergeText(
                Normalize(request.OpeningComment),
                Normalize(request.ProblemStatement),
                Normalize(request.SuspectedCause)
            );

            const string sql = @"
update public.environment_deviations
set
    qa_owner = coalesce(@qa_owner,qa_owner),
    qa_owner_employee_id = coalesce(@qa_owner_employee_id,qa_owner_employee_id),
    qa_owner_name = coalesce(@qa_owner_name,qa_owner_name),
    assigned_department = coalesce(@assigned_department,assigned_department),
    target_closure_date = coalesce(@target_closure_date,target_closure_date),
    impact_assessment = coalesce(@impact_assessment,impact_assessment),
    investigation_summary = coalesce(@investigation_summary,investigation_summary),
    root_cause = coalesce(@root_cause,root_cause),
    product_impact = coalesce(@product_impact,product_impact),
    batch_impact = coalesce(@batch_impact,batch_impact),
    risk_rating = coalesce(@risk_rating,risk_rating),
    investigation_data = CAST(@investigation_data AS jsonb),
    current_status = 'Under Investigation',
    ai_assisted = coalesce(@ai_assisted,false),
    ai_stage_used = @ai_stage_used
where id = @uid
returning deviation_no,current_status;";

            await using(var cmd = new NpgsqlCommand(sql,conn))
            {
                cmd.Parameters.AddWithValue("uid",deviationUid);
                cmd.Parameters.AddWithValue("qa_owner",DBNull.Value);
                cmd.Parameters.AddWithValue(
                    "qa_owner_employee_id",
                    (object?)Normalize(request.AssignedToEmployeeId) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "qa_owner_name",
                    (object?)Normalize(request.AssignedToName) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "assigned_department",
                    (object?)Normalize(request.AssignedDepartment) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "target_closure_date",
                    (object?)request.TargetClosureDate ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "impact_assessment",
                    (object?)Normalize(request.ImpactAssessment) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "investigation_summary",
                    (object?)mergedInvestigationSummary ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "root_cause",
                    (object?)Normalize(request.ActualCause) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "product_impact",
                    (object?)Normalize(request.ProductImpact) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "batch_impact",
                    (object?)Normalize(request.BatchImpact) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "risk_rating",
                    (object?)Normalize(request.RiskRating) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "investigation_data",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["openingComment"] = Normalize(request.OpeningComment),
                        ["impactAssessment"] = Normalize(request.ImpactAssessment),
                        ["problemStatement"] = Normalize(request.ProblemStatement),
                        ["suspectedCause"] = Normalize(request.SuspectedCause),
                        ["actualCause"] = Normalize(request.ActualCause),
                        ["productImpact"] = Normalize(request.ProductImpact),
                        ["batchImpact"] = Normalize(request.BatchImpact),
                        ["areaImpact"] = Normalize(request.AreaImpact),
                        ["riskRating"] = Normalize(request.RiskRating)
                    })
                );
                cmd.Parameters.AddWithValue(
                    "ai_assisted",
                    (object?)request.AiAssisted ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_stage_used",
                    (object?)Normalize(request.AiStageUsed) ?? DBNull.Value
                );

                await using var reader = await cmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException("Failed to update investigation section.");
                }

                var result = new EnvironmentDeviationSectionUpdateResult
                {
                    DeviationUid = deviationUid,
                    DeviationNo = reader.IsDBNull(0) ? null : reader.GetString(0),
                    CurrentStatus = reader.IsDBNull(1) ? null : reader.GetString(1),
                    Section = "investigation",
                    UpdatedAt = DateTime.UtcNow
                };

                await reader.CloseAsync();

                await UpdateLinkedEventWorkflowStatusAsync(conn,existing.EventUid,"Under Investigation");

                await WriteAuditAsync(
                    conn,
                    existing,
                    "deviation_investigation_update",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["qa_owner"] = Normalize(existing.QaOwner),
                        ["qa_owner_employee_id"] = existing.QaOwnerEmployeeId,
                        ["qa_owner_name"] = existing.QaOwnerName,
                        ["assigned_department"] = existing.AssignedDepartment,
                        ["target_closure_date"] = existing.TargetClosureDate?.ToString("O"),
                        ["impact_assessment"] = existing.ImpactAssessment,
                        ["investigation_summary"] = existing.InvestigationSummary,
                        ["root_cause"] = existing.RootCause,
                        ["product_impact"] = existing.ProductImpact,
                        ["batch_impact"] = existing.BatchImpact,
                        ["risk_rating"] = existing.RiskRating,
                        ["current_status"] = existing.CurrentStatus,
                        ["ai_assisted"] = existing.AiAssisted,
                        ["ai_stage_used"] = existing.AiStageUsed
                    }),
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["qa_owner"] = null,
                        ["qa_owner_employee_id"] = Normalize(request.AssignedToEmployeeId),
                        ["qa_owner_name"] = Normalize(request.AssignedToName),
                        ["assigned_department"] = Normalize(request.AssignedDepartment),
                        ["target_closure_date"] = request.TargetClosureDate?.ToString("O"),
                        ["impact_assessment"] = Normalize(request.ImpactAssessment),
                        ["investigation_summary"] = mergedInvestigationSummary,
                        ["root_cause"] = Normalize(request.ActualCause),
                        ["product_impact"] = Normalize(request.ProductImpact),
                        ["batch_impact"] = Normalize(request.BatchImpact),
                        ["risk_rating"] = Normalize(request.RiskRating),
                        ["current_status"] = "Under Investigation",
                        ["ai_assisted"] = request.AiAssisted,
                        ["ai_stage_used"] = Normalize(request.AiStageUsed)
                    }),
                    "Deviation investigation section updated.",
                    request.OpeningComment,
                    request.AiAssisted,
                    request.AiStageUsed,
                    request.PerformedBy,
                    request.PerformedByEmployeeId,
                    request.PerformedByName,
                    request.SourceModule,
                    request.SourceScreen,
                    request.SourceSystem
                );

                return result;
            }
        }

        public async Task<EnvironmentDeviationSectionUpdateResult> UpdateRootCauseAsync(
            Guid deviationUid,
            EnvironmentDeviationRootCauseUpdateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetDeviationContextAsync(conn,deviationUid);

            if(existing == null)
            {
                throw new InvalidOperationException($"Deviation not found for id '{deviationUid}'.");
            }

            var rootCauseBlock = BuildRootCauseBlock(request);

            const string sql = @"
update public.environment_deviations
set
    root_cause = @root_cause,
    root_cause_data = CAST(@root_cause_data AS jsonb),
    ai_assisted = coalesce(@ai_assisted,false),
    ai_stage_used = @ai_stage_used
where id = @uid
returning deviation_no,current_status;";

            await using(var cmd = new NpgsqlCommand(sql,conn))
            {
                cmd.Parameters.AddWithValue("uid",deviationUid);
                cmd.Parameters.AddWithValue(
                    "root_cause",
                    (object?)rootCauseBlock ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "root_cause_data",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["methodType"] = Normalize(request.MethodType),
                        ["why1"] = Normalize(request.Why1),
                        ["why2"] = Normalize(request.Why2),
                        ["why3"] = Normalize(request.Why3),
                        ["why4"] = Normalize(request.Why4),
                        ["why5"] = Normalize(request.Why5),
                        ["fishboneMan"] = Normalize(request.FishboneMan),
                        ["fishboneMachine"] = Normalize(request.FishboneMachine),
                        ["fishboneMethod"] = Normalize(request.FishboneMethod),
                        ["fishboneMaterial"] = Normalize(request.FishboneMaterial),
                        ["fishboneMeasurement"] = Normalize(request.FishboneMeasurement),
                        ["fishboneEnvironment"] = Normalize(request.FishboneEnvironment),
                        ["timelineNotes"] = Normalize(request.TimelineNotes),
                        ["evidenceNotes"] = Normalize(request.EvidenceNotes)
                    })
                );
                cmd.Parameters.AddWithValue(
                    "ai_assisted",
                    (object?)request.AiAssisted ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_stage_used",
                    (object?)Normalize(request.AiStageUsed) ?? DBNull.Value
                );

                await using var reader = await cmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException("Failed to update root cause section.");
                }

                var result = new EnvironmentDeviationSectionUpdateResult
                {
                    DeviationUid = deviationUid,
                    DeviationNo = reader.IsDBNull(0) ? null : reader.GetString(0),
                    CurrentStatus = reader.IsDBNull(1) ? null : reader.GetString(1),
                    Section = "root_cause",
                    UpdatedAt = DateTime.UtcNow
                };

                await reader.CloseAsync();

                await WriteAuditAsync(
                    conn,
                    existing,
                    "deviation_root_cause_update",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["root_cause"] = existing.RootCause,
                        ["ai_assisted"] = existing.AiAssisted,
                        ["ai_stage_used"] = existing.AiStageUsed
                    }),
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["root_cause"] = rootCauseBlock,
                        ["ai_assisted"] = request.AiAssisted,
                        ["ai_stage_used"] = Normalize(request.AiStageUsed)
                    }),
                    "Deviation root cause section updated.",
                    request.EvidenceNotes,
                    request.AiAssisted,
                    request.AiStageUsed,
                    request.PerformedBy,
                    request.PerformedByEmployeeId,
                    request.PerformedByName,
                    request.SourceModule,
                    request.SourceScreen,
                    request.SourceSystem
                );

                return result;
            }
        }

        public async Task<EnvironmentDeviationSectionUpdateResult> UpdateCapaAsync(
            Guid deviationUid,
            EnvironmentDeviationCapaUpdateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetDeviationContextAsync(conn,deviationUid);

            if(existing == null)
            {
                throw new InvalidOperationException($"Deviation not found for id '{deviationUid}'.");
            }

            const string sql = @"
update public.environment_deviations
set
    corrective_action = @corrective_action,
    preventive_action = @preventive_action,
    capa_data = CAST(@capa_data AS jsonb),
    current_status = 'CAPA In Progress',
    ai_assisted = coalesce(@ai_assisted,false),
    ai_stage_used = @ai_stage_used
where id = @uid
returning deviation_no,current_status;";

            await using(var cmd = new NpgsqlCommand(sql,conn))
            {
                cmd.Parameters.AddWithValue("uid",deviationUid);
                cmd.Parameters.AddWithValue(
                    "corrective_action",
                    (object?)Normalize(request.CorrectiveAction) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "preventive_action",
                    (object?)Normalize(request.PreventiveAction) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "capa_data",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["correctiveAction"] = Normalize(request.CorrectiveAction),
                        ["preventiveAction"] = Normalize(request.PreventiveAction),
                        ["owner"] = Normalize(request.Owner),
                        ["dueDate"] = request.DueDate?.ToString("yyyy-MM-dd"),
                        ["completionDate"] = request.CompletionDate?.ToString("yyyy-MM-dd"),
                        ["effectivenessRequired"] = request.EffectivenessRequired,
                        ["effectivenessReviewDate"] = request.EffectivenessReviewDate?.ToString("yyyy-MM-dd"),
                        ["effectivenessCriteria"] = Normalize(request.EffectivenessCriteria)
                    })
                );
                cmd.Parameters.AddWithValue(
                    "ai_assisted",
                    (object?)request.AiAssisted ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_stage_used",
                    (object?)Normalize(request.AiStageUsed) ?? DBNull.Value
                );

                await using var reader = await cmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException("Failed to update CAPA section.");
                }

                var result = new EnvironmentDeviationSectionUpdateResult
                {
                    DeviationUid = deviationUid,
                    DeviationNo = reader.IsDBNull(0) ? null : reader.GetString(0),
                    CurrentStatus = reader.IsDBNull(1) ? null : reader.GetString(1),
                    Section = "capa",
                    UpdatedAt = DateTime.UtcNow
                };

                await reader.CloseAsync();

                await UpdateLinkedEventWorkflowStatusAsync(conn,existing.EventUid,"CAPA In Progress");

                await WriteAuditAsync(
                    conn,
                    existing,
                    "deviation_capa_update",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["corrective_action"] = existing.CorrectiveAction,
                        ["preventive_action"] = existing.PreventiveAction,
                        ["current_status"] = existing.CurrentStatus,
                        ["ai_assisted"] = existing.AiAssisted,
                        ["ai_stage_used"] = existing.AiStageUsed
                    }),
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["corrective_action"] = Normalize(request.CorrectiveAction),
                        ["preventive_action"] = Normalize(request.PreventiveAction),
                        ["current_status"] = "CAPA In Progress",
                        ["ai_assisted"] = request.AiAssisted,
                        ["ai_stage_used"] = Normalize(request.AiStageUsed)
                    }),
                    "Deviation CAPA section updated.",
                    Normalize(request.EffectivenessCriteria),
                    request.AiAssisted,
                    request.AiStageUsed,
                    request.PerformedBy,
                    request.PerformedByEmployeeId,
                    request.PerformedByName,
                    request.SourceModule,
                    request.SourceScreen,
                    request.SourceSystem
                );

                return result;
            }
        }

        public async Task<EnvironmentDeviationSectionUpdateResult> UpdateClosureAsync(
            Guid deviationUid,
            EnvironmentDeviationClosureUpdateRequest request
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetDeviationContextAsync(conn,deviationUid);

            if(existing == null)
            {
                throw new InvalidOperationException($"Deviation not found for id '{deviationUid}'.");
            }

            var finalClosureNote = Normalize(request.FinalClosureNote) ?? BuildClosureBlock(request);

            const string sql = @"
update public.environment_deviations
set
    normalized_at = @normalized_at,
    final_closure_note = @final_closure_note,
    closure_comment = @closure_comment,
    closure_data = CAST(@closure_data AS jsonb),
    closure_approved_by = @closure_approved_by,
    closure_approved_at = now(),
    closed_at = now(),
    current_status = 'Closed',
    ai_assisted = coalesce(@ai_assisted,false),
    ai_stage_used = @ai_stage_used
where id = @uid
returning deviation_no,current_status;";

            await using(var cmd = new NpgsqlCommand(sql,conn))
            {
                cmd.Parameters.AddWithValue("uid",deviationUid);
                cmd.Parameters.AddWithValue(
                    "normalized_at",
                    (object?)request.NormalizedAt ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "final_closure_note",
                    (object?)finalClosureNote ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "closure_comment",
                    (object?)Normalize(request.ClosureComment) ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "closure_data",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["normalizedAt"] = request.NormalizedAt?.ToString("O"),
                        ["normalizedValue"] = Normalize(request.NormalizedValue),
                        ["investigationCompletedBy"] = Normalize(request.InvestigationCompletedBy),
                        ["qaApprovedBy"] = Normalize(request.QaApprovedBy),
                        ["closureCategory"] = Normalize(request.ClosureCategory),
                        ["finalDisposition"] = Normalize(request.FinalDisposition),
                        ["lessonLearned"] = Normalize(request.LessonLearned),
                        ["finalClosureNote"] = finalClosureNote,
                        ["closureComment"] = Normalize(request.ClosureComment)
                    })
                );
                cmd.Parameters.AddWithValue(
                    "closure_approved_by",
                    (object?)request.PerformedBy ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_assisted",
                    (object?)request.AiAssisted ?? DBNull.Value
                );
                cmd.Parameters.AddWithValue(
                    "ai_stage_used",
                    (object?)Normalize(request.AiStageUsed) ?? DBNull.Value
                );

                await using var reader = await cmd.ExecuteReaderAsync();

                if(!await reader.ReadAsync())
                {
                    throw new InvalidOperationException("Failed to update closure section.");
                }

                var result = new EnvironmentDeviationSectionUpdateResult
                {
                    DeviationUid = deviationUid,
                    DeviationNo = reader.IsDBNull(0) ? null : reader.GetString(0),
                    CurrentStatus = reader.IsDBNull(1) ? null : reader.GetString(1),
                    Section = "closure",
                    UpdatedAt = DateTime.UtcNow
                };

                await reader.CloseAsync();

                await UpdateLinkedEventWorkflowStatusAsync(conn,existing.EventUid,"Closed");

                await WriteAuditAsync(
                    conn,
                    existing,
                    "deviation_closure_update",
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["closure_comment"] = existing.ClosureComment,
                        ["final_closure_note"] = existing.FinalClosureNote,
                        ["current_status"] = existing.CurrentStatus,
                        ["ai_assisted"] = existing.AiAssisted,
                        ["ai_stage_used"] = existing.AiStageUsed
                    }),
                    BuildJson(new Dictionary<string,object?>
                    {
                        ["closure_comment"] = Normalize(request.ClosureComment),
                        ["final_closure_note"] = finalClosureNote,
                        ["current_status"] = "Closed",
                        ["ai_assisted"] = request.AiAssisted,
                        ["ai_stage_used"] = Normalize(request.AiStageUsed)
                    }),
                    "Deviation closure section updated.",
                    request.ClosureComment,
                    request.AiAssisted,
                    request.AiStageUsed,
                    request.PerformedBy,
                    request.PerformedByEmployeeId,
                    request.PerformedByName,
                    request.SourceModule,
                    request.SourceScreen,
                    request.SourceSystem
                );

                return result;
            }
        }

        private async Task<DeviationContextRow?> GetDeviationContextAsync(
            NpgsqlConnection conn,
            Guid deviationUid
        )
        {
            const string sql = @"
select
    d.id,
    d.deviation_no,
    d.current_status,
    d.ai_assisted,
    d.ai_stage_used,
    d.event_uid,
    d.room_uid,
    rm.room_id,
    rm.room_name,
    d.sensor_uid,
    sm.sensor_id,
    d.qa_owner,
    d.qa_owner_employee_id,
    d.qa_owner_name,
    d.assigned_department,
    d.target_closure_date,
    d.impact_assessment,
    d.investigation_summary,
    d.root_cause,
    d.corrective_action,
    d.preventive_action,
    d.closure_comment,
    d.final_closure_note,
    d.product_impact,
    d.batch_impact,
    d.risk_rating
from public.environment_deviations d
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

            return new DeviationContextRow
            {
                DeviationUid = reader.GetGuid(0),
                DeviationNo = reader.IsDBNull(1) ? null : reader.GetString(1),
                CurrentStatus = reader.IsDBNull(2) ? null : reader.GetString(2),
                AiAssisted = reader.IsDBNull(3) ? (bool?)null : reader.GetBoolean(3),
                AiStageUsed = reader.IsDBNull(4) ? null : reader.GetString(4),
                EventUid = reader.IsDBNull(5) ? (Guid?)null : reader.GetGuid(5),
                RoomUid = reader.IsDBNull(6) ? (Guid?)null : reader.GetGuid(6),
                RoomId = reader.IsDBNull(7) ? null : reader.GetString(7),
                RoomName = reader.IsDBNull(8) ? null : reader.GetString(8),
                SensorUid = reader.IsDBNull(9) ? (Guid?)null : reader.GetGuid(9),
                SensorId = reader.IsDBNull(10) ? null : reader.GetString(10),
                QaOwner = reader.IsDBNull(11) ? (Guid?)null : reader.GetGuid(11),
                QaOwnerEmployeeId = reader.IsDBNull(12) ? null : reader.GetString(12),
                QaOwnerName = reader.IsDBNull(13) ? null : reader.GetString(13),
                AssignedDepartment = reader.IsDBNull(14) ? null : reader.GetString(14),
                TargetClosureDate = reader.IsDBNull(15) ? (DateTime?)null : reader.GetDateTime(15),
                ImpactAssessment = reader.IsDBNull(16) ? null : reader.GetString(16),
                InvestigationSummary = reader.IsDBNull(17) ? null : reader.GetString(17),
                RootCause = reader.IsDBNull(18) ? null : reader.GetString(18),
                CorrectiveAction = reader.IsDBNull(19) ? null : reader.GetString(19),
                PreventiveAction = reader.IsDBNull(20) ? null : reader.GetString(20),
                ClosureComment = reader.IsDBNull(21) ? null : reader.GetString(21),
                FinalClosureNote = reader.IsDBNull(22) ? null : reader.GetString(22),
                ProductImpact = reader.IsDBNull(23) ? null : reader.GetString(23),
                BatchImpact = reader.IsDBNull(24) ? null : reader.GetString(24),
                RiskRating = reader.IsDBNull(25) ? null : reader.GetString(25)
            };
        }

        private async Task UpdateLinkedEventWorkflowStatusAsync(
            NpgsqlConnection conn,
            Guid? eventUid,
            string workflowStatus
        )
        {
            if(eventUid == null)
            {
                return;
            }

            var normalizedWorkflowStatus = NormalizeEventWorkflowStatus(workflowStatus);

            const string sql = @"
update public.environment_event_log
set
    workflow_status = @workflow_status,
    updated_at = now()
where event_uid = @event_uid;";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("event_uid",eventUid.Value);
            cmd.Parameters.AddWithValue(
                "workflow_status",
                (object?)normalizedWorkflowStatus ?? DBNull.Value
            );
            await cmd.ExecuteNonQueryAsync();
        }

        private static string NormalizeEventWorkflowStatus(string? value)
        {
            var normalized = Normalize(value);

            return normalized switch
            {
                "Open" => "Open",
                "Acknowledged" => "Acknowledged",
                "Under Investigation" => "Under Investigation",
                "CAPA In Progress" => "CAPA In Progress",
                "QA Review" => "QA Review",
                "Normalized" => "Normalized",
                "Closure Pending" => "Closure Pending",
                "Closed" => "Closed",
                _ => "Under Investigation"
            };
        }

        private async Task WriteAuditAsync(
            NpgsqlConnection conn,
            DeviationContextRow existing,
            string actionType,
            string previousValueJson,
            string newValueJson,
            string reason,
            string? comment,
            bool? aiAssisted,
            string? aiStageUsed,
            Guid? performedBy,
            string? performedByEmployeeId,
            string? performedByName,
            string? sourceModule,
            string? sourceScreen,
            string? sourceSystem
        )
        {
            const string sql = @"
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
    created_at,
    ai_assisted,
    ai_stage_used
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
    now(),
    @ai_assisted,
    @ai_stage_used
);";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("action_type",actionType);
            cmd.Parameters.AddWithValue("action_scope","deviation");
            cmd.Parameters.AddWithValue("room_uid",(object?)existing.RoomUid ?? DBNull.Value);
            cmd.Parameters.AddWithValue("room_id",(object?)existing.RoomId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("room_name",(object?)existing.RoomName ?? DBNull.Value);
            cmd.Parameters.AddWithValue("sensor_uid",(object?)existing.SensorUid ?? DBNull.Value);
            cmd.Parameters.AddWithValue("sensor_id",(object?)existing.SensorId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("previous_value",previousValueJson);
            cmd.Parameters.AddWithValue("new_value",newValueJson);
            cmd.Parameters.AddWithValue("reason",reason);
            cmd.Parameters.AddWithValue("comment",(object?)Normalize(comment) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("performed_by",(object?)performedBy ?? DBNull.Value);
            cmd.Parameters.AddWithValue("performed_by_employee_id",(object?)Normalize(performedByEmployeeId) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("performed_by_name",(object?)Normalize(performedByName) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("source_module",(object?)Normalize(sourceModule) ?? "EnvironmentInvestigation");
            cmd.Parameters.AddWithValue("source_screen",(object?)Normalize(sourceScreen) ?? "Environment Investigation");
            cmd.Parameters.AddWithValue("source_system",(object?)Normalize(sourceSystem) ?? "DigitizerX UI");
            cmd.Parameters.AddWithValue("ai_assisted",(object?)aiAssisted ?? DBNull.Value);
            cmd.Parameters.AddWithValue("ai_stage_used",(object?)Normalize(aiStageUsed) ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }

        private static string? Normalize(string? value)
        {
            if(string.IsNullOrWhiteSpace(value))
            {
                return null;
            }

            return value.Trim();
        }

        private static string? Normalize(Guid? value)
        {
            if(value == null || value == Guid.Empty)
            {
                return null;
            }

            return value.Value.ToString();
        }

        private static string? MergeText(params string?[] values)
        {
            var sb = new StringBuilder();

            foreach(var value in values)
            {
                var normalized = Normalize(value);

                if(string.IsNullOrWhiteSpace(normalized))
                {
                    continue;
                }

                if(sb.Length > 0)
                {
                    sb.AppendLine();
                    sb.AppendLine();
                }

                sb.Append(normalized);
            }

            return sb.Length == 0 ? null : sb.ToString();
        }

        private static string? BuildContainmentBlock(EnvironmentDeviationContainmentUpdateRequest request)
        {
            var sb = new StringBuilder();

            AppendLine(sb,"Initial Containment Action",request.InitialContainmentAction);
            AppendLine(sb,"Production Disposition",request.ProductionDisposition);

            AppendLine(sb,"Door Closure Checked",BoolText(request.DoorClosureChecked));
            AppendLine(sb,"AHU Checked",BoolText(request.AhuChecked));
            AppendLine(sb,"Pressure Cascade Checked",BoolText(request.PressureCascadeChecked));
            AppendLine(sb,"Room Entry Restricted",BoolText(request.RoomEntryRestricted));
            AppendLine(sb,"Material Exposure Assessed",BoolText(request.MaterialExposureAssessed));
            AppendLine(sb,"Supervisor Informed",BoolText(request.SupervisorInformed));

            AppendLine(sb,"Comment",request.Comment);

            return sb.Length == 0 ? null : sb.ToString().Trim();
        }

        private static string? BuildRootCauseBlock(EnvironmentDeviationRootCauseUpdateRequest request)
        {
            var sb = new StringBuilder();

            AppendLine(sb,"Method Type",request.MethodType);

            AppendLine(sb,"Why 1",request.Why1);
            AppendLine(sb,"Why 2",request.Why2);
            AppendLine(sb,"Why 3",request.Why3);
            AppendLine(sb,"Why 4",request.Why4);
            AppendLine(sb,"Why 5",request.Why5);

            AppendLine(sb,"Fishbone - Man",request.FishboneMan);
            AppendLine(sb,"Fishbone - Machine",request.FishboneMachine);
            AppendLine(sb,"Fishbone - Method",request.FishboneMethod);
            AppendLine(sb,"Fishbone - Material",request.FishboneMaterial);
            AppendLine(sb,"Fishbone - Measurement",request.FishboneMeasurement);
            AppendLine(sb,"Fishbone - Environment",request.FishboneEnvironment);

            AppendLine(sb,"Timeline Notes",request.TimelineNotes);
            AppendLine(sb,"Evidence Notes",request.EvidenceNotes);

            return sb.Length == 0 ? null : sb.ToString().Trim();
        }

        private static string? BuildClosureBlock(EnvironmentDeviationClosureUpdateRequest request)
        {
            var sb = new StringBuilder();

            AppendLine(sb,"Normalized Value",request.NormalizedValue);
            AppendLine(sb,"Investigation Completed By",request.InvestigationCompletedBy);
            AppendLine(sb,"QA Approved By",request.QaApprovedBy);
            AppendLine(sb,"Closure Category",request.ClosureCategory);
            AppendLine(sb,"Final Disposition",request.FinalDisposition);
            AppendLine(sb,"Lesson Learned",request.LessonLearned);

            return sb.Length == 0 ? null : sb.ToString().Trim();
        }

        private static void AppendLine(StringBuilder sb,string label,string? value)
        {
            var normalized = Normalize(value);
            if(string.IsNullOrWhiteSpace(normalized))
            {
                return;
            }

            if(sb.Length > 0)
            {
                sb.AppendLine();
            }

            sb.Append(label);
            sb.Append(": ");
            sb.Append(normalized);
        }

        private static string? BoolText(bool? value)
        {
            if(value == null)
            {
                return null;
            }

            return value.Value ? "Yes" : "No";
        }

        private static string BuildJson(IDictionary<string,object?> data)
        {
            return JsonSerializer.Serialize(data,JsonOptions);
        }

        private sealed class DeviationContextRow
        {
            public Guid DeviationUid { get; set; }
            public string? DeviationNo { get; set; }
            public string? CurrentStatus { get; set; }
            public bool? AiAssisted { get; set; }
            public string? AiStageUsed { get; set; }
            public Guid? EventUid { get; set; }
            public Guid? RoomUid { get; set; }
            public string? RoomId { get; set; }
            public string? RoomName { get; set; }
            public Guid? SensorUid { get; set; }
            public string? SensorId { get; set; }
            public Guid? QaOwner { get; set; }
            public string? QaOwnerEmployeeId { get; set; }
            public string? QaOwnerName { get; set; }
            public string? AssignedDepartment { get; set; }
            public DateTime? TargetClosureDate { get; set; }
            public string? ImpactAssessment { get; set; }
            public string? InvestigationSummary { get; set; }
            public string? RootCause { get; set; }
            public string? CorrectiveAction { get; set; }
            public string? PreventiveAction { get; set; }
            public string? ClosureComment { get; set; }
            public string? FinalClosureNote { get; set; }
            public string? ProductImpact { get; set; }
            public string? BatchImpact { get; set; }
            public string? RiskRating { get; set; }
        }
    }
}