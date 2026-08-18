using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Api.Dtos;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment/deviations")]
    public sealed class EnvironmentDeviationsController : ControllerBase
    {
        private readonly IEnvironmentDeviationQueryService _environmentDeviationQueryService;
        private readonly IEnvironmentDeviationCommandService _environmentDeviationCommandService;

        public EnvironmentDeviationsController(
            IEnvironmentDeviationQueryService environmentDeviationQueryService,
            IEnvironmentDeviationCommandService environmentDeviationCommandService
        )
        {
            _environmentDeviationQueryService = environmentDeviationQueryService;
            _environmentDeviationCommandService = environmentDeviationCommandService;
        }

        [HttpGet("{deviationUid:guid}")]
        public async Task<IActionResult> GetByDeviationUid(Guid deviationUid)
        {
            try
            {
                var item = await _environmentDeviationQueryService.GetByDeviationUidAsync(deviationUid);

                if(item == null)
                {
                    return NotFound(new
                    {
                        status = "FAILED",
                        error = "Environment deviation not found."
                    });
                }

                return Ok(new
                {
                    status = "OK",
                    item
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }

        [HttpPut("{deviationUid:guid}/containment")]
        public async Task<IActionResult> UpdateContainment(
            Guid deviationUid,
            [FromBody] EnvironmentDeviationContainmentUpdateDto request
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = "Request body is required."
                });
            }

            try
            {
                var result = await _environmentDeviationCommandService.UpdateContainmentAsync(
                    deviationUid,
                    new EnvironmentDeviationContainmentUpdateRequest
                    {
                        DoorClosureChecked = request.DoorClosureChecked,
                        AhuChecked = request.AhuChecked,
                        PressureCascadeChecked = request.PressureCascadeChecked,
                        RoomEntryRestricted = request.RoomEntryRestricted,
                        MaterialExposureAssessed = request.MaterialExposureAssessed,
                        SupervisorInformed = request.SupervisorInformed,
                        ProductionDisposition = request.ProductionDisposition,
                        InitialContainmentAction = request.InitialContainmentAction,
                        Comment = request.Comment,
                        AiAssisted = request.AiAssisted,
                        AiStageUsed = request.AiStageUsed,
                        PerformedBy = request.PerformedBy,
                        PerformedByEmployeeId = request.PerformedByEmployeeId,
                        PerformedByName = request.PerformedByName,
                        SourceModule = request.SourceModule,
                        SourceScreen = request.SourceScreen,
                        SourceSystem = request.SourceSystem
                    }
                );

                return Ok(new
                {
                    status = "OK",
                    item = result
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }

        [HttpPut("{deviationUid:guid}/investigation")]
        public async Task<IActionResult> UpdateInvestigation(
            Guid deviationUid,
            [FromBody] EnvironmentDeviationInvestigationUpdateDto request
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = "Request body is required."
                });
            }

            try
            {
                var result = await _environmentDeviationCommandService.UpdateInvestigationAsync(
                    deviationUid,
                    new EnvironmentDeviationInvestigationUpdateRequest
                    {
                        AssignedTo = request.AssignedTo,
                        AssignedToEmployeeId = request.AssignedToEmployeeId,
                        AssignedToName = request.AssignedToName,
                        AssignedDepartment = request.AssignedDepartment,
                        TargetClosureDate = request.TargetClosureDate,
                        OpeningComment = request.OpeningComment,
                        ImpactAssessment = request.ImpactAssessment,
                        ProblemStatement = request.ProblemStatement,
                        SuspectedCause = request.SuspectedCause,
                        ActualCause = request.ActualCause,
                        ProductImpact = request.ProductImpact,
                        BatchImpact = request.BatchImpact,
                        AreaImpact = request.AreaImpact,
                        RiskRating = request.RiskRating,
                        AiAssisted = request.AiAssisted,
                        AiStageUsed = request.AiStageUsed,
                        PerformedBy = request.PerformedBy,
                        PerformedByEmployeeId = request.PerformedByEmployeeId,
                        PerformedByName = request.PerformedByName,
                        SourceModule = request.SourceModule,
                        SourceScreen = request.SourceScreen,
                        SourceSystem = request.SourceSystem
                    }
                );

                return Ok(new
                {
                    status = "OK",
                    item = result
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }

        [HttpPut("{deviationUid:guid}/root-cause")]
        public async Task<IActionResult> UpdateRootCause(
            Guid deviationUid,
            [FromBody] EnvironmentDeviationRootCauseUpdateDto request
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = "Request body is required."
                });
            }

            try
            {
                var result = await _environmentDeviationCommandService.UpdateRootCauseAsync(
                    deviationUid,
                    new EnvironmentDeviationRootCauseUpdateRequest
                    {
                        MethodType = request.MethodType,
                        Why1 = request.Why1,
                        Why2 = request.Why2,
                        Why3 = request.Why3,
                        Why4 = request.Why4,
                        Why5 = request.Why5,
                        FishboneMan = request.FishboneMan,
                        FishboneMachine = request.FishboneMachine,
                        FishboneMethod = request.FishboneMethod,
                        FishboneMaterial = request.FishboneMaterial,
                        FishboneMeasurement = request.FishboneMeasurement,
                        FishboneEnvironment = request.FishboneEnvironment,
                        TimelineNotes = request.TimelineNotes,
                        EvidenceNotes = request.EvidenceNotes,
                        AiAssisted = request.AiAssisted,
                        AiStageUsed = request.AiStageUsed,
                        PerformedBy = request.PerformedBy,
                        PerformedByEmployeeId = request.PerformedByEmployeeId,
                        PerformedByName = request.PerformedByName,
                        SourceModule = request.SourceModule,
                        SourceScreen = request.SourceScreen,
                        SourceSystem = request.SourceSystem
                    }
                );

                return Ok(new
                {
                    status = "OK",
                    item = result
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }

        [HttpPut("{deviationUid:guid}/capa")]
        public async Task<IActionResult> UpdateCapa(
            Guid deviationUid,
            [FromBody] EnvironmentDeviationCapaUpdateDto request
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = "Request body is required."
                });
            }

            try
            {
                var result = await _environmentDeviationCommandService.UpdateCapaAsync(
                    deviationUid,
                    new EnvironmentDeviationCapaUpdateRequest
                    {
                        CorrectiveAction = request.CorrectiveAction,
                        PreventiveAction = request.PreventiveAction,
                        Owner = request.Owner,
                        DueDate = request.DueDate,
                        CompletionDate = request.CompletionDate,
                        EffectivenessRequired = request.EffectivenessRequired,
                        EffectivenessReviewDate = request.EffectivenessReviewDate,
                        EffectivenessCriteria = request.EffectivenessCriteria,
                        AiAssisted = request.AiAssisted,
                        AiStageUsed = request.AiStageUsed,
                        PerformedBy = request.PerformedBy,
                        PerformedByEmployeeId = request.PerformedByEmployeeId,
                        PerformedByName = request.PerformedByName,
                        SourceModule = request.SourceModule,
                        SourceScreen = request.SourceScreen,
                        SourceSystem = request.SourceSystem
                    }
                );

                return Ok(new
                {
                    status = "OK",
                    item = result
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }

        [HttpPut("{deviationUid:guid}/closure")]
        public async Task<IActionResult> UpdateClosure(
            Guid deviationUid,
            [FromBody] EnvironmentDeviationClosureUpdateDto request
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = "Request body is required."
                });
            }

            try
            {
                var result = await _environmentDeviationCommandService.UpdateClosureAsync(
                    deviationUid,
                    new EnvironmentDeviationClosureUpdateRequest
                    {
                        NormalizedAt = request.NormalizedAt,
                        NormalizedValue = request.NormalizedValue,
                        InvestigationCompletedBy = request.InvestigationCompletedBy,
                        QaApprovedBy = request.QaApprovedBy,
                        ClosureCategory = request.ClosureCategory,
                        FinalDisposition = request.FinalDisposition,
                        LessonLearned = request.LessonLearned,
                        ClosureComment = request.ClosureComment,
                        AiAssisted = request.AiAssisted,
                        AiStageUsed = request.AiStageUsed,
                        PerformedBy = request.PerformedBy,
                        PerformedByEmployeeId = request.PerformedByEmployeeId,
                        PerformedByName = request.PerformedByName,
                        SourceModule = request.SourceModule,
                        SourceScreen = request.SourceScreen,
                        SourceSystem = request.SourceSystem
                    }
                );

                return Ok(new
                {
                    status = "OK",
                    item = result
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }
    }
}