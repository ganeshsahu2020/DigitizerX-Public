using System;
using System.Globalization;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;

namespace DigitizerX.Gateway.Api.Services
{
    public sealed class EnvironmentDeviationAiDraftService : IEnvironmentDeviationAiDraftService
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true
        };

        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IEnvironmentDeviationQueryService _environmentDeviationQueryService;

        public EnvironmentDeviationAiDraftService(
            IHttpClientFactory httpClientFactory,
            IEnvironmentDeviationQueryService environmentDeviationQueryService
        )
        {
            _httpClientFactory = httpClientFactory;
            _environmentDeviationQueryService = environmentDeviationQueryService;
        }

        public async Task<EnvironmentDeviationAiDraftResponse> GenerateDraftAsync(
            EnvironmentDeviationAiDraftRequest request,
            CancellationToken cancellationToken = default
        )
        {
            if(request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            var stage = NormalizeStage(request.Stage);
            var groundedRequest = await BuildGroundedRequestAsync(request,cancellationToken);

            try
            {
                var schema = BuildStageSchema(stage);
                var systemPrompt = BuildSystemPrompt(stage);
                var userPrompt = BuildUserPrompt(groundedRequest,stage);

                var payload = new
                {
                    model = "gpt-5.1-mini",
                    input = new object[]
                    {
                        new
                        {
                            role = "system",
                            content = new object[]
                            {
                                new
                                {
                                    type = "input_text",
                                    text = systemPrompt
                                }
                            }
                        },
                        new
                        {
                            role = "user",
                            content = new object[]
                            {
                                new
                                {
                                    type = "input_text",
                                    text = userPrompt
                                }
                            }
                        }
                    },
                    text = new
                    {
                        format = new
                        {
                            type = "json_schema",
                            name = $"environment_deviation_{stage.Replace("-","_")}",
                            strict = true,
                            schema
                        }
                    }
                };

                var client = _httpClientFactory.CreateClient("OpenAI");

                using var httpResponse = await client.PostAsJsonAsync(
                    "responses",
                    payload,
                    cancellationToken
                );

                var raw = await httpResponse.Content.ReadAsStringAsync(cancellationToken);

                if(!httpResponse.IsSuccessStatusCode)
                {
                    return BuildFallbackResponse(
                        groundedRequest,
                        stage,
                        $"OpenAI call failed: {(int)httpResponse.StatusCode} {httpResponse.ReasonPhrase}. Falling back to template engine."
                    );
                }

                using var document = JsonDocument.Parse(raw);
                var parsedJson = ExtractStructuredJson(document.RootElement);

                if(string.IsNullOrWhiteSpace(parsedJson))
                {
                    return BuildFallbackResponse(
                        groundedRequest,
                        stage,
                        "OpenAI returned no structured JSON. Falling back to template engine."
                    );
                }

                var draft = JsonSerializer.Deserialize<EnvironmentDeviationAiDraftFields>(
                    parsedJson,
                    JsonOptions
                ) ?? new EnvironmentDeviationAiDraftFields();

                draft = EnsureMinimumDraftShape(draft,groundedRequest,stage);

                return new EnvironmentDeviationAiDraftResponse
                {
                    Success = true,
                    Stage = stage,
                    GeneratedAt = DateTimeOffset.UtcNow,
                    Provider = "openai",
                    Model = "gpt-5.1-mini",
                    Draft = draft
                };
            }
            catch(Exception ex)
            {
                return BuildFallbackResponse(
                    groundedRequest,
                    stage,
                    $"OpenAI unavailable. Using template fallback. {ex.Message}"
                );
            }
        }

        private async Task<EnvironmentDeviationAiDraftRequest> BuildGroundedRequestAsync(
            EnvironmentDeviationAiDraftRequest request,
            CancellationToken cancellationToken
        )
        {
            _ = cancellationToken;

            var grounded = CloneRequest(request);

            var deviationUid = Normalize(request.DeviationUid);
            if(string.IsNullOrWhiteSpace(deviationUid) || !Guid.TryParse(deviationUid,out var parsedDeviationUid))
            {
                return grounded;
            }

            var workspace = await _environmentDeviationQueryService.GetByDeviationUidAsync(parsedDeviationUid);
            if(workspace == null)
            {
                return grounded;
            }

            var containment = ParseSection<ContainmentDataBlock>(workspace.ContainmentDataJson);
            var investigation = ParseSection<InvestigationDataBlock>(workspace.InvestigationDataJson);
            var rootCause = ParseSection<RootCauseDataBlock>(workspace.RootCauseDataJson);
            var capa = ParseSection<CapaDataBlock>(workspace.CapaDataJson);
            var closure = ParseSection<ClosureDataBlock>(workspace.ClosureDataJson);
            var report = ParseSection<ReportDataBlock>(workspace.ReportDataJson);

            grounded.DeviationUid = workspace.DeviationUid.ToString();
            grounded.EventUid = workspace.EventUid?.ToString() ?? grounded.EventUid;
            grounded.RoomId = Coalesce(workspace.RoomId,grounded.RoomId);
            grounded.RoomName = Coalesce(workspace.RoomName,grounded.RoomName);
            grounded.SensorId = Coalesce(workspace.SensorId,grounded.SensorId);
            grounded.EventType = Coalesce(workspace.EventType,grounded.EventType);
            grounded.EventStatus = Coalesce(workspace.CurrentStatus,workspace.EventStatus,grounded.EventStatus);
            grounded.AlertType = Coalesce(workspace.AlertType,grounded.AlertType);
            grounded.AlertSeverity = Coalesce(workspace.AlertSeverity,workspace.Severity,grounded.AlertSeverity);
            grounded.ParameterType = Coalesce(
                grounded.ParameterType,
                NormalizeParameterType(workspace.ParameterName,workspace.AlertType)
            );
            grounded.ActualValue = Coalesce(workspace.ActualValue,grounded.ActualValue);
            grounded.ActualUnit = Coalesce(workspace.ActualUnit,grounded.ActualUnit);
            grounded.LimitValue = Coalesce(workspace.LimitValue,grounded.LimitValue);
            grounded.LimitUnit = Coalesce(workspace.LimitUnit,grounded.LimitUnit);
            grounded.EventStartedAt = Coalesce(ToDateTimeOffset(workspace.OpenedAt),grounded.EventStartedAt);
            grounded.EventEndedAt = Coalesce(ToDateTimeOffset(workspace.ClosedAt),grounded.EventEndedAt);
            grounded.EventDurationMinutes = Coalesce(
                grounded.EventDurationMinutes,
                CalculateDurationMinutes(workspace.OpenedAt,workspace.ClosedAt)
            );
            grounded.Acknowledged = workspace.AcknowledgedAt != null || grounded.Acknowledged;
            grounded.AcknowledgedByEmployeeId = Coalesce(workspace.AcknowledgedByEmployeeId,grounded.AcknowledgedByEmployeeId);
            grounded.AssignedDepartment = Coalesce(workspace.AssignedDepartment,grounded.AssignedDepartment);
            grounded.AssignedToEmployeeId = Coalesce(workspace.AssignedToEmployeeId,grounded.AssignedToEmployeeId);
            grounded.AssignedToName = Coalesce(workspace.AssignedToName,grounded.AssignedToName);
            grounded.TargetClosureDate = Coalesce(ToDateOnly(workspace.TargetClosureDate),grounded.TargetClosureDate);
            grounded.InvestigationSummary = Coalesce(workspace.InvestigationSummary,grounded.InvestigationSummary);
            grounded.RootCause = Coalesce(workspace.RootCause,grounded.RootCause);
            grounded.CorrectiveAction = Coalesce(workspace.CorrectiveAction,grounded.CorrectiveAction);
            grounded.PreventiveAction = Coalesce(workspace.PreventiveAction,grounded.PreventiveAction);
            grounded.ImpactAssessment = Coalesce(workspace.ImpactAssessment,grounded.ImpactAssessment);
            grounded.ProductImpact = Coalesce(workspace.ProductImpact,grounded.ProductImpact);
            grounded.BatchImpact = Coalesce(workspace.BatchImpact,grounded.BatchImpact);
            grounded.RiskRating = Coalesce(workspace.RiskRating,grounded.RiskRating);
            grounded.FinalClosureNote = Coalesce(workspace.FinalClosureNote,grounded.FinalClosureNote);
            grounded.ClosureComment = Coalesce(workspace.ClosureComment,grounded.ClosureComment);
            grounded.AiInitialAssessment = Coalesce(workspace.AiInitialAssessment,grounded.AiInitialAssessment);
            grounded.LimitSnapshotJson = Coalesce(workspace.LimitSnapshotJson,grounded.LimitSnapshotJson);
            grounded.ContainmentDataJson = Coalesce(workspace.ContainmentDataJson,grounded.ContainmentDataJson);
            grounded.InvestigationDataJson = Coalesce(workspace.InvestigationDataJson,grounded.InvestigationDataJson);
            grounded.RootCauseDataJson = Coalesce(workspace.RootCauseDataJson,grounded.RootCauseDataJson);
            grounded.CapaDataJson = Coalesce(workspace.CapaDataJson,grounded.CapaDataJson);
            grounded.ClosureDataJson = Coalesce(workspace.ClosureDataJson,grounded.ClosureDataJson);
            grounded.ReportDataJson = Coalesce(workspace.ReportDataJson,grounded.ReportDataJson);

            var additionalContext = BuildGroundedAdditionalContext(
                workspace,
                containment,
                investigation,
                rootCause,
                capa,
                closure,
                report,
                request.AdditionalContext
            );

            grounded.AdditionalContext = additionalContext;

            return grounded;
        }

        private static EnvironmentDeviationAiDraftRequest CloneRequest(EnvironmentDeviationAiDraftRequest request)
        {
            return new EnvironmentDeviationAiDraftRequest
            {
                Stage = request.Stage,
                EventUid = request.EventUid,
                DeviationUid = request.DeviationUid,
                RoomId = request.RoomId,
                RoomName = request.RoomName,
                RoomCategory = request.RoomCategory,
                SensorId = request.SensorId,
                EventType = request.EventType,
                EventStatus = request.EventStatus,
                AlertType = request.AlertType,
                AlertSeverity = request.AlertSeverity,
                ParameterType = request.ParameterType,
                ActualValue = request.ActualValue,
                ActualUnit = request.ActualUnit,
                LimitValue = request.LimitValue,
                LimitUnit = request.LimitUnit,
                EventStartedAt = request.EventStartedAt,
                EventEndedAt = request.EventEndedAt,
                EventDurationMinutes = request.EventDurationMinutes,
                Acknowledged = request.Acknowledged,
                AcknowledgedByEmployeeId = request.AcknowledgedByEmployeeId,
                Source = request.Source,
                AssignedDepartment = request.AssignedDepartment,
                AssignedToEmployeeId = request.AssignedToEmployeeId,
                AssignedToName = request.AssignedToName,
                TargetClosureDate = request.TargetClosureDate,
                InvestigationSummary = request.InvestigationSummary,
                RootCause = request.RootCause,
                CorrectiveAction = request.CorrectiveAction,
                PreventiveAction = request.PreventiveAction,
                ImpactAssessment = request.ImpactAssessment,
                ProductImpact = request.ProductImpact,
                BatchImpact = request.BatchImpact,
                RiskRating = request.RiskRating,
                FinalClosureNote = request.FinalClosureNote,
                ClosureComment = request.ClosureComment,
                AiInitialAssessment = request.AiInitialAssessment,
                LimitSnapshotJson = request.LimitSnapshotJson,
                ContainmentDataJson = request.ContainmentDataJson,
                InvestigationDataJson = request.InvestigationDataJson,
                RootCauseDataJson = request.RootCauseDataJson,
                CapaDataJson = request.CapaDataJson,
                ClosureDataJson = request.ClosureDataJson,
                ReportDataJson = request.ReportDataJson,
                AdditionalContext = request.AdditionalContext
            };
        }

        private static string NormalizeStage(string? stage)
        {
            var normalized = (stage ?? string.Empty).Trim().ToLowerInvariant();

            return normalized switch
            {
                "initial-investigation" => "initial-investigation",
                "containment" => "containment",
                "investigation" => "investigation",
                "root-cause" => "root-cause",
                "capa" => "capa",
                "closure" => "closure",
                "report-summary" => "report-summary",
                _ => "initial-investigation"
            };
        }

        private static string BuildSystemPrompt(string stage)
        {
            return stage switch
            {
                "containment" => """
You are a GMP-compliant pharmaceutical deviation investigator generating containment text.

Your job:
- produce practical immediate containment actions for a real pharma operation
- align with cleanroom / HVAC / access control / material protection / supervisor escalation
- use concise, audit-ready language
- do not invent names, approvals, batch numbers, or unsupported facts
- if grounded data suggests a saved action already exists, keep the output aligned with it
- return only valid JSON matching the schema
""",
                "investigation" => """
You are a GMP-compliant pharmaceutical investigation specialist generating formal investigation content.

Your job:
- write realistic pharma investigation language
- distinguish observation, suspected cause, actual cause, and impact
- if the actual cause is not confirmed, clearly say it remains under investigation
- include room, process, product, batch, and area impact thinking appropriate for regulated manufacturing
- do not invent unsupported facts, approvals, or names
- return only valid JSON matching the schema
""",
                "root-cause" => """
You are a pharmaceutical GMP root-cause investigation specialist.

Your job:
- generate a structured 5 Whys and fishbone-style draft for an environmental deviation
- make each Why progressive and non-repetitive
- move from symptom to system-level cause
- use realistic pharma causes such as HVAC instability, maintenance gap, SOP weakness, training gap, response delay, access discipline failure, calibration concern, or monitoring-control weakness
- do not leave why1 to why5 blank
- do not invent unsupported facts, names, or approvals
- if the real cause is not proven, keep actualCause cautious but useful
- return only valid JSON matching the schema
""",
                "capa" => """
You are a pharmaceutical GMP CAPA specialist.

Your job:
- generate practical, audit-ready CAPA content
- make corrective action immediate and specific
- make preventive action systemic and recurrence-focused
- include realistic pharma operations thinking: HVAC review, preventive maintenance, SOP revision, retraining, escalation workflow, engineering review, alarm response, monitoring trend review
- write stronger and more useful CAPA than generic placeholders
- do not invent unsupported owners, approvals, or dates
- if no exact owner is provided, use a functional owner such as QA / Engineering
- return only valid JSON matching the schema
""",
                "closure" => """
You are a GMP-compliant pharmaceutical deviation closure specialist.

Your job:
- write realistic closure text suitable for QA review
- focus on normalization, investigation completion, disposition, learning, and closure comments
- do not claim approval or completion unless the context supports it
- do not invent unsupported names, dates, or approvals
- return only valid JSON matching the schema
""",
                "report-summary" => """
You are a pharmaceutical GMP report writer.

Your job:
- create a concise but useful report summary for deviation review
- integrate chronology, impact, root cause, CAPA, and closure thinking
- keep it formal, practical, and audit-ready
- do not invent unsupported facts, names, or approvals
- return only valid JSON matching the schema
""",
                _ => """
You are a GMP-compliant pharmaceutical deviation investigator generating initial investigation text.

Your job:
- produce realistic initial investigation language for an environmental excursion
- include opening comment, containment, impact, problem statement, and suspected cause
- keep causes preliminary unless clearly confirmed
- do not invent unsupported facts, names, or approvals
- return only valid JSON matching the schema
"""
            };
        }

        private static string BuildUserPrompt(EnvironmentDeviationAiDraftRequest request,string stage)
        {
            var sb = new StringBuilder();

            sb.AppendLine("Generate draft content for the following grounded pharmaceutical environmental deviation context.");
            sb.AppendLine("Use only supported facts from the context below.");
            sb.AppendLine("If data is missing, produce cautious, professional GMP wording rather than leaving fields blank.");
            sb.AppendLine();

            sb.AppendLine($"Stage: {stage}");
            sb.AppendLine($"Deviation UID: {Safe(request.DeviationUid)}");
            sb.AppendLine($"Event UID: {Safe(request.EventUid)}");
            sb.AppendLine($"Room ID: {Safe(request.RoomId)}");
            sb.AppendLine($"Room Name: {Safe(request.RoomName)}");
            sb.AppendLine($"Room Category: {Safe(request.RoomCategory)}");
            sb.AppendLine($"Sensor ID: {Safe(request.SensorId)}");
            sb.AppendLine($"Event Type: {Safe(request.EventType)}");
            sb.AppendLine($"Event Status: {Safe(request.EventStatus)}");
            sb.AppendLine($"Alert Type: {Safe(request.AlertType)}");
            sb.AppendLine($"Alert Severity: {Safe(request.AlertSeverity)}");
            sb.AppendLine($"Parameter Type: {Safe(request.ParameterType)}");
            sb.AppendLine($"Actual Value: {FormatNumber(request.ActualValue)} {SafeUnit(request.ActualUnit)}");
            sb.AppendLine($"Limit Value: {FormatNumber(request.LimitValue)} {SafeUnit(request.LimitUnit)}");
            sb.AppendLine($"Event Started At: {request.EventStartedAt?.ToString("O") ?? "N/A"}");
            sb.AppendLine($"Event Ended At: {request.EventEndedAt?.ToString("O") ?? "N/A"}");
            sb.AppendLine($"Event Duration Minutes: {request.EventDurationMinutes?.ToString(CultureInfo.InvariantCulture) ?? "N/A"}");
            sb.AppendLine($"Acknowledged: {request.Acknowledged}");
            sb.AppendLine($"Acknowledged By Employee ID: {Safe(request.AcknowledgedByEmployeeId)}");
            sb.AppendLine($"Assigned Department: {Safe(request.AssignedDepartment)}");
            sb.AppendLine($"Assigned To Employee ID: {Safe(request.AssignedToEmployeeId)}");
            sb.AppendLine($"Assigned To Name: {Safe(request.AssignedToName)}");
            sb.AppendLine($"Target Closure Date: {request.TargetClosureDate?.ToString("yyyy-MM-dd") ?? "N/A"}");
            sb.AppendLine($"Existing Investigation Summary: {SafeLongText(request.InvestigationSummary)}");
            sb.AppendLine($"Existing Root Cause: {SafeLongText(request.RootCause)}");
            sb.AppendLine($"Existing Corrective Action: {SafeLongText(request.CorrectiveAction)}");
            sb.AppendLine($"Existing Preventive Action: {SafeLongText(request.PreventiveAction)}");
            sb.AppendLine($"Existing Impact Assessment: {SafeLongText(request.ImpactAssessment)}");
            sb.AppendLine($"Existing Product Impact: {SafeLongText(request.ProductImpact)}");
            sb.AppendLine($"Existing Batch Impact: {SafeLongText(request.BatchImpact)}");
            sb.AppendLine($"Existing Risk Rating: {Safe(request.RiskRating)}");
            sb.AppendLine($"Existing Final Closure Note: {SafeLongText(request.FinalClosureNote)}");
            sb.AppendLine($"Existing Closure Comment: {SafeLongText(request.ClosureComment)}");
            sb.AppendLine();
            sb.AppendLine("Grounded Additional Context:");
            sb.AppendLine(SafeLongText(request.AdditionalContext));
            sb.AppendLine();

            switch(stage)
            {
                case "root-cause":
                    sb.AppendLine("Stage-specific instruction:");
                    sb.AppendLine("- Populate why1 through why5 with meaningful progressive causes.");
                    sb.AppendLine("- Use methodType = 5whys unless the context strongly indicates another method.");
                    sb.AppendLine("- Populate evidenceNotes with practical review points such as trend review, AHU/HVAC status, access log review, calibration check, or engineering verification.");
                    break;

                case "capa":
                    sb.AppendLine("Stage-specific instruction:");
                    sb.AppendLine("- Produce stronger pharma CAPA content, not generic filler.");
                    sb.AppendLine("- Corrective action should address immediate restoration and control.");
                    sb.AppendLine("- Preventive action should address recurrence reduction through systems, SOP, engineering, maintenance, training, or monitoring.");
                    sb.AppendLine("- If owner is not known, use QA / Engineering.");
                    sb.AppendLine("- If effectiveness verification is appropriate, set effectivenessRequired to true.");
                    break;

                case "closure":
                    sb.AppendLine("Stage-specific instruction:");
                    sb.AppendLine("- Write closure in a QA-review style.");
                    sb.AppendLine("- Keep approval fields cautious if unsupported.");
                    break;
            }

            return sb.ToString();
        }

        private static object BuildStageSchema(string stage)
        {
            return stage switch
            {
                "containment" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        initialContainmentAction = new { type = "string" },
                        productionDisposition = new { type = "string" },
                        containmentComment = new { type = "string" }
                    },
                    required = new[]
                    {
                        "initialContainmentAction",
                        "productionDisposition",
                        "containmentComment"
                    }
                },
                "investigation" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        openingComment = new { type = "string" },
                        impactAssessment = new { type = "string" },
                        problemStatement = new { type = "string" },
                        suspectedCause = new { type = "string" },
                        actualCause = new { type = "string" },
                        productImpact = new { type = "string" },
                        batchImpact = new { type = "string" },
                        areaImpact = new { type = "string" },
                        riskRating = new { type = "string" }
                    },
                    required = new[]
                    {
                        "openingComment",
                        "impactAssessment",
                        "problemStatement",
                        "suspectedCause",
                        "actualCause",
                        "productImpact",
                        "batchImpact",
                        "areaImpact",
                        "riskRating"
                    }
                },
                "root-cause" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        methodType = new { type = "string" },
                        why1 = new { type = "string" },
                        why2 = new { type = "string" },
                        why3 = new { type = "string" },
                        why4 = new { type = "string" },
                        why5 = new { type = "string" },
                        fishboneMan = new { type = "string" },
                        fishboneMachine = new { type = "string" },
                        fishboneMethod = new { type = "string" },
                        fishboneMaterial = new { type = "string" },
                        fishboneMeasurement = new { type = "string" },
                        fishboneEnvironment = new { type = "string" },
                        timelineNotes = new { type = "string" },
                        evidenceNotes = new { type = "string" },
                        suspectedCause = new { type = "string" },
                        actualCause = new { type = "string" }
                    },
                    required = new[]
                    {
                        "methodType",
                        "why1",
                        "why2",
                        "why3",
                        "why4",
                        "why5",
                        "fishboneMan",
                        "fishboneMachine",
                        "fishboneMethod",
                        "fishboneMaterial",
                        "fishboneMeasurement",
                        "fishboneEnvironment",
                        "timelineNotes",
                        "evidenceNotes",
                        "suspectedCause",
                        "actualCause"
                    }
                },
                "capa" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        correctiveAction = new { type = "string" },
                        preventiveAction = new { type = "string" },
                        capaOwner = new { type = "string" },
                        dueDate = new { type = "string" },
                        completionDate = new { type = "string" },
                        effectivenessRequired = new { type = "boolean" },
                        effectivenessReviewDate = new { type = "string" },
                        effectivenessCriteria = new { type = "string" }
                    },
                    required = new[]
                    {
                        "correctiveAction",
                        "preventiveAction",
                        "capaOwner",
                        "dueDate",
                        "completionDate",
                        "effectivenessRequired",
                        "effectivenessReviewDate",
                        "effectivenessCriteria"
                    }
                },
                "closure" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        normalizedValue = new { type = "string" },
                        investigationCompletedBy = new { type = "string" },
                        qaApprovedBy = new { type = "string" },
                        closureCategory = new { type = "string" },
                        finalDisposition = new { type = "string" },
                        lessonLearned = new { type = "string" },
                        finalClosureNote = new { type = "string" },
                        closureComment = new { type = "string" }
                    },
                    required = new[]
                    {
                        "normalizedValue",
                        "investigationCompletedBy",
                        "qaApprovedBy",
                        "closureCategory",
                        "finalDisposition",
                        "lessonLearned",
                        "finalClosureNote",
                        "closureComment"
                    }
                },
                "report-summary" => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        executiveSummary = new { type = "string" },
                        chronology = new { type = "string" },
                        impactConclusion = new { type = "string" },
                        rootCauseConclusion = new { type = "string" },
                        capaSummary = new { type = "string" },
                        closureSummary = new { type = "string" },
                        aiSummary = new { type = "string" }
                    },
                    required = new[]
                    {
                        "executiveSummary",
                        "chronology",
                        "impactConclusion",
                        "rootCauseConclusion",
                        "capaSummary",
                        "closureSummary",
                        "aiSummary"
                    }
                },
                _ => new
                {
                    type = "object",
                    additionalProperties = false,
                    properties = new
                    {
                        openingComment = new { type = "string" },
                        initialContainmentAction = new { type = "string" },
                        impactAssessment = new { type = "string" },
                        problemStatement = new { type = "string" },
                        suspectedCause = new { type = "string" }
                    },
                    required = new[]
                    {
                        "openingComment",
                        "initialContainmentAction",
                        "impactAssessment",
                        "problemStatement",
                        "suspectedCause"
                    }
                }
            };
        }

        private static string? ExtractStructuredJson(JsonElement root)
        {
            if(root.TryGetProperty("output_text",out var outputText) && outputText.ValueKind == JsonValueKind.String)
            {
                return TryExtractJsonObject(outputText.GetString());
            }

            if(root.TryGetProperty("output",out var output) && output.ValueKind == JsonValueKind.Array)
            {
                foreach(var item in output.EnumerateArray())
                {
                    if(item.TryGetProperty("content",out var content) && content.ValueKind == JsonValueKind.Array)
                    {
                        foreach(var contentItem in content.EnumerateArray())
                        {
                            if(contentItem.TryGetProperty("text",out var textNode) && textNode.ValueKind == JsonValueKind.String)
                            {
                                var extracted = TryExtractJsonObject(textNode.GetString());
                                if(!string.IsNullOrWhiteSpace(extracted))
                                {
                                    return extracted;
                                }
                            }
                        }
                    }
                }
            }

            return null;
        }

        private static string? TryExtractJsonObject(string? value)
        {
            if(string.IsNullOrWhiteSpace(value))
            {
                return null;
            }

            var trimmed = value.Trim();

            if(trimmed.StartsWith("{") && trimmed.EndsWith("}"))
            {
                return trimmed;
            }

            var start = trimmed.IndexOf('{');
            var end = trimmed.LastIndexOf('}');

            if(start >= 0 && end > start)
            {
                return trimmed.Substring(start,end - start + 1);
            }

            return null;
        }

        private static EnvironmentDeviationAiDraftResponse BuildFallbackResponse(
            EnvironmentDeviationAiDraftRequest request,
            string stage,
            string reason
        )
        {
            var response = new EnvironmentDeviationAiDraftResponse
            {
                Success = true,
                Stage = stage,
                GeneratedAt = DateTimeOffset.UtcNow,
                Provider = "template-engine",
                Model = "digitizerx-env-draft-v2",
                Draft = stage switch
                {
                    "initial-investigation" => BuildInitialInvestigationDraft(request),
                    "containment" => BuildContainmentDraft(request),
                    "investigation" => BuildDetailedInvestigationDraft(request),
                    "root-cause" => BuildRootCauseDraft(request),
                    "capa" => BuildCapaDraft(request),
                    "closure" => BuildClosureDraft(request),
                    "report-summary" => BuildReportSummaryDraft(request),
                    _ => BuildInitialInvestigationDraft(request)
                }
            };

            if(stage == "report-summary")
            {
                response.Draft.AiSummary = string.IsNullOrWhiteSpace(response.Draft.AiSummary)
                    ? reason
                    : $"{response.Draft.AiSummary} ({reason})";
            }

            return response;
        }

        private static EnvironmentDeviationAiDraftFields EnsureMinimumDraftShape(
            EnvironmentDeviationAiDraftFields draft,
            EnvironmentDeviationAiDraftRequest request,
            string stage
        )
        {
            draft ??= new EnvironmentDeviationAiDraftFields();

            switch(stage)
            {
                case "root-cause":
                    draft.MethodType = Coalesce(draft.MethodType,"5whys");
                    draft.Why1 = Coalesce(draft.Why1,BuildRootCauseDraft(request).Why1);
                    draft.Why2 = Coalesce(draft.Why2,BuildRootCauseDraft(request).Why2);
                    draft.Why3 = Coalesce(draft.Why3,BuildRootCauseDraft(request).Why3);
                    draft.Why4 = Coalesce(draft.Why4,BuildRootCauseDraft(request).Why4);
                    draft.Why5 = Coalesce(draft.Why5,BuildRootCauseDraft(request).Why5);
                    draft.EvidenceNotes = Coalesce(draft.EvidenceNotes,BuildRootCauseDraft(request).EvidenceNotes);
                    draft.FishboneMan = Coalesce(draft.FishboneMan,BuildRootCauseDraft(request).FishboneMan);
                    draft.FishboneMachine = Coalesce(draft.FishboneMachine,BuildRootCauseDraft(request).FishboneMachine);
                    draft.FishboneMethod = Coalesce(draft.FishboneMethod,BuildRootCauseDraft(request).FishboneMethod);
                    draft.FishboneMaterial = Coalesce(draft.FishboneMaterial,BuildRootCauseDraft(request).FishboneMaterial);
                    draft.FishboneMeasurement = Coalesce(draft.FishboneMeasurement,BuildRootCauseDraft(request).FishboneMeasurement);
                    draft.FishboneEnvironment = Coalesce(draft.FishboneEnvironment,BuildRootCauseDraft(request).FishboneEnvironment);
                    draft.TimelineNotes = Coalesce(draft.TimelineNotes,BuildRootCauseDraft(request).TimelineNotes);
                    draft.SuspectedCause = Coalesce(draft.SuspectedCause,BuildRootCauseDraft(request).SuspectedCause);
                    draft.ActualCause = Coalesce(draft.ActualCause,BuildRootCauseDraft(request).ActualCause);
                    break;

                case "capa":
                    draft.CorrectiveAction = Coalesce(draft.CorrectiveAction,BuildCapaDraft(request).CorrectiveAction);
                    draft.PreventiveAction = Coalesce(draft.PreventiveAction,BuildCapaDraft(request).PreventiveAction);
                    draft.CapaOwner = Coalesce(draft.CapaOwner,BuildCapaDraft(request).CapaOwner);
                    draft.DueDate = Coalesce(draft.DueDate,BuildCapaDraft(request).DueDate);
                    draft.CompletionDate = Coalesce(draft.CompletionDate,BuildCapaDraft(request).CompletionDate);
                    draft.EffectivenessRequired ??= BuildCapaDraft(request).EffectivenessRequired;
                    draft.EffectivenessReviewDate = Coalesce(draft.EffectivenessReviewDate,BuildCapaDraft(request).EffectivenessReviewDate);
                    draft.EffectivenessCriteria = Coalesce(draft.EffectivenessCriteria,BuildCapaDraft(request).EffectivenessCriteria);
                    break;

                case "containment":
                    draft.InitialContainmentAction = Coalesce(draft.InitialContainmentAction,BuildContainmentDraft(request).InitialContainmentAction);
                    draft.ProductionDisposition = Coalesce(draft.ProductionDisposition,BuildContainmentDraft(request).ProductionDisposition);
                    draft.ContainmentComment = Coalesce(draft.ContainmentComment,BuildContainmentDraft(request).ContainmentComment);
                    break;

                case "investigation":
                    var inv = BuildDetailedInvestigationDraft(request);
                    draft.OpeningComment = Coalesce(draft.OpeningComment,inv.OpeningComment);
                    draft.ImpactAssessment = Coalesce(draft.ImpactAssessment,inv.ImpactAssessment);
                    draft.ProblemStatement = Coalesce(draft.ProblemStatement,inv.ProblemStatement);
                    draft.SuspectedCause = Coalesce(draft.SuspectedCause,inv.SuspectedCause);
                    draft.ActualCause = Coalesce(draft.ActualCause,inv.ActualCause);
                    draft.ProductImpact = Coalesce(draft.ProductImpact,inv.ProductImpact);
                    draft.BatchImpact = Coalesce(draft.BatchImpact,inv.BatchImpact);
                    draft.AreaImpact = Coalesce(draft.AreaImpact,inv.AreaImpact);
                    draft.RiskRating = Coalesce(draft.RiskRating,inv.RiskRating);
                    break;

                case "closure":
                    var closure = BuildClosureDraft(request);
                    draft.NormalizedValue = Coalesce(draft.NormalizedValue,closure.NormalizedValue);
                    draft.InvestigationCompletedBy = Coalesce(draft.InvestigationCompletedBy,closure.InvestigationCompletedBy);
                    draft.QaApprovedBy = Coalesce(draft.QaApprovedBy,closure.QaApprovedBy);
                    draft.ClosureCategory = Coalesce(draft.ClosureCategory,closure.ClosureCategory);
                    draft.FinalDisposition = Coalesce(draft.FinalDisposition,closure.FinalDisposition);
                    draft.LessonLearned = Coalesce(draft.LessonLearned,closure.LessonLearned);
                    draft.FinalClosureNote = Coalesce(draft.FinalClosureNote,closure.FinalClosureNote);
                    draft.ClosureComment = Coalesce(draft.ClosureComment,closure.ClosureComment);
                    break;

                case "report-summary":
                    var report = BuildReportSummaryDraft(request);
                    draft.ExecutiveSummary = Coalesce(draft.ExecutiveSummary,report.ExecutiveSummary);
                    draft.Chronology = Coalesce(draft.Chronology,report.Chronology);
                    draft.ImpactConclusion = Coalesce(draft.ImpactConclusion,report.ImpactConclusion);
                    draft.RootCauseConclusion = Coalesce(draft.RootCauseConclusion,report.RootCauseConclusion);
                    draft.CapaSummary = Coalesce(draft.CapaSummary,report.CapaSummary);
                    draft.ClosureSummary = Coalesce(draft.ClosureSummary,report.ClosureSummary);
                    draft.AiSummary = Coalesce(draft.AiSummary,report.AiSummary);
                    break;
            }

            return draft;
        }

        private static EnvironmentDeviationAiDraftFields BuildInitialInvestigationDraft(EnvironmentDeviationAiDraftRequest request)
        {
            var subject = BuildSubject(request);
            var excursion = BuildExcursionText(request);
            var rangeText = BuildRangeText(request);

            return new EnvironmentDeviationAiDraftFields
            {
                OpeningComment = $"{subject} {excursion}. Alert generated by the environmental monitoring system. Event acknowledged and investigation initiated to assess impact and identify probable cause.",
                InitialContainmentAction = $"{subject} was placed under immediate review following alert detection. Door closure and HVAC or AHU operating status were checked, supervisory personnel were informed, and room activity was brought under controlled observation pending further assessment.",
                ImpactAssessment = $"Initial assessment confirms {rangeText}. Potential impact on room conditions, in-process activity, material exposure, and associated operations cannot be ruled out at this stage. Detailed investigation is required before final disposition.",
                ProblemStatement = $"{subject} experienced {excursion} as detected by sensor {Safe(request.SensorId)}.",
                SuspectedCause = "Preliminary review suggests possible HVAC control instability, room access disturbance, or temporary operating condition variation. Root cause is not yet confirmed."
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildContainmentDraft(EnvironmentDeviationAiDraftRequest request)
        {
            var subject = BuildSubject(request);
            var disposition = ResolveProductionDisposition(request);

            return new EnvironmentDeviationAiDraftFields
            {
                InitialContainmentAction = $"Immediately after detection, {subject.ToLowerInvariant()} was reviewed for door status, HVAC or AHU performance, environmental alarm behavior, and room access control. Ongoing activity was assessed, supervisory notification was completed, and the area was maintained under controlled restriction until investigation progressed.",
                ProductionDisposition = disposition,
                ContainmentComment = "Immediate containment checks were completed, room conditions were monitored closely, and potentially affected operations remained under controlled review pending detailed investigation and QA assessment."
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildDetailedInvestigationDraft(EnvironmentDeviationAiDraftRequest request)
        {
            var subject = BuildSubject(request);
            var excursion = BuildExcursionText(request);
            var parameter = Normalize(request.ParameterType) ?? "environmental parameter";

            return new EnvironmentDeviationAiDraftFields
            {
                OpeningComment = $"{subject} {excursion}. A formal GMP investigation has been opened to document event chronology, assess operational and quality impact, and determine appropriate follow-up actions.",
                ImpactAssessment = $"Potential effect of the {parameter} excursion on room environmental status, material exposure, and associated manufacturing or support activity remains under evaluation. Product, batch, and area impact should be reviewed against duration, severity, and process state.",
                ProblemStatement = $"An environmental deviation was recorded for {Safe(request.RoomId)} involving {Safe(request.ParameterType)} outside the configured operating limit.",
                SuspectedCause = "Initial possibilities include HVAC or AHU instability, localized disturbance, access-related condition upset, control response delay, or monitoring-control variation.",
                ActualCause = "Actual cause is not yet confirmed and remains subject to chronology review, technical assessment, and supporting evidence evaluation.",
                ProductImpact = "No confirmed product impact at this stage. Product exposure assessment should be completed against process condition and material protection status.",
                BatchImpact = "No confirmed batch impact at this stage. Batch linkage and exposure review are required before final quality disposition.",
                AreaImpact = "Area operations during the excursion window should be reviewed for environmental sensitivity, access activity, and any related intervention or process disruption.",
                RiskRating = ResolveRiskRating(request)
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildRootCauseDraft(EnvironmentDeviationAiDraftRequest request)
        {
            var parameter = Normalize(request.ParameterType) ?? "environmental parameter";
            var subject = BuildSubject(request);
            var existingCause = Normalize(request.RootCause);

            return new EnvironmentDeviationAiDraftFields
            {
                MethodType = "5whys",
                Why1 = $"{subject} showed {parameter} outside the approved limit during monitored operation.",
                Why2 = $"The environmental control system or room condition did not maintain the required {parameter} setpoint within the expected operating range.",
                Why3 = $"Possible contributors include HVAC or AHU response instability, access-related upset, alarm response delay, or incomplete control of local operating conditions.",
                Why4 = $"The deviation was not prevented earlier because the relevant preventive controls, monitoring response, maintenance effectiveness, or procedural discipline may not have been sufficient for early intervention.",
                Why5 = $"A system-level gap likely exists in environmental control robustness, preventive maintenance, procedural adherence, response escalation, training effectiveness, or monitoring review discipline and requires confirmation.",
                FishboneMan = "Operator response timing, room entry frequency, gowning or access discipline, or escalation awareness may have contributed.",
                FishboneMachine = "HVAC, AHU, sensor behavior, control loop response, dampers, filters, or related engineering performance may have contributed.",
                FishboneMethod = "SOP adequacy, alarm response workflow, escalation practice, deviation handling, or review methodology may have been insufficient.",
                FishboneMaterial = "No direct material-driven cause is confirmed, but exposed materials and process sensitivity should be reviewed.",
                FishboneMeasurement = "Sensor calibration status, signal reliability, trend interpretation, and monitoring accuracy should be verified.",
                FishboneEnvironment = "Transient room disturbance, pressure cascade upset, temperature load, humidity variation, or adjacent area influence may have contributed.",
                TimelineNotes = "Review pre-alert trend behavior, event onset, acknowledgement timing, room access during the excursion, engineering observations, and stabilization sequence.",
                EvidenceNotes = "Review BMS or EMS trends, HVAC or AHU status, maintenance records, alarm history, access activity, sensor calibration status, deviation chronology, and any engineering intervention notes.",
                SuspectedCause = Coalesce(existingCause,"Current evidence suggests possible HVAC response instability, access-related disturbance, or control-system performance variation; confirmation requires supporting technical review."),
                ActualCause = Coalesce(existingCause,"Actual root cause remains to be confirmed after chronology review, engineering assessment, and verification of control-system performance.")
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildCapaDraft(EnvironmentDeviationAiDraftRequest request)
        {
            var parameter = Normalize(request.ParameterType) ?? "environmental parameter";
            var dueDate = request.TargetClosureDate?.ToString("yyyy-MM-dd") ?? string.Empty;
            var owner = ResolveCapaOwner(request);

            return new EnvironmentDeviationAiDraftFields
            {
                CorrectiveAction = $"Immediately review and correct the direct condition associated with the {parameter} excursion. Verify room parameters are restored to the approved operating range, document technical checks performed, and confirm the affected area is suitable for continued controlled use based on QA and engineering review.",
                PreventiveAction = $"Implement a recurrence-reduction plan that may include HVAC or AHU performance review, preventive maintenance optimization, alarm-response retraining, SOP update for environmental upset response, escalation workflow reinforcement, and periodic trend review of critical environmental parameters.",
                CapaOwner = owner,
                DueDate = dueDate,
                CompletionDate = string.Empty,
                EffectivenessRequired = true,
                EffectivenessReviewDate = string.Empty,
                EffectivenessCriteria = "Effectiveness should be verified by demonstrating stable environmental performance within approved limits over a defined monitoring period, with no repeat excursion and with documented completion of required engineering, procedural, and training controls."
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildClosureDraft(EnvironmentDeviationAiDraftRequest request)
        {
            return new EnvironmentDeviationAiDraftFields
            {
                NormalizedValue = "Environmental conditions restored within approved operating limits.",
                InvestigationCompletedBy = string.Empty,
                QaApprovedBy = string.Empty,
                ClosureCategory = "Closed",
                FinalDisposition = "Accepted",
                LessonLearned = "Timely containment, structured investigation, and effective follow-up actions improve deviation handling quality and reduce recurrence risk.",
                FinalClosureNote = "Environmental deviation investigation has been completed with documented containment, impact review, root-cause assessment, and CAPA planning. Closure is recommended subject to verification of effectiveness and applicable QA approval requirements.",
                ClosureComment = "Room conditions, investigation records, and follow-up actions were reviewed against applicable acceptance criteria, and final disposition is documented in line with deviation handling requirements."
            };
        }

        private static EnvironmentDeviationAiDraftFields BuildReportSummaryDraft(EnvironmentDeviationAiDraftRequest request)
        {
            return new EnvironmentDeviationAiDraftFields
            {
                ExecutiveSummary = $"Deviation relates to {Safe(request.ParameterType)} excursion in {Safe(request.RoomId)} detected by {Safe(request.SensorId)} and assessed under the environmental deviation workflow.",
                Chronology = "The event was detected by monitoring, acknowledged by responsible personnel, subjected to immediate containment review, and progressed through investigation, root-cause evaluation, CAPA planning, and closure assessment.",
                ImpactConclusion = "Impact conclusion is based on room condition review, event duration, process activity, and assessment of any product, batch, or area exposure during the excursion period.",
                RootCauseConclusion = "Root-cause conclusion should align with the reviewed chronology, engineering evidence, environmental trend information, and the final investigation outcome.",
                CapaSummary = "Corrective and preventive actions are defined to address the immediate event condition and reduce the probability of recurrence through stronger operational and system controls.",
                ClosureSummary = "Closure depends on completion of required reviews, documentation updates, effectiveness considerations, and applicable QA approval requirements.",
                AiSummary = $"Deviation relates to {Safe(request.ParameterType)} excursion in {Safe(request.RoomId)} detected by {Safe(request.SensorId)}. The event was acknowledged, containment initiated, investigation progressed, and follow-up documentation was prepared using grounded deviation context."
            };
        }

        private static string ResolveProductionDisposition(EnvironmentDeviationAiDraftRequest request)
        {
            var severity = Normalize(request.AlertSeverity)?.ToLowerInvariant() ?? string.Empty;
            var parameter = Normalize(request.ParameterType)?.ToLowerInvariant() ?? string.Empty;

            if(severity == "high" || severity == "critical")
            {
                return "Hold";
            }

            if(parameter == "temperature" || parameter == "humidity" || parameter == "dp")
            {
                return "Controlled Hold";
            }

            return "Hold";
        }

        private static string ResolveRiskRating(EnvironmentDeviationAiDraftRequest request)
        {
            var severity = Normalize(request.AlertSeverity)?.ToLowerInvariant() ?? string.Empty;

            return severity switch
            {
                "critical" => "High",
                "high" => "High",
                "medium" => "Medium",
                "low" => "Low",
                _ => Coalesce(request.RiskRating,"Medium") ?? "Medium"
            };
        }

        private static string ResolveCapaOwner(EnvironmentDeviationAiDraftRequest request)
        {
            return Coalesce(
                request.AssignedToName,
                request.AssignedDepartment == null ? null : $"{request.AssignedDepartment} / Engineering",
                "QA / Engineering"
            ) ?? "QA / Engineering";
        }

        private static string BuildSubject(EnvironmentDeviationAiDraftRequest request)
        {
            var roomId = Safe(request.RoomId);
            var roomCategory = Safe(request.RoomCategory);

            if(!string.IsNullOrWhiteSpace(roomCategory) && roomCategory != "the room")
            {
                return $"{roomCategory} room {roomId}";
            }

            return $"Room {roomId}";
        }

        private static string BuildExcursionText(EnvironmentDeviationAiDraftRequest request)
        {
            var parameter = Safe(request.ParameterType).ToLowerInvariant();
            var alertType = (request.AlertType ?? string.Empty).Trim().ToLowerInvariant();
            var actual = FormatNumber(request.ActualValue);
            var actualUnit = SafeUnit(request.ActualUnit);
            var limit = FormatNumber(request.LimitValue);
            var limitUnit = SafeUnit(request.LimitUnit);

            var direction = alertType.EndsWith("_low")
                ? "below"
                : "above";

            if(parameter == "temperature" || parameter == "humidity" || parameter == "dp")
            {
                return $"{parameter} excursion {direction} the defined limit of {limit} {limitUnit} with observed value {actual} {actualUnit}".Trim();
            }

            return "environmental excursion outside configured limit";
        }

        private static string BuildRangeText(EnvironmentDeviationAiDraftRequest request)
        {
            var parameter = Safe(request.ParameterType).ToLowerInvariant();
            var actual = FormatNumber(request.ActualValue);
            var actualUnit = SafeUnit(request.ActualUnit);
            var limit = FormatNumber(request.LimitValue);
            var limitUnit = SafeUnit(request.LimitUnit);

            if(parameter == "the room")
            {
                return "an environmental excursion";
            }

            return $"{parameter} was outside the approved limit range with observed value {actual} {actualUnit} against limit {limit} {limitUnit}".Trim();
        }

        private static string BuildGroundedAdditionalContext(
            EnvironmentDeviationWorkspaceDto workspace,
            ContainmentDataBlock? containment,
            InvestigationDataBlock? investigation,
            RootCauseDataBlock? rootCause,
            CapaDataBlock? capa,
            ClosureDataBlock? closure,
            ReportDataBlock? report,
            string? existingAdditionalContext
        )
        {
            var sb = new StringBuilder();

            AppendContextLine(sb,"Deviation No",workspace.DeviationNo);
            AppendContextLine(sb,"Investigation Ref",workspace.InvestigationRef);
            AppendContextLine(sb,"CAPA Ref",workspace.CapaRef);
            AppendContextLine(sb,"Current Status",workspace.CurrentStatus);
            AppendContextLine(sb,"Severity",workspace.Severity);
            AppendContextLine(sb,"Workflow Status",workspace.WorkflowStatus);
            AppendContextLine(sb,"Acknowledged By Employee ID",workspace.AcknowledgedByEmployeeId);
            AppendContextLine(sb,"Ai Initial Assessment",workspace.AiInitialAssessment);
            AppendContextLine(sb,"Assigned Department",workspace.AssignedDepartment);
            AppendContextLine(sb,"Assigned To Employee ID",workspace.AssignedToEmployeeId);
            AppendContextLine(sb,"Assigned To Name",workspace.AssignedToName);
            AppendContextLine(sb,"Target Closure Date",workspace.TargetClosureDate?.ToString("O"));
            AppendContextLine(sb,"Investigation Summary",workspace.InvestigationSummary);
            AppendContextLine(sb,"Root Cause",workspace.RootCause);
            AppendContextLine(sb,"Corrective Action",workspace.CorrectiveAction);
            AppendContextLine(sb,"Preventive Action",workspace.PreventiveAction);
            AppendContextLine(sb,"Impact Assessment",workspace.ImpactAssessment);
            AppendContextLine(sb,"Product Impact",workspace.ProductImpact);
            AppendContextLine(sb,"Batch Impact",workspace.BatchImpact);
            AppendContextLine(sb,"Risk Rating",workspace.RiskRating);
            AppendContextLine(sb,"Final Closure Note",workspace.FinalClosureNote);
            AppendContextLine(sb,"Closure Comment",workspace.ClosureComment);

            if(containment != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved Containment Data]");
                AppendContextLine(sb,"Door Closure Checked",containment.DoorClosureChecked);
                AppendContextLine(sb,"AHU Checked",containment.AhuChecked);
                AppendContextLine(sb,"Pressure Cascade Checked",containment.PressureCascadeChecked);
                AppendContextLine(sb,"Room Entry Restricted",containment.RoomEntryRestricted);
                AppendContextLine(sb,"Material Exposure Assessed",containment.MaterialExposureAssessed);
                AppendContextLine(sb,"Supervisor Informed",containment.SupervisorInformed);
                AppendContextLine(sb,"Production Disposition",containment.ProductionDisposition);
                AppendContextLine(sb,"Initial Containment Action",containment.InitialContainmentAction);
                AppendContextLine(sb,"Comment",containment.Comment);
            }

            if(investigation != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved Investigation Data]");
                AppendContextLine(sb,"Opening Comment",investigation.OpeningComment);
                AppendContextLine(sb,"Impact Assessment",investigation.ImpactAssessment);
                AppendContextLine(sb,"Problem Statement",investigation.ProblemStatement);
                AppendContextLine(sb,"Suspected Cause",investigation.SuspectedCause);
                AppendContextLine(sb,"Actual Cause",investigation.ActualCause);
                AppendContextLine(sb,"Product Impact",investigation.ProductImpact);
                AppendContextLine(sb,"Batch Impact",investigation.BatchImpact);
                AppendContextLine(sb,"Area Impact",investigation.AreaImpact);
                AppendContextLine(sb,"Risk Rating",investigation.RiskRating);
            }

            if(rootCause != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved Root Cause Data]");
                AppendContextLine(sb,"Method Type",rootCause.MethodType);
                AppendContextLine(sb,"Why 1",rootCause.Why1);
                AppendContextLine(sb,"Why 2",rootCause.Why2);
                AppendContextLine(sb,"Why 3",rootCause.Why3);
                AppendContextLine(sb,"Why 4",rootCause.Why4);
                AppendContextLine(sb,"Why 5",rootCause.Why5);
                AppendContextLine(sb,"Fishbone Man",rootCause.FishboneMan);
                AppendContextLine(sb,"Fishbone Machine",rootCause.FishboneMachine);
                AppendContextLine(sb,"Fishbone Method",rootCause.FishboneMethod);
                AppendContextLine(sb,"Fishbone Material",rootCause.FishboneMaterial);
                AppendContextLine(sb,"Fishbone Measurement",rootCause.FishboneMeasurement);
                AppendContextLine(sb,"Fishbone Environment",rootCause.FishboneEnvironment);
                AppendContextLine(sb,"Timeline Notes",rootCause.TimelineNotes);
                AppendContextLine(sb,"Evidence Notes",rootCause.EvidenceNotes);
            }

            if(capa != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved CAPA Data]");
                AppendContextLine(sb,"Corrective Action",capa.CorrectiveAction);
                AppendContextLine(sb,"Preventive Action",capa.PreventiveAction);
                AppendContextLine(sb,"Owner",capa.Owner);
                AppendContextLine(sb,"Due Date",capa.DueDate);
                AppendContextLine(sb,"Completion Date",capa.CompletionDate);
                AppendContextLine(sb,"Effectiveness Required",capa.EffectivenessRequired);
                AppendContextLine(sb,"Effectiveness Review Date",capa.EffectivenessReviewDate);
                AppendContextLine(sb,"Effectiveness Criteria",capa.EffectivenessCriteria);
            }

            if(closure != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved Closure Data]");
                AppendContextLine(sb,"Normalized At",closure.NormalizedAt);
                AppendContextLine(sb,"Normalized Value",closure.NormalizedValue);
                AppendContextLine(sb,"Investigation Completed By",closure.InvestigationCompletedBy);
                AppendContextLine(sb,"QA Approved By",closure.QaApprovedBy);
                AppendContextLine(sb,"Closure Category",closure.ClosureCategory);
                AppendContextLine(sb,"Final Disposition",closure.FinalDisposition);
                AppendContextLine(sb,"Lesson Learned",closure.LessonLearned);
                AppendContextLine(sb,"Final Closure Note",closure.FinalClosureNote);
                AppendContextLine(sb,"Closure Comment",closure.ClosureComment);
            }

            if(report != null)
            {
                sb.AppendLine();
                sb.AppendLine("[Saved Report Data]");
                AppendContextLine(sb,"Executive Summary",report.ExecutiveSummary);
                AppendContextLine(sb,"Chronology",report.Chronology);
                AppendContextLine(sb,"Impact Conclusion",report.ImpactConclusion);
                AppendContextLine(sb,"Root Cause Conclusion",report.RootCauseConclusion);
                AppendContextLine(sb,"CAPA Summary",report.CapaSummary);
                AppendContextLine(sb,"Closure Summary",report.ClosureSummary);
            }

            if(!string.IsNullOrWhiteSpace(existingAdditionalContext))
            {
                sb.AppendLine();
                sb.AppendLine("[Browser Additional Context]");
                sb.AppendLine(existingAdditionalContext.Trim());
            }

            return sb.ToString().Trim();
        }

        private static void AppendContextLine(StringBuilder sb,string label,object? value)
        {
            if(value == null)
            {
                return;
            }

            var text = value switch
            {
                bool b => b ? "true" : "false",
                _ => value.ToString()
            };

            if(string.IsNullOrWhiteSpace(text))
            {
                return;
            }

            sb.Append(label);
            sb.Append(": ");
            sb.AppendLine(text);
        }

        private static T? ParseSection<T>(string? json)
            where T : class
        {
            if(string.IsNullOrWhiteSpace(json))
            {
                return null;
            }

            try
            {
                return JsonSerializer.Deserialize<T>(json,JsonOptions);
            }
            catch
            {
                return null;
            }
        }

        private static string? NormalizeParameterType(string? parameterName,string? alertType)
        {
            var parameter = Normalize(parameterName)?.ToLowerInvariant();
            if(parameter == "temperature" || parameter == "humidity" || parameter == "dp")
            {
                return parameter;
            }

            var alert = Normalize(alertType)?.ToLowerInvariant() ?? string.Empty;

            if(alert.Contains("temperature")) return "temperature";
            if(alert.Contains("humidity")) return "humidity";
            if(alert.Contains("pressure") || alert.StartsWith("dp")) return "dp";

            return null;
        }

        private static DateTimeOffset? ToDateTimeOffset(DateTime? value)
        {
            return value == null
                ? null
                : new DateTimeOffset(DateTime.SpecifyKind(value.Value,DateTimeKind.Utc));
        }

        private static DateOnly? ToDateOnly(DateTime? value)
        {
            return value == null
                ? null
                : DateOnly.FromDateTime(value.Value);
        }

        private static int? CalculateDurationMinutes(DateTime? start,DateTime? end)
        {
            if(start == null || end == null || end < start)
            {
                return null;
            }

            return (int)Math.Round((end.Value - start.Value).TotalMinutes,MidpointRounding.AwayFromZero);
        }

        private static T? Coalesce<T>(params T?[] values)
        {
            foreach(var value in values)
            {
                if(value != null)
                {
                    return value;
                }
            }

            return default;
        }

        private static string? Coalesce(params string?[] values)
        {
            foreach(var value in values)
            {
                if(!string.IsNullOrWhiteSpace(value))
                {
                    return value.Trim();
                }
            }

            return null;
        }

        private static string FormatNumber(decimal? value)
        {
            return value?.ToString("0.##",CultureInfo.InvariantCulture) ?? "N/A";
        }

        private static string Safe(string? value)
        {
            return string.IsNullOrWhiteSpace(value)
                ? "the room"
                : value.Trim();
        }

        private static string SafeLongText(string? value)
        {
            return string.IsNullOrWhiteSpace(value)
                ? "No additional grounded context available."
                : value.Trim();
        }

        private static string SafeUnit(string? value)
        {
            return string.IsNullOrWhiteSpace(value)
                ? string.Empty
                : value.Trim();
        }

        private static string? Normalize(string? value)
        {
            return string.IsNullOrWhiteSpace(value)
                ? null
                : value.Trim();
        }

        private sealed class ContainmentDataBlock
        {
            public bool? DoorClosureChecked { get; set; }
            public bool? AhuChecked { get; set; }
            public bool? PressureCascadeChecked { get; set; }
            public bool? RoomEntryRestricted { get; set; }
            public bool? MaterialExposureAssessed { get; set; }
            public bool? SupervisorInformed { get; set; }
            public string? ProductionDisposition { get; set; }
            public string? InitialContainmentAction { get; set; }
            public string? Comment { get; set; }
        }

        private sealed class InvestigationDataBlock
        {
            public string? OpeningComment { get; set; }
            public string? ImpactAssessment { get; set; }
            public string? ProblemStatement { get; set; }
            public string? SuspectedCause { get; set; }
            public string? ActualCause { get; set; }
            public string? ProductImpact { get; set; }
            public string? BatchImpact { get; set; }
            public string? AreaImpact { get; set; }
            public string? RiskRating { get; set; }
        }

        private sealed class RootCauseDataBlock
        {
            public string? MethodType { get; set; }
            public string? Why1 { get; set; }
            public string? Why2 { get; set; }
            public string? Why3 { get; set; }
            public string? Why4 { get; set; }
            public string? Why5 { get; set; }
            public string? FishboneMan { get; set; }
            public string? FishboneMachine { get; set; }
            public string? FishboneMethod { get; set; }
            public string? FishboneMaterial { get; set; }
            public string? FishboneMeasurement { get; set; }
            public string? FishboneEnvironment { get; set; }
            public string? TimelineNotes { get; set; }
            public string? EvidenceNotes { get; set; }
        }

        private sealed class CapaDataBlock
        {
            public string? CorrectiveAction { get; set; }
            public string? PreventiveAction { get; set; }
            public string? Owner { get; set; }
            public string? DueDate { get; set; }
            public string? CompletionDate { get; set; }
            public bool? EffectivenessRequired { get; set; }
            public string? EffectivenessReviewDate { get; set; }
            public string? EffectivenessCriteria { get; set; }
        }

        private sealed class ClosureDataBlock
        {
            public string? NormalizedAt { get; set; }
            public string? NormalizedValue { get; set; }
            public string? InvestigationCompletedBy { get; set; }
            public string? QaApprovedBy { get; set; }
            public string? ClosureCategory { get; set; }
            public string? FinalDisposition { get; set; }
            public string? LessonLearned { get; set; }
            public string? FinalClosureNote { get; set; }
            public string? ClosureComment { get; set; }
        }

        private sealed class ReportDataBlock
        {
            public string? ExecutiveSummary { get; set; }
            public string? Chronology { get; set; }
            public string? ImpactConclusion { get; set; }
            public string? RootCauseConclusion { get; set; }
            public string? CapaSummary { get; set; }
            public string? ClosureSummary { get; set; }
        }
    }
}