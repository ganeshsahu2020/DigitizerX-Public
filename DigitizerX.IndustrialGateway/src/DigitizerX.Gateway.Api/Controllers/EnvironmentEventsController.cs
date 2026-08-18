using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Api.Dtos;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment/events")]
    public class EnvironmentEventsController : ControllerBase
    {
        private readonly IEnvironmentEventQueryService _environmentEventQueryService;
        private readonly IEnvironmentEventAcknowledgeService _environmentEventAcknowledgeService;
        private readonly IEnvironmentEventCommandService _environmentEventCommandService;

        public EnvironmentEventsController(
            IEnvironmentEventQueryService environmentEventQueryService,
            IEnvironmentEventAcknowledgeService environmentEventAcknowledgeService,
            IEnvironmentEventCommandService environmentEventCommandService
        )
        {
            _environmentEventQueryService = environmentEventQueryService;
            _environmentEventAcknowledgeService = environmentEventAcknowledgeService;
            _environmentEventCommandService = environmentEventCommandService;
        }

        [HttpGet]
        public async Task<IActionResult> GetEvents(
            [FromQuery] string? roomId,
            [FromQuery] string? sensorId,
            [FromQuery] string? eventType,
            [FromQuery] string? eventStatus,
            [FromQuery] bool? isActive,
            [FromQuery] bool? acknowledged,
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to
        )
        {
            try
            {
                var items = await _environmentEventQueryService.GetEventsAsync(
                    roomId,
                    sensorId,
                    eventType,
                    eventStatus,
                    isActive,
                    acknowledged,
                    from,
                    to
                );

                return Ok(new
                {
                    status = "OK",
                    count = items.Count,
                    items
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

        [HttpGet("{eventUid:guid}")]
        public async Task<IActionResult> GetByEventUid(Guid eventUid)
        {
            try
            {
                var item = await _environmentEventQueryService.GetByEventUidAsync(eventUid);

                if(item == null)
                {
                    return NotFound(new
                    {
                        status = "FAILED",
                        error = "Environment event not found."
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

        [HttpPost("{eventUid:guid}/acknowledge")]
        public async Task<IActionResult> Acknowledge(
            Guid eventUid,
            [FromBody] EnvironmentEventAcknowledgeRequestDto request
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
                var result = await _environmentEventAcknowledgeService.AcknowledgeAsync(
                    eventUid,
                    new EnvironmentEventAcknowledgeRequest
                    {
                        AcknowledgedBy = request.AcknowledgedBy,
                        AcknowledgedByEmployeeId = request.AcknowledgedByEmployeeId,
                        AcknowledgedByName = request.AcknowledgedByName,
                        Comment = request.Comment,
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

        [HttpPost("{eventUid:guid}/investigate")]
        public async Task<IActionResult> Investigate(
            Guid eventUid,
            [FromBody] EnvironmentEventInvestigateRequestDto request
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
                var result = await _environmentEventCommandService.InvestigateAsync(
                    eventUid,
                    new EnvironmentEventInvestigateRequest
                    {
                        Comment = request.Comment,
                        AssignedTo = request.AssignedTo,
                        AssignedToEmployeeId = request.AssignedToEmployeeId,
                        AssignedToName = request.AssignedToName,
                        AssignedDepartment = request.AssignedDepartment,
                        TargetClosureDate = request.TargetClosureDate,
                        InitialContainmentAction = request.InitialContainmentAction,
                        ImpactAssessment = request.ImpactAssessment,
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